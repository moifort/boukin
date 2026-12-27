package com.polyforms.shiori.shared

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.LruCache
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Nine covers edge to edge, three by row, softened into a ground of colours white text stands on.
 * Drawn once into a small image, off the main thread: a live blur over nine covers would be paid
 * again on every frame of a scroll. Fewer than nine covers leave holes or repeat at a glance: one
 * cover then fills the whole ground.
 */
object SoftCoverWall {
    /** Sizes are in dp at one pixel each: a blur holds no detail to lose. */
    data class Style(
        val width: Int,
        val height: Int,
        /** The rows drawn: past three, the first covers come back. */
        val rows: Int,
        /** How far the wall runs past the edges, so no cover's side shows. */
        val bleed: Int,
        val blur: Int,
        /** The dark grey laid over the covers, which lowers their contrast and their light at once. */
        val veil: Float,
        val veilOpacity: Float,
    ) {
        companion object {
            /** Behind a thumbnail the size of a cover. */
            val THUMBNAIL = Style(width = 102, height = 153, rows = 3, bleed = 6, blur = 3, veil = 0.106f, veilOpacity = 0.51f)
        }
    }

    private const val COLUMNS = 3
    private const val COVERS = 9
    private val memory by lazy { LruCache<String, ImageBitmap>(12) }

    /** Forgets every wall. Called when the session ends, with the covers. */
    fun clear() = memory.evictAll()

    /** The covers a wall is made of, whatever link serves them. */
    fun key(urls: List<String>, style: Style): String = urls.take(COVERS).joinToString("|") { CoverImages.key(it) } + "@${style.width}"

    /** The wall already drawn, read synchronously for the first frame. */
    fun cached(urls: List<String>, style: Style): ImageBitmap? = memory.get(key(urls, style))

    /**
     * The wall, or null when no cover could be had. One that lacks a cover it could not fetch is
     * drawn from a single one, and not kept.
     */
    suspend fun load(context: Context, urls: List<String>, style: Style): ImageBitmap? {
        val wanted = urls.take(COVERS)
        if (wanted.isEmpty()) return null
        cached(urls, style)?.let { return it }
        val (images, isWhole) = if (wanted.size < COVERS) firstCover(context, wanted) else everyCover(context, wanted)
        if (images.isEmpty()) return null
        val wall = withContext(Dispatchers.Default) { drawn(images, style) }.asImageBitmap()
        if (isWhole) memory.put(key(urls, style), wall)
        return wall
    }

    /** The first cover that can be had, and whether it is the one wanted. */
    private suspend fun firstCover(context: Context, urls: List<String>): Pair<List<Bitmap>, Boolean> {
        urls.forEachIndexed { index, url -> cover(context, url, 540)?.let { return listOf(it) to (index == 0) } }
        return emptyList<Bitmap>() to false
    }

    /** The nine covers, or the first one had when any is missing: eight would repeat at a glance. */
    private suspend fun everyCover(context: Context, urls: List<String>): Pair<List<Bitmap>, Boolean> {
        val found = coroutineScope { urls.map { url -> async { cover(context, url, 180) } }.awaitAll() }.filterNotNull()
        return if (found.size == urls.size) found to true else found.take(1) to false
    }

    private suspend fun cover(context: Context, url: String, pixels: Int): Bitmap? {
        val request = ImageRequest.Builder(context).data(url).diskCacheKey(CoverImages.key(url)).size(pixels).allowHardware(false).build()
        return (SingletonImageLoader.get(context).execute(request) as? SuccessResult)?.image?.toBitmap()
    }

    private fun drawn(images: List<Bitmap>, style: Style): Bitmap {
        val wall = Bitmap.createBitmap(style.width, style.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(wall)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        val across = if (images.size == 1) 1 else COLUMNS
        val down = if (images.size == 1) 1 else style.rows
        val cellWidth = (style.width + 2f * style.bleed) / across
        val cellHeight = (style.height + 2f * style.bleed) / down
        for (index in 0 until across * down) {
            val left = -style.bleed + index % across * cellWidth
            val top = -style.bleed + index / across * cellHeight
            val cell = RectF(left, top, left + cellWidth, top + cellHeight)
            val image = images[index % images.size]
            canvas.save()
            canvas.clipRect(cell)
            canvas.drawBitmap(image, null, filling(cell, image.width.toFloat(), image.height.toFloat()), paint)
            canvas.restore()
        }
        val grey = (style.veil * 255).roundToInt()
        canvas.drawColor(android.graphics.Color.argb((style.veilOpacity * 255).roundToInt(), grey, grey, grey))
        val pixels = IntArray(style.width * style.height)
        wall.getPixels(pixels, 0, style.width, 0, 0, style.width, style.height)
        CoverEffectTransformation.gaussianBlur(pixels, style.width, style.height, style.blur.toFloat())
        wall.setPixels(pixels, 0, style.width, 0, 0, style.width, style.height)
        return wall
    }

    /** The image's rectangle filling `cell`, centred, as a crop draws it. */
    private fun filling(cell: RectF, width: Float, height: Float): RectF {
        val ratio = max(cell.width() / max(width, 1f), cell.height() / max(height, 1f))
        val halfWidth = width * ratio / 2
        val halfHeight = height * ratio / 2
        return RectF(cell.centerX() - halfWidth, cell.centerY() - halfHeight, cell.centerX() + halfWidth, cell.centerY() + halfHeight)
    }
}

/** Under a wall of covers not drawn yet. */
private val SoftWallGround = Color(0xFF14141C)

/** A wall of covers over its dark ground, which shows alone until the wall is drawn and when no cover could be had. */
@Composable
fun SoftCoverWallImage(urls: List<String>, style: SoftCoverWall.Style, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val key = SoftCoverWall.key(urls, style)
    val cached = remember(key) { SoftCoverWall.cached(urls, style) }
    var wall by remember { mutableStateOf(cached) }
    LaunchedEffect(key) { wall = SoftCoverWall.load(context, urls, style) }
    val shown = cached ?: wall
    val opacity by animateFloatAsState(if (shown == null) 0f else 1f, tween(350), label = "softWall")
    Box(modifier.background(SoftWallGround)) {
        shown?.let { Image(it, null, Modifier.matchParentSize().graphicsLayer { alpha = opacity }, contentScale = ContentScale.Crop) }
    }
}

@Preview(showBackground = true)
@Composable
private fun SoftCoverWallImagePreview() = PreviewSurface {
    Row {
        SoftCoverWallImage(DebugFixtures.reading.mapNotNull { it.coverURL }, SoftCoverWall.Style.THUMBNAIL, Modifier.size(102.dp, 153.dp))
    }
}
