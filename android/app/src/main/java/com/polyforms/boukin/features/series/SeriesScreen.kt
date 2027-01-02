package com.polyforms.boukin.features.series

import kotlinx.coroutines.async
import kotlinx.coroutines.MainScope
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.shell.DiscoveryTipHost
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.polyforms.boukin.features.authors.AuthorScreen
import com.polyforms.boukin.features.book.BookScreen
import com.polyforms.boukin.features.book.components.pages.GenreEditSheet
import com.polyforms.boukin.features.book.components.pages.RatingPromptSheet
import com.polyforms.boukin.features.book.components.pages.RatingSubject
import com.polyforms.boukin.features.discover.AnnouncedVolumeScreen
import com.polyforms.boukin.features.friends.FriendBookScreen
import com.polyforms.boukin.features.series.components.organisms.SeriesActionsMenu
import com.polyforms.boukin.features.series.components.organisms.SeriesMenuAction
import com.polyforms.boukin.features.series.components.pages.MergeSeriesSheet
import com.polyforms.boukin.features.series.components.pages.SeriesAction
import com.polyforms.boukin.features.series.components.pages.SeriesEditSheet
import com.polyforms.boukin.features.series.components.pages.SeriesPage
import com.polyforms.boukin.features.series.components.pages.VolumeCountSheet
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.atoms.AsyncToolbarButton
import com.polyforms.boukin.shared.components.styles.IconGesture
import com.polyforms.boukin.shared.components.styles.iconGesture
import com.polyforms.boukin.shared.components.molecules.GeneratingPillHost
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.ReloadsOnWideChange
import com.polyforms.boukin.shared.platform.ScreenBar
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator
import kotlinx.coroutines.launch

private enum class SeriesSheet { RATE, MERGE, VOLUME_COUNT, EDIT, GENRE }

