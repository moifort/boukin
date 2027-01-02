package com.polyforms.boukin.features.scan

import com.polyforms.boukin.shared.shell.DiscoveryTipHost
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.components.atoms.ShareLockButton
import com.polyforms.boukin.shared.components.molecules.ImportOptionsMenu
import com.polyforms.boukin.shared.components.atoms.WholeWordsText
import com.polyforms.boukin.features.scan.components.organisms.SpineCrop
import com.polyforms.boukin.features.scan.components.organisms.CameraBarTitle
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.ui.graphics.graphicsLayer
import com.polyforms.boukin.shared.components.organisms.BookCover
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.subscription.components.pages.PremiumTrigger
import com.polyforms.boukin.shared.AnalyticsEvent
import com.polyforms.boukin.shared.ApiError
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.atoms.ToolbarIconButton
import com.polyforms.boukin.shared.components.styles.FormSection
import com.polyforms.boukin.shared.components.styles.PlainTextField
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.BoukinButton
import com.polyforms.boukin.shared.components.styles.BoukinDivider
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.plainClickable
import com.polyforms.boukin.shared.isCancellation
import com.polyforms.boukin.shared.platform.CameraView
import com.polyforms.boukin.shared.platform.SheetBar
import com.polyforms.boukin.shared.platform.BoukinSheet
import com.polyforms.boukin.shared.platform.pickedPhoto
import com.polyforms.boukin.shared.platform.scaledJpeg
import com.polyforms.boukin.shared.reportError
import com.polyforms.boukin.shared.track
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Drives one shelf photo: capture, detection, then the checklist, whose ticked books go to the AI
 * import ([AIImport]), which adds and prepares them after the sheet has closed. A book not yet
 * saved when the app is killed is simply not there; importing the photo again shows the saved ones
 * as already owned.
 */
class ShelfImportViewModel(private val client: ScanClient) {
    enum class Step { CAMERA, DETECTING, CHECKLIST, NO_RESULT, FAILED }

    var step by mutableStateOf(Step.CAMERA)
        private set
    var photo by mutableStateOf<Bitmap?>(null)
        private set
    var books by mutableStateOf<List<DetectedBook>>(emptyList())
        private set
    var ticked by mutableStateOf<Set<Int>>(emptySet())
        private set
    var failure by mutableStateOf<String?>(null)
        private set
    var paywallShown by mutableStateOf(false)
    private var jpeg: ByteArray? = null
    private val crops = mutableMapOf<Int, ImageBitmap?>()

    /** What a new photo ticks, and what "Tout sélectionner" ticks again: the books read, but those the reader has already. */
    private val tickable: Set<Int> get() = books.filter { !it.owned && it.isNamed }.map { it.id }.toSet()

