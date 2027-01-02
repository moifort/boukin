package com.polyforms.boukin.features.scan

import com.polyforms.boukin.features.wishlist.Wish
import com.polyforms.boukin.features.library.LibraryDestination
import com.polyforms.boukin.shared.shell.DiscoveryTipHost
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.features.scan.components.organisms.CameraBarTitle
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.discover.DiscoveryVolume
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.scan.components.organisms.ScanAnalyzingPage
import com.polyforms.boukin.features.scan.components.organisms.ScanFailedPage
import com.polyforms.boukin.features.scan.components.organisms.ScanNoResultPage
import com.polyforms.boukin.features.scan.components.organisms.ViewfinderOverlay
import com.polyforms.boukin.features.scan.components.pages.ScanReviewAction
import com.polyforms.boukin.features.scan.components.pages.ScanReviewPage
import com.polyforms.boukin.features.subscription.components.pages.PremiumTrigger
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookOrigin
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.atoms.ToolbarIconButton
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.CameraView
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator
import kotlinx.coroutines.launch

/** How a scan starts: on the camera, or on a photo, a title or a link already given. */
sealed interface ScanStart {
    data object Camera : ScanStart

    /** Read once the scan is open, behind its analysis; null when the phone cannot read the photo. */
    class Photo(val jpeg: suspend () -> ByteArray?) : ScanStart
    data class Title(val title: String) : ScanStart
    data class Link(val link: String) : ScanStart

    /** Where a book saved from this start came from, unless the caller knows better. */
    val origin: BookOrigin.Kind
        get() = when (this) {
            Camera, is Photo -> BookOrigin.Kind.SCAN
            is Title -> BookOrigin.Kind.SEARCH
            is Link -> BookOrigin.Kind.SHARE
        }

    /** Whether the pass begins on the viewfinder: the other starts bring what to analyse with them. */
    val opensCamera: Boolean get() = this is Camera
}

/** How the reader leaves the scan. The caller closes it at once and goes where each leads. */
sealed interface ScanExit {
    data object Close : ScanExit

    /** Nothing was recognized and the reader would rather type the title: the add sheet, on its title field. */
    data object TypeTitle : ScanExit

    /** The review put away as a floating cover. */
    data object PutAway : ScanExit

    /** The same, on the page of what the reader keeps of the book already. */
    data class Open(val page: LibraryDestination) : ScanExit

    /** The book awaited rather than added: the caller sends the request, which may take a web search, behind the scan. */
    data class AwaitEdition(val draft: BookDraft, val format: ReleaseFormat) : ScanExit
    data class Added(val book: Book) : ScanExit
    data class Wished(val wish: Wish) : ScanExit
}

/**
 * A cover scan, from the camera to the book added. Its state is the session's: the review put away is
 * drawn afresh from it when taken up again.
 */
