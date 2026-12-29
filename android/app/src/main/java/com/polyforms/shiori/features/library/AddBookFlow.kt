package com.polyforms.shiori.features.library

import com.polyforms.shiori.features.book.BookPageDesk
import com.polyforms.shiori.features.wishlist.WishlistArrivals
import com.polyforms.shiori.features.scan.ScanSession
import com.polyforms.shiori.features.scan.ScanExit
import com.polyforms.shiori.features.scan.ScanDesk
import androidx.compose.runtime.key
import android.net.Uri
import androidx.compose.runtime.snapshotFlow
import com.polyforms.shiori.shared.collectOnce
import com.polyforms.shiori.shared.BookOrigin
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
    /** One import, itself alone: another opened the same way is not this one. */
    class Shelf : AddFlow
    data object ShelfPaywall : AddFlow
}

/** Where a scan leads once closed. */
private sealed interface AfterScan {
    /** Nothing was recognized: the add sheet, on its title field. */
    data object TypeTitle : AfterScan

    /** The Library, on the page of what the reader keeps of the book. */
    data class Open(val page: LibraryDestination) : AfterScan
}

/** The add sheet and what it opens: the scan, the shelf import, a photo, a typed title. */
@Composable
fun AddBookFlow(router: AppRouter, desk: ScanDesk, pages: BookPageDesk, arrivals: WishlistArrivals) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val store = LocalSubscriptionStore.current
    var flow by remember { mutableStateOf<AddFlow?>(null) }
    // The add sheet opens on its title field: a scan that recognized nothing hands the reader to the typed title.
    var focusesTitle by remember { mutableStateOf(false) }
    // What a scan was closed for, carried out once its cover has gone: two presentations never cross.
    var afterScan by remember { mutableStateOf<AfterScan?>(null) }
    // Closes one import, and that one alone: an answer that comes back after the reader closed it
    // does not close the one opened since.
    fun close(opened: AddFlow, next: AfterScan? = null) {
        if (flow !== opened) return
        afterScan = next
        flow = null
    }
    LaunchedEffect(flow, desk.open, afterScan) {
        val next = afterScan
        if (flow != null || desk.open != null || next == null) return@LaunchedEffect
        when (next) {
            AfterScan.TypeTitle -> {
                focusesTitle = true
                router.showAddSheet = true
            }
            is AfterScan.Open -> router.openLibrary(LibraryRequest(opens = next.page))
        }
        afterScan = null
    }
    // A book page taken up again meanwhile is put away first: one full screen at a time.
    fun begin(start: ScanStart, origin: BookOrigin.Kind? = null) {
        pages.putAwayOpen()
        desk.begin(start, origin)
    }
    // Leaves a scan the way its reader asked. An answer that comes back after they closed it leads
    // nowhere: the desk no longer knows the scan.
    fun leave(scan: ScanSession, exit: ScanExit) {
        when (exit) {
            // A book on its way in still lands: closed then, the review waits for the answer rather than
            // letting a refusal go unsaid.
            ScanExit.Close -> if (scan.isSaving) desk.putAway(scan.id) else desk.close(scan.id)
            ScanExit.TypeTitle -> if (desk.close(scan.id)) afterScan = AfterScan.TypeTitle
            ScanExit.PutAway -> desk.putAway(scan.id)
            is ScanExit.Open -> if (desk.putAway(scan.id)) afterScan = AfterScan.Open(exit.page)
            // Looked up on the web, up to fifteen seconds: the reader goes back where they were, the
            // cover floating until it is in.
            is ScanExit.AwaitEdition -> if (desk.open?.id == scan.id) {
                scope.launch { arrivals.add(exit.draft, exit.format, scan.id) { desk.close(scan.id) } }
            }
            // The reader stays where they were: the cover says it, and opens it.
            is ScanExit.Added -> scope.launch { desk.land(ScanDesk.Landed.OfBook(exit.book), scan.id) }
            is ScanExit.Wished -> scope.launch { desk.land(ScanDesk.Landed.OfWish(exit.wish), scan.id) }
        }
    }
    fun photo(uri: Uri) = ScanStart.Photo { withContext(Dispatchers.IO) { pickedPhoto(context, uri, maxDimension = 1000)?.scaledJpeg() } }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) begin(photo(uri))
    }
    // A page shared from a browser or a bookshop app opens on its book; a shared photo is scanned.
    LaunchedEffect(Unit) {
        com.polyforms.shiori.MainActivity.shared.collectOnce { intake ->
            // What is shared while a scan or a book page is open, or leads to the typed title, waits for its turn.
            snapshotFlow { desk.open != null || pages.open != null || flow is AddFlow.Shelf || afterScan != null || (focusesTitle && router.showAddSheet) }.first { !it }
            begin(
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
                AddBookSource.Camera -> begin(ScanStart.Camera)
                AddBookSource.Shelf -> openShelf()
                AddBookSource.Library -> picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                is AddBookSource.Title -> begin(ScanStart.Title(source.query))
            }
        }
    }
    desk.open?.let { scan ->
        key(scan.id) {
            // Back puts the review away as the bar's button does.
            FullScreenCover({ desk.putAway(scan.id) }) {
                NavigationStack { ScanScreen(scan) { exit -> leave(scan, exit) } }
            }
        }
    }
    when (val shown = flow) {
        is AddFlow.Shelf -> FullScreenCover({ close(shown) }) {
            ShelfImportScreen(onDismiss = { close(shown) }, onTypeTitle = { close(shown, AfterScan.TypeTitle) })
        }
        AddFlow.ShelfPaywall -> PremiumSheet(PremiumTrigger.SHELF_IMPORT) { flow = null }
        null -> Unit
    }
}