    suspend fun detect(jpeg: ByteArray) {
        this.jpeg = jpeg
        photo = withContext(Dispatchers.Default) { BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size) }
        crops.clear()
        failure = null
        step = Step.DETECTING
        try {
            books = client.detectShelf(jpeg)
            track(AnalyticsEvent.ShelfDetected(books.size))
            ticked = tickable
            step = if (books.isEmpty()) Step.NO_RESULT else Step.CHECKLIST
        } catch (error: Throwable) {
            if (isCancellation(error)) throw error
            if ((error as? ApiError)?.opensSubscription == true) {
                step = Step.CAMERA
                paywallShown = true
            } else {
                failure = reportError(error)
                step = Step.FAILED
            }
        }
    }

    suspend fun retry() {
        val jpeg = jpeg ?: return retake()
        detect(jpeg)
    }

    fun retake() {
        jpeg = null
        photo = null
        books = emptyList()
        ticked = emptySet()
        crops.clear()
        failure = null
        step = Step.CAMERA
    }

    fun toggle(id: Int) {
        if (books.firstOrNull { it.id == id }?.isNamed != true) return
        if (id in ticked) ticked = ticked - id else tick(id)
    }

    /**
     * Ticks a book the photo did not propose. While nothing is shared, it is not shared either: its
     * lock was not there to close.
     */
    private fun tick(id: Int) {
        if (sharesNothing) books = books.map { if (it.id == id) it.copy(hidden = true) else it }
        ticked = ticked + id
    }

    fun tickAll() {
        ticked = tickable
    }

    fun untickAll() {
        ticked = emptySet()
    }

    /** Keeps a book from friends, or shares it again. */
    fun toggleHidden(id: Int) {
        books = books.map { if (it.id == id) it.copy(hidden = !it.hidden) else it }
    }

    /**
     * Whether every book to add is kept from friends: a spine not read yet or a book already owned
     * only counts once ticked. A photo with nothing else is judged whole.
     */
    val sharesNothing: Boolean
        get() {
            val toAdd = tickable + ticked
            val judged = if (toAdd.isEmpty()) books else books.filter { it.id in toAdd }
            return judged.isNotEmpty() && judged.all { it.hidden }
        }

    /** Locks the whole photo, the unticked included: one ticked afterwards is not shared either. */
    fun shareNothing(hidden: Boolean) {
        books = books.map { it.copy(hidden = hidden) }
    }

    /** A spine read wrong, or not at all, named by hand: it is then ticked. */
    fun correct(id: Int, title: String, authors: List<String>) {
        val trimmed = title.trim()
        if (trimmed.isEmpty()) return
        // Before the title: named, the book would count in `sharesNothing`.
        tick(id)
        books = books.map { if (it.id == id) it.copy(title = trimmed, authors = authors, coverURL = null) else it }
    }

    suspend fun loadCovers(candidates: List<DetectedBook>) {
        for (batch in candidates.chunked(6)) {
            val urls = try {
                client.shelfCovers(batch)
            } catch (error: Exception) {
                if (isCancellation(error)) throw error
                reportError(error)
                continue
            }
            // By what the search asked: a lock closed meanwhile keeps the cover, a title corrected does not.
            val covers = batch.zip(urls).associate { (asked, url) -> Triple(asked.id, asked.title, asked.authors) to url }
            books = books.map { book -> covers[Triple(book.id, book.title, book.authors)]?.let { book.copy(coverURL = it) } ?: book }
        }
    }

    /** The book's spine or cover, cut out of the photo. */
    fun crop(book: DetectedBook): ImageBitmap? = crops.getOrPut(book.id) {
        val photo = photo ?: return@getOrPut null
        val box = book.box
        val x = (box.x * photo.width).toInt().coerceIn(0, photo.width - 1)
        val y = (box.y * photo.height).toInt().coerceIn(0, photo.height - 1)
        val w = (box.width * photo.width).toInt().coerceIn(1, photo.width - x)
        val h = (box.height * photo.height).toInt().coerceIn(1, photo.height - y)
        runCatching { Bitmap.createBitmap(photo, x, y, w, h).asImageBitmap() }.getOrNull()
    }

    /** The ticked books, handed to the AI import: they land in the library while the sheet closes. */
    fun addTicked() {
        val chosen = books.filter { it.id in ticked }
        AIImport.start(chosen, add = client::addDetected)
    }
}

/** Several books from one photo: the camera, the reading, the checklist; the AI import adds them once it closes. */
@Composable
fun ShelfImportScreen(
    onDismiss: () -> Unit,
    startJpeg: ByteArray? = null,
    /** Nothing was recognized and the reader would rather type a title: the import closes and the add sheet opens on its title field. */
    onTypeTitle: () -> Unit = {},
    client: ScanClient = ScanClient.live,
) {
    // In the app's scheme; the camera and the photo's analysis stay on black (below).
    com.polyforms.boukin.shared.components.styles.BoukinTheme {
        val scope = rememberCoroutineScope()
        val viewModel = remember { ShelfImportViewModel(client) }
        val context = LocalContext.current
        var captureRequest by remember { mutableIntStateOf(0) }
        val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            if (uri == null) return@rememberLauncherForActivityResult
            scope.launch {
                val jpeg = withContext(Dispatchers.IO) {
                    pickedPhoto(context, uri, maxDimension = 2400)?.scaledJpeg(2400)
                } ?: return@launch
                viewModel.detect(jpeg)
            }
        }
        LaunchedEffect(Unit) { startJpeg?.let { viewModel.detect(it) } }
        val onCamera = viewModel.step == ShelfImportViewModel.Step.CAMERA
        // Dark in both schemes: the camera and the photo's analysis draw on black.
        val immersive = onCamera || viewModel.step == ShelfImportViewModel.Step.DETECTING
        com.polyforms.boukin.shared.components.styles.BoukinTheme(dark = immersive || com.polyforms.boukin.shared.components.isAppInDarkTheme()) {
        Box(Modifier.fillMaxSize().background(if (onCamera) Color.Black else Boukin.colors.groupedBackground)) {
            when (viewModel.step) {
                ShelfImportViewModel.Step.CAMERA -> {
                    CameraView(captureRequest, Modifier.fillMaxSize(), maxDimension = 2400) { jpeg -> scope.launch { viewModel.detect(jpeg) } }
                    Column(
                        Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(bottom = 48.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        Text(
                            L("Tranches bien lisibles, ou couvertures posées à plat."),
                            style = Boukin.type.footnote,
                            color = Color.White,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(horizontal = 24.dp).background(Color.Black.copy(alpha = 0.4f), CircleShape).padding(horizontal = 12.dp, vertical = 6.dp),
                        )
                        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                            com.polyforms.boukin.features.scan.components.organisms.Shutter { captureRequest += 1 }
                            Box(
                                Modifier.align(Alignment.CenterStart).padding(start = 32.dp).size(52.dp).background(Color.Black.copy(alpha = 0.4f), CircleShape)
                                    .plainClickable { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                                contentAlignment = Alignment.Center,
                            ) { Icon(Symbol("photo.on.rectangle"), L("Choisir une photo"), Modifier.size(24.dp), tint = Color.White) }
                        }
                    }
                    CameraBarTitle(L("Scanner une étagère"))
                }
                // The AI at work: Siri's orb on a dark page, with the one thing happening said under it.
                ShelfImportViewModel.Step.DETECTING -> com.polyforms.boukin.features.scan.components.organisms.AIWaitPage(L("Analyse de l'étagère"))
                ShelfImportViewModel.Step.CHECKLIST -> DiscoveryTipHost(listOf(DiscoveryTip.HIDE_IMPORTED)) {
                    ShelfChecklistPage(viewModel) {
                        viewModel.addTicked()
                        onDismiss()
                    }
                }
                ShelfImportViewModel.Step.NO_RESULT -> com.polyforms.boukin.features.scan.components.organisms.ScanNoResultPage(
                    L("Photographiez les tranches de face, bien éclairées, ou posez les couvertures à plat sans qu'elles se chevauchent."),
                    onRetake = viewModel::retake,
                    onTypeTitle = onTypeTitle,
                )
                ShelfImportViewModel.Step.FAILED -> com.polyforms.boukin.features.scan.components.organisms.ScanFailedPage(viewModel.failure, onRetry = { scope.launch { viewModel.retry() } }, onRetake = viewModel::retake)
            }
            Box(Modifier.statusBarsPadding().padding(16.dp)) { ToolbarIconButton(L("Fermer"), "xmark", onClick = onDismiss) }
        }
        }
        if (viewModel.paywallShown) {
            com.polyforms.boukin.features.subscription.AllowanceSpent(PremiumTrigger.SHELF_IMPORT) {
                viewModel.paywallShown = false
                onDismiss()
            }
        }
    }
}

