package com.polyforms.shiori.features.library

import android.net.Uri
import androidx.compose.runtime.snapshotFlow
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.shared.BookOrigin
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.polyforms.shiori.AppRouter
import com.polyforms.shiori.features.library.components.organisms.AddBookSheet
import com.polyforms.shiori.features.library.components.organisms.AddBookSource
import com.polyforms.shiori.features.scan.ScanClient
import com.polyforms.shiori.features.scan.ScanScreen
import com.polyforms.shiori.features.scan.ScanStart
import com.polyforms.shiori.features.scan.ShelfImportScreen
import com.polyforms.shiori.features.subscription.LocalSubscriptionStore
import com.polyforms.shiori.features.subscription.components.pages.PremiumSheet
import com.polyforms.shiori.features.subscription.components.pages.PremiumTrigger
import com.polyforms.shiori.shared.platform.FullScreenCover
import com.polyforms.shiori.shared.platform.NavigationStack
import com.polyforms.shiori.shared.platform.pickedPhoto
import com.polyforms.shiori.shared.platform.scaledJpeg
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private sealed interface AddFlow {
    /** One scan, itself alone: another opened the same way is not this one. */
    class Scan(val start: ScanStart, val origin: BookOrigin.Kind? = null) : AddFlow
    class Shelf : AddFlow
    data object ShelfPaywall : AddFlow
}

/** Where a scan leads once closed. */
private sealed interface AfterScan {
    /** Nothing was recognized: the add sheet, on its title field. */
    data object TypeTitle : AfterScan

    /** The Library, on what was just added to it or to the wishlist. */
    data class OpenLibrary(val request: LibraryRequest) : AfterScan
}

/** The add sheet and what it opens: the scan, the shelf import, a photo, a typed title. */
@Composable
fun AddBookFlow(router: AppRouter) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val store = LocalSubscriptionStore.current
    var flow by remember { mutableStateOf<AddFlow?>(null) }
    // The add sheet opens on its title field: a scan that recognized nothing hands the reader to the typed title.
    var focusesTitle by remember { mutableStateOf(false) }
    // What a scan was closed for, carried out once its cover has gone: two presentations never cross.
    var afterScan by remember { mutableStateOf<AfterScan?>(null) }
    // Closes one scan, and that one alone: an answer that comes back after the reader closed it
    // neither closes the scan opened since nor leads anywhere.
    fun close(opened: AddFlow, next: AfterScan? = null) {
        if (flow !== opened) return
        afterScan = next
        flow = null
    }
    LaunchedEffect(flow, afterScan) {
        val next = afterScan
        if (flow != null || next == null) return@LaunchedEffect
        when (next) {
            AfterScan.TypeTitle -> {
                focusesTitle = true
                router.showAddSheet = true
            }
            is AfterScan.OpenLibrary -> router.openLibrary(next.request)
        }
        afterScan = null
    }
    fun photo(uri: Uri) = ScanStart.Photo { withContext(Dispatchers.IO) { pickedPhoto(context, uri, maxDimension = 1000)?.scaledJpeg() } }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) flow = AddFlow.Scan(photo(uri))
    }
    // A page shared from a browser or a bookshop app opens on its book; a shared photo is scanned.
    LaunchedEffect(Unit) {
        com.polyforms.shiori.MainActivity.shared.collect { intake ->
            @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
            com.polyforms.shiori.MainActivity.shared.resetReplayCache()
            // What is shared while a scan is open, or leads to the typed title, waits for its turn.
            snapshotFlow { flow is AddFlow.Scan || flow is AddFlow.Shelf || afterScan != null || (focusesTitle && router.showAddSheet) }.first { !it }
            flow = AddFlow.Scan(
                when (intake) {
                    is com.polyforms.shiori.SharedIntake.Link -> ScanStart.Link(intake.url)
                    is com.polyforms.shiori.SharedIntake.Image -> photo(intake.uri)
                },
                origin = BookOrigin.Kind.SHARE,
            )
        }
    }
    // A shelf in one photo, from the add sheet or the empty home. A free reader meets the offer that explains it rather than the camera.
    fun openShelf() {
        flow = if (store.isPremium == false) AddFlow.ShelfPaywall else AddFlow.Shelf()
    }
    LaunchedEffect(router.opensShelf) {
        if (router.opensShelf) {
            router.opensShelf = false
            openShelf()
        }
    }
    if (router.showAddSheet) {
        AddBookSheet(
            ScanClient.live::searchTitle,
            focusesTitle = focusesTitle,
            onDismiss = {
                router.showAddSheet = false
                focusesTitle = false
            },
        ) { source ->
            router.showAddSheet = false
            focusesTitle = false
            when (source) {
                AddBookSource.Camera -> flow = AddFlow.Scan(ScanStart.Camera)
                AddBookSource.Shelf -> openShelf()
                AddBookSource.Library -> picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                is AddBookSource.Title -> flow = AddFlow.Scan(ScanStart.Title(source.query))
            }
        }
    }
    when (val shown = flow) {
        is AddFlow.Scan -> FullScreenCover({ close(shown) }) {
            NavigationStack {
                ScanScreen(
                    shown.start,
                    onDismiss = { close(shown) },
                    onTypeTitle = { close(shown, AfterScan.TypeTitle) },
                    origin = shown.origin,
                    // Awaited: the edition is watched and the wishlist opens over the Library.
                    onAwait = { draft, format ->
                        close(shown, AfterScan.OpenLibrary(LibraryRequest(opensWishlist = true)))
                        scope.launch {
                            try {
                                AwaitedApi.awaitScanned(draft, format, com.polyforms.shiori.features.wishlist.Wish.Origin.SCAN)
                            } catch (error: Exception) {
                                if (!isCancellation(error)) reportError(error)
                            }
                        }
                    },
                    onAdded = { book -> close(shown, AfterScan.OpenLibrary(LibraryRequest(focus = book.id))) },
                    // A saga added whole: its page in the Library.
                    onAddedSeries = { seriesId -> close(shown, AfterScan.OpenLibrary(LibraryRequest(opensSeries = seriesId))) },
                    // Wished: the Library's wishlist, opened over its shelves.
                    onWished = { close(shown, AfterScan.OpenLibrary(LibraryRequest(opensWishlist = true))) },
                )
            }
        }
        is AddFlow.Shelf -> FullScreenCover({ close(shown) }) {
            ShelfImportScreen(onDismiss = { close(shown) }, onTypeTitle = { close(shown, AfterScan.TypeTitle) })
        }
        AddFlow.ShelfPaywall -> PremiumSheet(PremiumTrigger.SHELF_IMPORT) { flow = null }
        null -> Unit
    }
}
