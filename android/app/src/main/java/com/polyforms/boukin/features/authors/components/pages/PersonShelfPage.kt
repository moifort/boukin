package com.polyforms.boukin.features.authors.components.pages

import com.polyforms.boukin.shared.components.atoms.FavoriteHeart
import com.polyforms.boukin.shared.platform.pageEndRoom
import com.polyforms.boukin.features.authors.components.organisms.FavoriteAuthorReleasesRail
import com.polyforms.boukin.features.news.UpcomingRelease
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.authors.AuthorListOrder
import com.polyforms.boukin.features.authors.ShelvedPerson
import com.polyforms.boukin.features.authors.components.organisms.AuthorAvatar
import com.polyforms.boukin.features.authors.pillLabel
import com.polyforms.boukin.features.home.components.organisms.PosterRow
import com.polyforms.boukin.features.home.components.organisms.PosterRowItem
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.book.BookQuickAction
import com.polyforms.boukin.shared.book.PosterLabel
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.components.molecules.FilterPill
import com.polyforms.boukin.shared.components.molecules.FilterPills
import com.polyforms.boukin.shared.components.molecules.LoadMoreRow
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.plainClickable
import com.polyforms.boukin.shared.platform.LargeTitle
import kotlinx.coroutines.launch
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface

/** What a person shelf asks of its screen. */
sealed interface PersonShelfAction<out Person> {
    data class OpenPerson<Person>(val person: Person) : PersonShelfAction<Person>
    data class OpenBook(val book: Book) : PersonShelfAction<Nothing>
    data class Order(val order: AuthorListOrder) : PersonShelfAction<Nothing>
    data class Menu(val book: Book, val action: BookQuickAction) : PersonShelfAction<Nothing>
    data class Reached(val id: String) : PersonShelfAction<Nothing>
    data object LoadMore : PersonShelfAction<Nothing>
    data object Refresh : PersonShelfAction<Nothing>
}

private val orders = listOf(AuthorListOrder.LOVED, AuthorListOrder.RECENT, AuthorListOrder.NAME)

/** Authors, narrators or influencers: a row of posters each by recency or love, or an A–Z list. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun <Person : ShelvedPerson> PersonShelfPage(
    title: String,
    failureTitle: String,
    noFavoritesTitle: String,
    noFavoritesMessage: String,
    people: List<Person>,
    order: AuthorListOrder,
    isLoading: Boolean,
    errorMessage: String?,
    hasMore: Boolean,
    loadMoreFailed: Boolean,
    /** "Prochaines sorties" over the pills: what the hearted people announced. Empty, the section is left out. */
    releases: List<UpcomingRelease> = emptyList(),
    onOpenRelease: (UpcomingRelease) -> Unit = {},
    emptySymbol: String = "person",
    emptyTitle: String = L("Aucun auteur"),
    emptyMessage: String = L("Les auteurs de vos livres apparaîtront ici."),
    /** The posters of a person's rail: their books, unless the shelf has more to draw — an influencer's stand among the wishlist's. */
    posters: (Person) -> List<PosterRowItem> = { person -> person.books.map(::shelvedPoster) },
    onAction: suspend (PersonShelfAction<Person>) -> Unit,
) {
    val scope = rememberCoroutineScope()
    fun send(action: PersonShelfAction<Person>) {
        scope.launch { onAction(action) }
    }
    var refreshing by remember { mutableStateOf(false) }
    val sections = remember(order, people) { if (order == AuthorListOrder.NAME) letterSections(people) else emptyList() }
    PullToRefreshBox(refreshing, onRefresh = {
        refreshing = true
        scope.launch {
            onAction(PersonShelfAction.Refresh)
            refreshing = false
        }
    }, Modifier.fillMaxSize()) {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = pageEndRoom()),
            verticalArrangement = Arrangement.spacedBy(if (order == AuthorListOrder.NAME) 0.dp else 26.dp),
        ) {
            item(key = "title", contentType = "title") { LargeTitle(title) }
            if (releases.isNotEmpty()) {
                item(key = "releases", contentType = "releases") {
                    Box(Modifier.padding(top = 8.dp)) { FavoriteAuthorReleasesRail(releases, onOpenRelease) }
                }
            }
            item(key = "pills", contentType = "pills") {
                Column(Modifier.padding(vertical = 8.dp)) {
                    FilterPills(orders.map { FilterPill(it.name, it.pillLabel) }, order.name, { id ->
                        AuthorListOrder.entries.firstOrNull { it.name == id }?.let { send(PersonShelfAction.Order(it)) }
                    }, allLabel = null)
                }
            }
            if (order == AuthorListOrder.NAME) {
                sections.forEach { (letter, section) ->
                    stickyHeader(key = "letter-$letter", contentType = "letter") {
                        Text(
                            letter,
                            style = Boukin.type.title3.copy(fontWeight = FontWeight.Bold),
                            color = Boukin.colors.label,
                            modifier = Modifier.fillMaxWidth().background(Boukin.colors.groupedBackground).padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 2.dp),
                        )
                    }
                    items(section, key = { "person-${it.id}" }, contentType = { "personRow" }) { person ->
                        LaunchedEffect(person.id) { onAction(PersonShelfAction.Reached(person.id)) }
                        AlphabeticalRow(person) { send(PersonShelfAction.OpenPerson(person)) }
                    }
                }
            } else {
                items(people, key = { "person-${it.id}" }, contentType = { "shelfRow" }) { person ->
                    LaunchedEffect(person.id) { onAction(PersonShelfAction.Reached(person.id)) }
                    ShelfRow(person, posters(person), showsHeart = order != AuthorListOrder.LOVED, ::send)
                }
            }
            if (hasMore) item(key = "more", contentType = "more") { LoadMoreRow(loadMoreFailed, L("Chargement de la suite")) { onAction(PersonShelfAction.LoadMore) } }
        }
        if (people.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                when {
                    isLoading -> CircularProgressIndicator()
                    errorMessage != null -> FailureState(failureTitle, errorMessage) { onAction(PersonShelfAction.Refresh) }
                    order == AuthorListOrder.LOVED -> EmptyState("heart", noFavoritesTitle, noFavoritesMessage)
                    else -> EmptyState(emptySymbol, emptyTitle, emptyMessage)
                }
            }
        }
    }
}

