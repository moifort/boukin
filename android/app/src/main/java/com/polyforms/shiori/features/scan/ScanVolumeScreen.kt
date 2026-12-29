package com.polyforms.shiori.features.scan

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import com.polyforms.shiori.features.discover.DiscoveryVolume
import com.polyforms.shiori.features.scan.components.pages.ScanReviewAction
import com.polyforms.shiori.features.scan.components.pages.ScanReviewPage
import com.polyforms.shiori.shared.DiscoveryTip
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.ShioriTheme
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.currentNavigator
import com.polyforms.shiori.shared.shell.DiscoveryTipHost

/** What a review asks, carried out by the scan on the review's own model. */
typealias ScanReviewPerform = suspend (action: ScanReviewAction, on: ScanViewModel, open: (DiscoveryVolume) -> Unit) -> Unit

/**
 * A volume of the scanned book's saga that the reader lacks, tapped in the review's row: the same
 * review as the scan's — "Ajouter" and "Ajouter la série", each with its menu — drawn from the
 * catalogue in the scanned edition, then from the volume's description once the server gave it. No
 * scan is spent. What it asks is carried out by the scan, as the review's.
 */
@Composable
fun ScanVolumeScreen(volume: ScanVolumeSession, perform: ScanReviewPerform) {
    val navigator = currentNavigator
    val viewModel = volume.viewModel
    val described = volume.describer.release.described
    fun push(next: ScanVolumeSession) = navigator.push(onPop = { volume.openLacking = null }) { ScanVolumeScreen(next, perform) }
    LaunchedEffect(volume.describer) { volume.describer.describe() }
    // Put away and taken up again, the volume opened from this one is still over it.
    LaunchedEffect(Unit) { volume.openLacking?.let(::push) }
    // In the scheme of the scan it was opened from.
    ShioriTheme(dark = Shiori.colors.isDark) {
        Box(Modifier.fillMaxSize().background(Shiori.colors.groupedBackground)) {
            // Drawn again once described: the edits begin again.
            key(described) {
                // Once described: the page drawn again would take the bubble away.
                DiscoveryTipHost(if (described) listOf(DiscoveryTip.HIDE_SCANNED) else emptyList()) {
                    ScanReviewPage(
                        volume.currentEdits(),
                        ownedCopy = viewModel.ownedCopy,
                        isSaving = viewModel.isSaving,
                        awaitable = viewModel.awaitable,
                        loadSubgenres = viewModel::subgenres,
                        loadVocabulary = viewModel::vocabulary,
                        sagaVolumes = viewModel.sagaVolumes,
                        isCataloguingSaga = viewModel.isCataloguingSaga,
                        wishable = viewModel.wishable,
                        wanted = viewModel.wanted,
                        onBack = { navigator.pop() },
                        communityRating = viewModel.communityRating,
                    ) { action ->
                        perform(action, viewModel) { push(volume.open(it)) }
                    }
                }
            }
        }
        viewModel.error?.let { ShioriAlert(L("Ajout impossible"), it, onDismiss = { viewModel.error = null }) }
    }
}
