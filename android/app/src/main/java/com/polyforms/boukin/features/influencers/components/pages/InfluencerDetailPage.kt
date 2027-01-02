package com.polyforms.boukin.features.influencers.components.pages

import com.polyforms.boukin.shared.components.molecules.heroBarEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.authors.components.organisms.PersonLoadingHero
import com.polyforms.boukin.features.authors.components.pages.PageSection
import com.polyforms.boukin.features.authors.components.pages.PersonHero
import com.polyforms.boukin.features.home.components.organisms.PosterRow
import com.polyforms.boukin.features.home.components.organisms.PosterRowItem
import com.polyforms.boukin.features.influencers.InfluencerFixtures
import com.polyforms.boukin.features.influencers.InfluencerLink
import com.polyforms.boukin.features.influencers.InfluencerPage
import com.polyforms.boukin.features.wishlist.WishlistRail
import com.polyforms.boukin.features.wishlist.WishlistSource
import com.polyforms.boukin.features.wishlist.components.organisms.WishlistEntryAction
import com.polyforms.boukin.features.wishlist.components.organisms.wishlistPosterItem
import com.polyforms.boukin.features.wishlist.entries
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.book.BookQuickAction
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.glass
import com.polyforms.boukin.shared.components.styles.plainClickable
import com.polyforms.boukin.shared.platform.pageEndRoom
import kotlinx.coroutines.launch
import java.text.NumberFormat

/** Everything an influencer's page can ask for. */
sealed interface InfluencerAction {
    data class OpenBook(val book: Book) : InfluencerAction
    data class Menu(val book: Book, val action: BookQuickAction) : InfluencerAction

    /** A cover of "Liste d'envies": its page, or off the list. */
    data class Wishlist(val action: WishlistEntryAction) : InfluencerAction
    data class OpenLink(val link: InfluencerLink) : InfluencerAction
    data object Refresh : InfluencerAction
}

/**
 * The page of an account whose posts recommended books, drawn as a narrator's is: their picture (their
 * initial on a slate disc without one) over their first cover blurred, the handle, the networks they
 * post on, two sentences on them, a round button with each network's mark, their figures, then the
 * reader's books they recommended: still to read, in the wishlist, read, dropped. Pure and previewable.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InfluencerDetailPage(
    name: String,
    /** Null until the server answered, or when the reader holds nothing of theirs. */
    page: InfluencerPage?,
    isLoading: Boolean,
    errorMessage: String?,
    onAction: suspend (InfluencerAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: InfluencerAction) {
        scope.launch { onAction(action) }
    }
    when {
        // Opened by name: the hero is there on the first frame.
        isLoading && page == null -> PersonLoadingHero(name.trimStart('@').ifEmpty { name }, title = name)
        page != null -> {
            var refreshing by remember { mutableStateOf(false) }
            PullToRefreshBox(refreshing, onRefresh = {
                refreshing = true
                scope.launch {
                    onAction(InfluencerAction.Refresh)
                    refreshing = false
                }
            }) {
                Column(
                    Modifier.fillMaxSize().heroBarEdge().verticalScroll(rememberScrollState()).padding(bottom = pageEndRoom()),
                    verticalArrangement = Arrangement.spacedBy(30.dp),
                ) {
                    PersonHero(
                        page.handle,
                        page.initial,
                        page.avatarURL,
                        page.backdropURL,
                        page.networks ?: L("Conseils"),
                        page.biography,
                        if (page.recommendedCount > 0) figures(page) else null,
                        links = { if (page.links.isNotEmpty()) Links(page.links) { send(InfluencerAction.OpenLink(it)) } },
                    )
                    Rail(L("À lire"), page.toRead, PosterLabel.Context.PILE, ::send)
                    // What the reader does not hold yet, drawn as the wishlist draws its scans.
                    if (page.wishlist.entries.isNotEmpty()) {
                        PageSection(L("Liste d'envies")) {
                            PosterRow(
                                page.wishlist.entries.map { entry ->
                                    wishlistPosterItem(entry, WishlistRail.Source(WishlistSource.SCAN)) { send(InfluencerAction.Wishlist(it)) }
                                },
                            ) {}
                        }
                    }
                    Rail(L("Lus"), page.read, PosterLabel.Context.READ, ::send)
                    Rail(L("Abandonnés"), page.dropped, PosterLabel.Context.RECENT, ::send)
                    if (page.recommendedCount == 0) {
                        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                            EmptyState(
                                "person.badge.plus",
                                L("Aucun conseil dans la bibliothèque"),
                                L("Les livres conseillés par %@ et ajoutés à la pile s'affichent ici.", page.handle),
                            )
                        }
                    }
                }
            }
        }
        else -> Box(Modifier.fillMaxSize().statusBarsPadding(), contentAlignment = Alignment.Center) {
            FailureState(L("Fiche indisponible"), errorMessage ?: L("Aucun livre conseillé par %@ dans votre bibliothèque.", name)) { onAction(InfluencerAction.Refresh) }
        }
    }
}

@Composable
private fun Rail(title: String, books: List<Book>, context: PosterLabel.Context, send: (InfluencerAction) -> Unit) {
    if (books.isEmpty()) return
    PageSection(title) {
        PosterRow(
            books.map { PosterRowItem(it, PosterLabel.of(it, context)) },
            onMenu = { book, action -> send(InfluencerAction.Menu(book, action)) },
        ) { send(InfluencerAction.OpenBook(it)) }
    }
}

/** One round glass button per network that has an address, its mark drawn in the text's colour, its name read by TalkBack. */
@Composable
private fun Links(links: List<InfluencerLink>, onOpen: (InfluencerLink) -> Unit) {
    Row(Modifier.padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        links.forEach { link ->
            val logo = link.platform.logo
            val label = link.platform.label
            if (logo != null && label != null) {
                Box(Modifier.size(48.dp).glass(CircleShape).plainClickable { onOpen(link) }, contentAlignment = Alignment.Center) {
                    Icon(painterResource(logo), L("Ouvrir %@", label), Modifier.size(20.dp), tint = Boukin.colors.label)
                }
            }
        }
    }
}

/** Recommended, read, the mean of the stars, still to read. */
private fun figures(page: InfluencerPage): List<Pair<String, String>> {
    val number = NumberFormat.getIntegerInstance()
    return buildList {
        add(number.format(page.recommendedCount) to L("conseils"))
        add(number.format(page.readCount) to L("lus"))
        page.averageRating?.let { add("★ ${String.format("%.1f", it)}" to L("moyenne")) }
        add(number.format(page.toReadCount) to L("à lire"))
    }
}

@Preview(showBackground = true)
@Composable
private fun InfluencerDetailPagePreview() = PreviewSurface {
    InfluencerDetailPage("@lecturesdelea", InfluencerFixtures.page, isLoading = false, errorMessage = null) {}
}