/**
 * Every book of the photo, one plain row each, no box around them, the tick on the right: the books
 * read first, ticked unless the reader owns them already, then the spines the model could not read,
 * each drawn as its cut of the photo in the cover's place. The order is the server's. Adding costs
 * nothing, so the button only counts the books.
 *
 * The tick of a row ticks; the rest of a row opens the correction sheet, so a tap meant to tick
 * never opens a sheet. A ticked row carries a lock beside its tick: closed, the book is added without
 * being shared with friends.
 */
@Composable
private fun ShelfChecklistPage(viewModel: ShelfImportViewModel, onAddTicked: () -> Unit) {
    val colors = Boukin.colors
    val scope = rememberCoroutineScope()
    LaunchedEffect(viewModel) {
        viewModel.loadCovers(viewModel.books.filter { !it.title.isNullOrBlank() && it.authors.isNotEmpty() && it.coverURL == null })
    }
    var correcting by remember { mutableStateOf<DetectedBook?>(null) }
    val ticked = viewModel.ticked
    val books = viewModel.books
    // The row whose lock the bubble shows: the first ticked, kept once known, so the bubble never
    // jumps from one row to the next.
    var tipRow by remember { mutableStateOf<Int?>(null) }
    val firstTicked = books.firstOrNull { it.id in ticked }?.id
    LaunchedEffect(firstTicked) { if (tipRow == null) tipRow = firstTicked }
    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize().statusBarsPadding(), contentPadding = PaddingValues(top = 72.dp, bottom = 140.dp)) {
            item(key = "title") {
                Text(
                    L("%lld livres trouvés", books.size),
                    style = Boukin.type.largeTitle.copy(fontWeight = FontWeight.Bold),
                    color = colors.label,
                    modifier = Modifier.padding(start = 20.dp, end = 20.dp, bottom = 16.dp),
                )
            }
            items(books, key = { it.id }) { book ->
                val isTicked = book.id in ticked
                Column {
                    Row(
                        Modifier.fillMaxWidth().plainClickable { correcting = book }.padding(horizontal = 20.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(Modifier.graphicsLayer { alpha = if (isTicked || !book.isNamed) 1f else 0.5f }) {
                            if (book.isNamed) {
                                BookCover(book.asCoverBook, 40.dp, showsPlaceholderAuthor = false)
                            } else {
                                SpineCrop(viewModel.crop(book))
                            }
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            if (book.isNamed) {
                                // A title in capitals beside "Déjà chez vous" split its one word in two: it is set smaller instead.
                                WholeWordsText(book.title ?: "", style = Boukin.type.body.copy(color = colors.label))
                                val details = listOfNotNull(book.byline, book.volume?.let { L("Tome %lld", it) })
                                if (details.isNotEmpty()) Text(details.joinToString(" · "), style = Boukin.type.subheadline, color = colors.secondaryLabel, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            } else {
                                // The warning sign alone in orange, so the row is seen; the title stays in the list's ink.
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Symbol("exclamationmark.triangle.fill"), null, Modifier.size(16.dp), tint = colors.orange)
                                    Text(L("Tranche illisible"), style = Boukin.type.body, color = colors.label)
                                }
                                Text(L("Touchez pour saisir le titre"), style = Boukin.type.subheadline, color = colors.secondaryLabel)
                            }
                        }
                        if (book.owned) {
                            Text(
                                L("Déjà chez vous"),
                                style = Boukin.type.caption.copy(fontWeight = FontWeight.SemiBold),
                                color = colors.label,
                                modifier = Modifier.background(colors.tertiaryFill, CircleShape).padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                        if (isTicked) ShareLockButton(book.hidden, showsTip = book.id == tipRow) { viewModel.toggleHidden(book.id) }
                        Icon(
                            Symbol(if (isTicked) "checkmark.circle.fill" else "circle"),
                            if (isTicked) L("Décocher") else L("Cocher"),
                            Modifier.size(26.dp).then(if (book.isNamed) Modifier.plainClickable { viewModel.toggle(book.id) } else Modifier),
                            tint = if (isTicked) colors.label else colors.secondaryLabel,
                        )
                    }
                    if (book.id != books.lastOrNull()?.id) BoukinDivider(Modifier.padding(start = 74.dp))
                }
            }
        }
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(colors.groupedBackground).navigationBarsPadding().padding(horizontal = 20.dp, vertical = 12.dp)) {
            BoukinButton(L("Ajouter %lld livres", ticked.size), large = true, fillWidth = true, enabled = ticked.isNotEmpty()) { onAddTicked() }
        }
        Box(Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(16.dp)) {
            ImportOptionsMenu(
                sharesNothing = viewModel.sharesNothing,
                onSelectAll = viewModel::tickAll,
                onDeselectAll = viewModel::untickAll,
                onShareNothing = viewModel::shareNothing,
            )
        }
    }
    correcting?.let { book -> DetectedBookSheet(book, viewModel.crop(book), { correcting = null }) { title, authors ->
        viewModel.correct(book.id, title, authors)
        val edited = viewModel.books.first { it.id == book.id }
        if (!edited.title.isNullOrBlank()) scope.launch { viewModel.loadCovers(listOf(edited)) }
    } }
}

