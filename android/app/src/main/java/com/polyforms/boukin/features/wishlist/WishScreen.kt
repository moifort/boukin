package com.polyforms.boukin.features.wishlist

import com.polyforms.boukin.features.book.OpensBookPeople
import com.polyforms.boukin.features.book.PutsAway
import com.polyforms.boukin.features.book.components.pages.RecommendationSheet
import com.polyforms.boukin.shared.platform.ReloadsOnWideChange
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.discover.DiscoverClient
import com.polyforms.boukin.features.discover.ReleaseCoverClient
import com.polyforms.boukin.features.discover.ReleaseCoverPicker
import com.polyforms.boukin.features.discover.ReleaseSaga
import com.polyforms.boukin.features.influencers.Recommender
import com.polyforms.boukin.features.influencers.RecommenderPortrait
import com.polyforms.boukin.features.influencers.recommender
import com.polyforms.boukin.features.influencers.rememberRecommenderOpener
import com.polyforms.boukin.features.people.LocalKnownPeople
import com.polyforms.boukin.features.wishlist.components.pages.WishPage
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.currentNavigator

/**
 * A book wished for, connected: opened from the pile's wishlist rail and the wishlist. Describes it
 * as it opens; once added or taken off the list, the page closes on the list that no longer holds it.
 */
@Composable
fun WishScreen(
    wish: Wish,
    client: WishlistClient = WishlistClient.live,
    discover: DiscoverClient = DiscoverClient.live,
    coverClient: ReleaseCoverClient = ReleaseCoverClient.live,
    /** Its own unless the page was put away: taken up again, it stands as it was left. */
    viewModel: WishViewModel = remember(wish.id) { WishViewModel(wish, client, discover) },
    portrait: RecommenderPortrait = remember(wish.id) { RecommenderPortrait() },
) {
    val navigator = currentNavigator
    var choosesCover by remember { mutableStateOf(false) }
    var editsRecommendation by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { viewModel.describe() }
    LaunchedEffect(viewModel.namedSeriesId) { viewModel.loadSaga() }
    ReloadsOnWideChange { viewModel.saga.refresh() }
    val known = LocalKnownPeople.current
    val openRecommender = rememberRecommenderOpener(portrait)
    val recommender = viewModel.wish.recommender
    LaunchedEffect(recommender) {
        known?.recognize(listOf(viewModel.wish.recommendedBy))
        portrait.load(recommender?.accountName)
    }
    OpensBookPeople {
    PutsAway("wish-${wish.id}", viewModel.shown, page = { WishScreen(wish, client, discover, coverClient, viewModel, portrait) }) {
    WishPage(
        wish = viewModel.wish,
        shown = viewModel.shown,
        store = viewModel.store,
        isDescribing = viewModel.isDescribing,
        onAdd = { status, hidden -> if (viewModel.add(status, hidden)) navigator.pop() },
        onRemove = { if (viewModel.remove()) navigator.pop() },
        onChooseCover = { choosesCover = true },
        onEditRecommendation = { editsRecommendation = true },
        sagaVolumes = viewModel.saga.volumes(drawing = viewModel.shown),
        isCataloguingSaga = viewModel.saga.isCataloguing,
        sagaCurrentId = viewModel.saga.currentId,
        onOpenSaga = { viewModel.saga.open(viewModel.saga.destination, navigator) },
        onOpenSagaVolume = { viewModel.saga.open(ReleaseSaga.Destination.Volume(it), navigator) },
        onOpenSagaLacking = { viewModel.saga.open(ReleaseSaga.Destination.Lacking(it), navigator) },
        recommenderAvatar = known?.avatar(viewModel.wish.recommendedBy),
        recommenderPortrait = portrait.url,
        onOpenRecommender = { openRecommender(it.resolved(Recommender.friendsKept)) },
    )
    }
    }
    if (choosesCover) {
        ReleaseCoverPicker(viewModel.shown, viewModel.releaseKey, onDismiss = { choosesCover = false }, client = coverClient, onChosen = viewModel::drawCover)
    }
    if (editsRecommendation) {
        RecommendationSheet(viewModel.wish.recommendation, onDismiss = { editsRecommendation = false }, onSave = viewModel::setRecommendation)
    }
    viewModel.actionError?.let { BoukinAlert(L("Action impossible"), it, onDismiss = { viewModel.actionError = null }) }
}