@Composable
fun ScanScreen(session: ScanSession, onExit: (ScanExit) -> Unit) {
    // In the app's scheme; the camera and the analysis stay on black (below).
    com.polyforms.boukin.shared.components.styles.BoukinTheme {
        val scope = rememberCoroutineScope()
        val viewModel = session.viewModel
        val navigator = currentNavigator

        // Runs an addition the reader may walk away from: the floating cover says it is under way, and
        // a volume's refusal, whose page they left, is said by the scan's own on their return.
        suspend fun <Added : Any> saving(on: ScanViewModel, add: suspend () -> Added?, done: (Added) -> Unit) = session.carryOut {
            session.isSaving = true
            val added = try {
                add()
            } finally {
                session.isSaving = false
            }
            if (added != null) {
                done(added)
            } else if (session.isPutAway && on !== session.viewModel) {
                session.viewModel.error = on.error
                on.error = null
            }
        }

        // What a review asks — the scanned book's, or a volume's opened from its row —, carried out on
        // its own model.
        suspend fun perform(action: ScanReviewAction, on: ScanViewModel, open: (DiscoveryVolume) -> Unit) {
            when (action) {
                is ScanReviewAction.Save -> saving(on, { on.save(action.draft, action.series) }) { onExit(ScanExit.Added(it)) }
                ScanReviewAction.Close -> onExit(ScanExit.Close)
                ScanReviewAction.PutAway -> onExit(ScanExit.PutAway)
                is ScanReviewAction.Open -> onExit(ScanExit.Open(action.page))
                // Not in yet, so nothing claims it is: the floating cover does.
                is ScanReviewAction.AwaitEdition -> onExit(ScanExit.AwaitEdition(action.draft, action.format))
                is ScanReviewAction.Wish -> saving(on, { on.wish(action.draft) }) { onExit(ScanExit.Wished(it)) }
                is ScanReviewAction.LanguageOrFormatChanged -> on.loadReview(action.language, action.format)
                is ScanReviewAction.IdentityChanged -> on.loadHoldings(action.draft)
                is ScanReviewAction.OpenLacking -> open(action.volume)
            }
        }
        fun push(volume: ScanVolumeSession) =
            navigator.push(onPop = { session.openLacking = null }) { ScanVolumeScreen(volume, perform = ::perform) }

        var captureRequest by remember { mutableIntStateOf(0) }
        LaunchedEffect(Unit) {
            // Taken up again: the book is under review already, a volume of its saga perhaps open over it.
            if (session.hasBegun) {
                session.openLacking?.let(::push)
                return@LaunchedEffect
            }
            session.hasBegun = true
            when (val start = session.start) {
                ScanStart.Camera -> Unit
                // Closed while the photo is read, the scan is cancelled: no analysis is paid for.
                is ScanStart.Photo -> start.jpeg()?.let { viewModel.capture(it) } ?: viewModel.photoIsUnreadable()
                is ScanStart.Title -> viewModel.lookUpTitle(start.title)
                is ScanStart.Link -> viewModel.lookUp(start.link)
            }
        }
        val onCamera = viewModel.step == ScanViewModel.Step.CAMERA
        // Dark in both schemes: the camera and the analysis draw on black.
        val immersive = onCamera || viewModel.step == ScanViewModel.Step.ANALYZING
        com.polyforms.boukin.shared.components.styles.BoukinTheme(dark = immersive || com.polyforms.boukin.shared.components.isAppInDarkTheme()) {
        Box(Modifier.fillMaxSize().background(if (onCamera) Color.Black else Boukin.colors.groupedBackground)) {
            when (viewModel.step) {
                ScanViewModel.Step.CAMERA -> {
                    CameraView(captureRequest, Modifier.fillMaxSize()) { jpeg -> scope.launch { viewModel.capture(jpeg) } }
                    ViewfinderOverlay(leavesRoomForShutter = true)
                    // On a phone, as iOS: the shutter alone under the frame, the page's name in the bar.
                    Box(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 48.dp)) {
                        com.polyforms.boukin.features.scan.components.organisms.Shutter { captureRequest += 1 }
                    }
                    CameraBarTitle(L("Scanner une couverture"))
                }
                ScanViewModel.Step.ANALYZING -> ScanAnalyzingPage()
                ScanViewModel.Step.REVIEW -> viewModel.draft?.let { draft ->
                    DiscoveryTipHost(listOf(DiscoveryTip.HIDE_SCANNED)) {
                        ScanReviewPage(
                            session.edits(draft),
                            viewModel.ownedCopy,
                            viewModel.isSaving,
                            viewModel.awaitable,
                            viewModel::subgenres,
                            viewModel::vocabulary,
                            sagaVolumes = viewModel.sagaVolumes,
                            isCataloguingSaga = viewModel.isCataloguingSaga,
                            wishable = viewModel.wishable,
                            wanted = viewModel.wanted,
                            communityRating = viewModel.communityRating,
                        ) { action ->
                            perform(action, viewModel) { lacking ->
                                push(ScanVolumeSession(lacking, draft, session.client).also { session.openLacking = it })
                            }
                        }
                    }
                }
                ScanViewModel.Step.NO_RESULT -> ScanNoResultPage(onRetake = viewModel::retake, onTypeTitle = { onExit(ScanExit.TypeTitle) })
                ScanViewModel.Step.FAILED -> ScanFailedPage(viewModel.failure, onRetry = { scope.launch { viewModel.retry() } }, onRetake = viewModel::retake)
            }
            if (viewModel.step != ScanViewModel.Step.REVIEW) {
                Box(Modifier.statusBarsPadding().padding(16.dp)) { ToolbarIconButton(L("Fermer"), "xmark") { onExit(ScanExit.Close) } }
            }
        }
        }
        if (viewModel.paywallShown) {
            com.polyforms.boukin.features.subscription.AllowanceSpent(PremiumTrigger.SCAN_ALLOWANCE_SPENT) {
                viewModel.paywallShown = false
                onExit(ScanExit.Close)
            }
        }
        viewModel.error?.let { BoukinAlert(L("Le scan a échoué"), it, onDismiss = { viewModel.error = null }) }
    }
}