/** The photo with a box on every book read off it, the one being looked at in yellow. */
@Composable
private fun ShelfPhoto(photo: Bitmap, books: List<DetectedBook>, highlighted: Int?, modifier: Modifier = Modifier) {
    val image = remember(photo) { photo.asImageBitmap() }
    BoxWithConstraints(modifier.fillMaxWidth().aspectRatio(photo.width.toFloat() / photo.height).clip(RoundedCornerShape(12.dp))) {
        Image(image, null, Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds)
        books.forEach { book ->
            val isHighlighted = book.id == highlighted
            Box(
                Modifier.offset(maxWidth * book.box.x.toFloat(), maxHeight * book.box.y.toFloat())
                    .size(maxWidth * book.box.width.toFloat(), maxHeight * book.box.height.toFloat())
                    .border(if (isHighlighted) 3.dp else 1.5.dp, if (isHighlighted) Color.Yellow else Color.Green),
            )
        }
    }
}

/** A book's title and authors typed by hand, its spine shown above. */
@Composable
private fun DetectedBookSheet(book: DetectedBook, crop: ImageBitmap?, onDismiss: () -> Unit, onSave: (String, List<String>) -> Unit) {
    var title by remember { mutableStateOf(book.title ?: "") }
    var authors by remember { mutableStateOf(book.authors.joinToString(", ")) }
    BoukinSheet(onDismiss) { dismiss ->
        SheetBar(
            L("Corriger"),
            leading = { ToolbarIconButton(L("Annuler"), "xmark", onClick = dismiss) },
            trailing = {
                ToolbarIconButton(L("Valider"), "checkmark", prominent = true, enabled = title.isNotBlank()) {
                    onSave(title.trim(), authors.split(",").map { it.trim() }.filter { it.isNotEmpty() })
                    dismiss()
                }
            },
        )
        Column(Modifier.padding(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            crop?.let { Image(it, null, Modifier.fillMaxWidth().size(120.dp), contentScale = ContentScale.Fit) }
            FormSection(L("Titre")) {
                PlainTextField(title, { title = it }, L("Titre du livre"), Modifier.padding(16.dp))
            }
            FormSection(L("Auteurs")) {
                PlainTextField(authors, { authors = it }, L("Séparés par des virgules"), Modifier.padding(16.dp))
            }
        }
    }
}