/** A saga, the reader's or a friend's copy of it. */
@Composable
fun SeriesScreen(
    seriesId: String,
    proposal: SeriesProposal? = null,
    friend: SeriesFriend? = null,
    client: SeriesClient = SeriesClient.live,
    /** What its opener knew of the saga, drawn while the first answer comes. */
    opening: SeriesOpening? = null,
) {
    val scope = rememberCoroutineScope()
    val viewModel = remember(seriesId, friend) { SeriesViewModel(seriesId, proposal, friend, client, scope) }
    val navigator = currentNavigator
    var sheet by remember { mutableStateOf<SeriesSheet?>(null) }
    var merged by remember { mutableStateOf(false) }
    // An annex added outlives the page it was asked from, and this one once it is put away.
    val additions = remember { MainScope() }

    LaunchedEffect(seriesId) {
        viewModel.load()
        viewModel.buildCatalogueIfAwaiting()
    }
    LaunchedEffect(seriesId) { viewModel.loadReleases() }
    ReloadsOnWideChange {
        viewModel.load()
        viewModel.loadReleases()
    }

    // The reader's own copy of a volume the friend lacks.
    fun open(copy: Book) = navigator.push(onPop = { scope.launch { viewModel.load() } }) {
        BookScreen(copy.id, onChanged = { scope.launch { viewModel.load() } }, onDeleted = { scope.launch { viewModel.load() } }, seed = copy)
    }

    DiscoveryTipHost(listOf(DiscoveryTip.SERIES), Modifier.background(Boukin.colors.groupedBackground)) {
        SeriesPage(
            series = viewModel.series,
            owned = viewModel.owned,
            opinion = viewModel.opinion,
            isLoading = viewModel.isLoading,
            opening = opening,
            errorMessage = viewModel.errorMessage.takeIf { viewModel.series == null },
            language = viewModel.language,
            friend = viewModel.friend,
            isFollowed = viewModel.isFollowed,
            addingTitle = viewModel.addingTitle,
            releases = viewModel.releases,
            takenFormat = viewModel.takenFormat,
            announcedVolume = viewModel::announcedVolume,
            unownedVolume = viewModel::unownedVolume,
            isHeardEdition = viewModel.isHeardEdition,
            name = viewModel.name,
        ) { action ->
            when (action) {
                is SeriesAction.OpenBook -> navigator.push {
                    val f = viewModel.friend
                    if (f != null) {
                        FriendBookScreen(f.id, action.book.id, f.name, seed = action.book)
                    } else {
                        BookScreen(action.book.id, onChanged = { scope.launch { viewModel.load() } }, onDeleted = { scope.launch { viewModel.load() } }, seed = action.book)
                    }
                }
                SeriesAction.Rate -> sheet = SeriesSheet.RATE
                SeriesAction.EditGenre -> sheet = SeriesSheet.GENRE
                is SeriesAction.SetFollowed -> viewModel.setFollowed(action.followed)
                is SeriesAction.OpenAuthor -> navigator.push {
                    // The reader may hold nothing of theirs, on a saga only offered.
                    AuthorScreen(action.author.key, action.author.name, isOffered = true)
                }
                is SeriesAction.OpenAnnounced -> viewModel.copyOf(action.volume)?.let(::open) ?: viewModel.announcedSaga?.let { saga ->
                    navigator.push(onPop = { scope.launch { viewModel.load() } }) { AnnouncedVolumeScreen(saga, action.volume, linksToSaga = false) }
                }
                is SeriesAction.OpenAnnex -> viewModel.copyOf(action.annex.volume)?.let(::open) ?: navigator.push {
                    AnnexVolumeScreen(action.annex) { status, format, hidden ->
                        additions.async { viewModel.add(action.annex.volume, action.annex.author, format, status, hidden) }.await()
                    }
                }
                is SeriesAction.Add -> viewModel.add(action.volume, action.author, action.format, action.status)
                SeriesAction.Retry -> viewModel.load()
                SeriesAction.DeclareVolumeCount -> sheet = SeriesSheet.VOLUME_COUNT
                SeriesAction.OpenPrinted -> viewModel.printedEdition.let { (id, proposal) -> navigator.push { SeriesScreen(id, proposal) } }
            }
        }
        GeneratingPillHost(viewModel.isGenerating)
        if (viewModel.isSaving) Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.1f)), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        val isFirstLoad = viewModel.isLoading && viewModel.series == null && viewModel.owned.isEmpty()
        ScreenBar(
            title = if (viewModel.series == null) viewModel.name.ifEmpty { L("Série") } else null,
            // Whose copy of the saga this is, once there is one to show.
            subtitle = if (isFirstLoad) null else viewModel.friend?.name,
        ) {
            if (viewModel.friend == null) {
                AsyncToolbarButton(if (viewModel.isFavorite) L("Retirer des favoris") else L("Ajouter aux favoris"), if (viewModel.isFavorite) "heart.fill" else "heart", Modifier.iconGesture(IconGesture.BEAT, viewModel.isFavorite), showsRing = false) {
                    viewModel.setFavorite(!viewModel.isFavorite)
                }
                val series = viewModel.series
                val first = viewModel.firstVolume
                if (viewModel.owned.isEmpty() && series != null && first != null) {
                    AsyncToolbarButton(L("Ajouter à mes séries"), "plus", enabled = viewModel.addingTitle == null, showsRing = false) { viewModel.add(first, series.author) }
                }
                if (viewModel.owned.isNotEmpty()) {
                    SeriesActionsMenu(viewModel.series?.isProvisional == true, viewModel.owned.size) { action ->
                        when (action) {
                            SeriesMenuAction.EDIT -> sheet = SeriesSheet.EDIT
                            SeriesMenuAction.DECLARE_VOLUME_COUNT -> sheet = SeriesSheet.VOLUME_COUNT
                            SeriesMenuAction.MERGE -> sheet = SeriesSheet.MERGE
                            SeriesMenuAction.DELETE -> scope.launch { if (viewModel.delete()) navigator.pop() }
                        }
                    }
                }
            }
        }
    }

    val dismiss = { sheet = null }
    when (sheet) {
        SeriesSheet.RATE -> RatingPromptSheet(
            viewModel.opinion?.rating,
            dismiss,
            subject = RatingSubject.SERIES,
            onRemove = {
                sheet = null
                scope.launch { viewModel.rate(0.0) }
            },
        ) { stars ->
            sheet = null
            scope.launch { viewModel.rate(stars) }
        }
        SeriesSheet.MERGE -> MergeSeriesSheet(
            viewModel.seriesId,
            viewModel.name,
            viewModel.series?.isAudio ?: (viewModel.owned.firstOrNull()?.format == BookFormat.AUDIOBOOK),
            viewModel.series?.author ?: viewModel.owned.firstOrNull()?.authors?.firstOrNull(),
            viewModel.owned.size,
            viewModel::mergeCandidates,
            onDismiss = {
                sheet = null
                if (merged) navigator.pop()
            },
        ) { target ->
            viewModel.merge(target).also { if (it == null) merged = true }
        }
        SeriesSheet.VOLUME_COUNT -> VolumeCountSheet(viewModel.name, viewModel.opinion?.volumeCount ?: maxOf(viewModel.highestOwnedVolume, 1), dismiss) { viewModel.declareVolumeCount(it) }
        SeriesSheet.EDIT -> SeriesEditSheet(
            viewModel.name,
            viewModel.takenFormat,
            viewModel.series?.description,
            viewModel.series?.isAudio ?: (viewModel.takenFormat == BookFormat.AUDIOBOOK),
            viewModel.series?.let { !it.isProvisional && !it.isAwaitingCatalogue } ?: false,
            dismiss,
        ) { viewModel.correct(it) }
        SeriesSheet.GENRE -> viewModel.owned.firstOrNull()?.let { volume ->
            GenreEditSheet(volume, viewModel::subgenres, dismiss) { viewModel.correctGenre(it) }
        }
        null -> Unit
    }
    val error = viewModel.errorMessage
    if (error != null && viewModel.series != null) BoukinAlert(L("Une erreur est survenue"), error, onDismiss = { viewModel.errorMessage = null })
}