/** A book of a person's rail, with the line every shelf writes in a cover. */
fun shelvedPoster(book: Book): PosterRowItem = PosterRowItem(book, PosterLabel.of(book, PosterLabel.Context.RECENT))

/** People under their index letter, "#" last. */
fun <Person : ShelvedPerson> letterSections(people: List<Person>): List<Pair<String, List<Person>>> {
    val collator = java.text.Collator.getInstance()
    return people.groupBy { it.indexLetter }.toList().sortedWith { left, right ->
        val leftHash = left.first == "#"
        val rightHash = right.first == "#"
        if (leftHash != rightHash) (if (leftHash) 1 else -1) else collator.compare(left.first, right.first)
    }
}

/** "Robin **Hobb**": the surname in bold when the catalogue knows it. */
fun personName(person: ShelvedPerson): AnnotatedString {
    val surname = person.surname
    if (surname.isNullOrEmpty() || !person.name.endsWith(surname)) return AnnotatedString(person.name)
    return buildAnnotatedString {
        append(person.name.dropLast(surname.length))
        withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(surname) }
    }
}

@Composable
private fun AlphabeticalRow(person: ShelvedPerson, onOpen: () -> Unit) {
    val colors = Boukin.colors
    Row(
        Modifier.fillMaxWidth().plainClickable(onClick = onOpen).padding(start = 20.dp, end = 28.dp, top = 6.dp, bottom = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AuthorAvatar(person.initials, person.portraitURL, size = 48.dp)
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(personName(person), style = Boukin.type.body, color = colors.label, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            if (person.favorite) FavoriteHeart()
        }
        Icon(Symbol("chevron.right"), null, Modifier.size(14.dp), tint = colors.tertiaryLabel)
    }
}

@Composable
private fun <Person : ShelvedPerson> ShelfRow(person: Person, posters: List<PosterRowItem>, showsHeart: Boolean, send: (PersonShelfAction<Person>) -> Unit) {
    val colors = Boukin.colors
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            Modifier.padding(horizontal = 20.dp).plainClickable { send(PersonShelfAction.OpenPerson(person)) },
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            AuthorAvatar(person.initials, person.portraitURL, size = 40.dp)
            Text(
                person.name,
                style = Boukin.type.title3.copy(fontWeight = FontWeight.Bold),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            if (person.favorite && showsHeart) FavoriteHeart()
            Icon(Symbol("chevron.right"), null, Modifier.size(16.dp), tint = colors.secondaryLabel)
            Spacer(Modifier.size(0.dp))
        }
        PosterRow(
            posters,
            onMenu = { book, action -> send(PersonShelfAction.Menu(book, action)) },
        ) { send(PersonShelfAction.OpenBook(it)) }
    }
}

@Preview(showBackground = true)
@Composable
private fun PersonShelfPagePreview() = PreviewSurface {
    PersonShelfPage(
        title = "Auteurs",
        failureTitle = "Auteurs indisponibles",
        noFavoritesTitle = "Aucun auteur préféré",
        noFavoritesMessage = "Un cœur sur un auteur le place ici.",
        people = listOf(DebugFixtures.author),
        order = com.polyforms.boukin.features.authors.AuthorListOrder.RECENT,
        isLoading = false,
        errorMessage = null,
        hasMore = false,
        loadMoreFailed = false,
    ) {}
}
