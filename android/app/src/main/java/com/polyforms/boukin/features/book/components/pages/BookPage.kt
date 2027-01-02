package com.polyforms.boukin.features.book.components.pages

import com.polyforms.boukin.shared.components.molecules.rememberPageScrollState
import com.polyforms.boukin.shared.components.molecules.heroBarEdge
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.discoveryTipTarget
import com.polyforms.boukin.features.book.FriendOpinion
import com.polyforms.boukin.shared.account.AccountAvatar
import com.polyforms.boukin.shared.components.styles.actionForeground
import com.polyforms.boukin.shared.components.styles.refusalShake
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.runtime.key
import com.polyforms.boukin.features.book.CommentThread
import com.polyforms.boukin.features.book.FriendOpinions
import com.polyforms.boukin.features.book.components.organisms.CommentLine
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.boundsInParent
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.unit.IntOffset
import com.polyforms.boukin.shared.components.molecules.HeartBurst
import kotlin.math.roundToInt
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import com.polyforms.boukin.shared.platform.pageEndRoom
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.discover.AwaitedEdition
import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.features.discover.components.organisms.AwaitedEditionReleaseRow
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookGift
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.DateText
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesStripItem
import com.polyforms.boukin.shared.book.BookFact
import com.polyforms.boukin.shared.book.BookHero
import com.polyforms.boukin.shared.book.BookState
import com.polyforms.boukin.shared.book.BookSynopsisBlock
import com.polyforms.boukin.shared.book.FactGrid
import com.polyforms.boukin.shared.book.FactGroup
import com.polyforms.boukin.shared.book.FactTile
import com.polyforms.boukin.shared.book.PersonDestination
import com.polyforms.boukin.shared.book.SeriesVolumesRow
import com.polyforms.boukin.shared.book.formatFactValue
import com.polyforms.boukin.shared.book.reading
import com.polyforms.boukin.shared.book.storeFactLinks
import com.polyforms.boukin.shared.components.atoms.RatingStars
import com.polyforms.boukin.shared.components.molecules.MessageBubble
import com.polyforms.boukin.shared.components.molecules.RowHeader
import com.polyforms.boukin.shared.components.styles.ActionFill
import com.polyforms.boukin.shared.components.styles.IconGesture
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.actionFill
import com.polyforms.boukin.shared.components.styles.iconGesture
import com.polyforms.boukin.shared.components.styles.pressEffect
import com.polyforms.boukin.shared.components.styles.BoukinDivider
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.platform.MenuEntries
import com.polyforms.boukin.shared.platform.MenuEntry
import java.time.Instant
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface

/** The fields a date or number tile edits on its own. */
/** What of a book its page is still waiting for. */
enum class BookCompletion {
    /** Opened on the row that was tapped: the rest of the record is being read. */
    LOADING,

    /** A book added from a shelf photo, which the AI is describing. */
    DESCRIBING,
}

enum class BookField {
    PUBLISHER, FIRST_PUBLISHED_IN, PAGE_COUNT, ISBN13, ADDED_AT, STARTED_AT, FINISHED_AT;

    val title: String
        get() = when (this) {
            PUBLISHER -> L("Éditeur")
            FIRST_PUBLISHED_IN -> L("Première parution")
            PAGE_COUNT -> L("Pages")
            ISBN13 -> L("ISBN")
            ADDED_AT -> L("Ajouté le")
            STARTED_AT -> L("Commencé le")
            FINISHED_AT -> L("Terminé le")
        }

    val isDate: Boolean get() = this == ADDED_AT || this == STARTED_AT || this == FINISHED_AT

    fun isEditable(book: Book): Boolean = when (this) {
        PUBLISHER, FIRST_PUBLISHED_IN, PAGE_COUNT, ISBN13 -> true
        ADDED_AT -> book.addedAt != null
        STARTED_AT -> book.startedAt != null
        FINISHED_AT -> book.finishedAt != null
    }

    val fact: BookFact?
        get() = when (this) {
            PUBLISHER -> BookFact.PUBLISHER
            FIRST_PUBLISHED_IN -> BookFact.FIRST_PUBLISHED_IN
            PAGE_COUNT -> BookFact.PAGE_COUNT
            ISBN13 -> BookFact.ISBN13
            else -> null
        }
}

/** The next step a book's first button takes: start it, or mark it read. */
data class NextStep(val title: String, val symbol: String, val status: ReadingStatus) {
    companion object {
        fun of(status: ReadingStatus): NextStep? = when (status) {
            ReadingStatus.TO_READ -> NextStep(L("Commencer"), "book.fill", ReadingStatus.READING)
            ReadingStatus.READING -> NextStep(L("Marquer lu"), "checkmark", ReadingStatus.READ)
            else -> null
        }
    }
}

/**
 * The play button of an Audible audiobook, as the player words it: "Écouter", "Reprendre",
 * "Pause". The player (Lot 7) maps its own state onto it; the page only draws it.
 */
data class HeroListening(
    val title: String,
    val symbol: String,
    /** Neither playing nor finished: a long press offers « À la suite ». */
    val isQueueable: Boolean = false,
)

/** The reader's own book: its hero, synopsis, saga, facts, awaited editions and comments. */
@Composable
fun BookPage(
    book: Book,
    isSaving: Boolean,
    /** Bumped when the server refused a change the page already showed. */
    refusals: Int = 0,
    onSetStatus: (ReadingStatus) -> Unit,
    onRate: () -> Unit,
    onOpenSeries: () -> Unit,
    onEdit: () -> Unit,
    onEditGenre: () -> Unit,
    onEditRecommendation: () -> Unit,
    onEditGift: () -> Unit,
    onEditNote: () -> Unit,
    onEditField: (BookField) -> Unit,
    modifier: Modifier = Modifier,
    onOpenProgress: () -> Unit = {},
    /** The page of whoever recommended the book, from their name over it. */
    onOpenRecommender: (String) -> Unit = {},
    /** What whoever recommended the book wears beside their words, when they are known here; else their account's picture. */
    recommenderAvatar: AccountAvatar? = null,
    recommenderPortrait: String? = null,
    /** What whoever gave it wears. */
    giverAvatar: AccountAvatar? = null,
    /** The page of a friend who speaks among the comments. */
    onOpenFriend: ((FriendOpinion) -> Unit)? = null,
    seriesVolumes: List<SeriesStripItem> = emptyList(),
    /** The saga's catalogue is being built: covers wait in the row. */
    isCataloguingSaga: Boolean = false,
    onOpenVolume: (Book) -> Unit = {},
    onOpenAuthor: ((PersonDestination) -> Unit)? = null,
    onOpenNarrator: ((PersonDestination) -> Unit)? = null,
    awaited: List<AwaitedEdition> = emptyList(),
    onOpenAwaited: (AwaitedEdition) -> Unit = {},
    onStopAwaiting: (AwaitedEdition) -> Unit = {},
    isComposingNote: Boolean = false,
    /** The page of a volume of the saga the reader lacks. */
    onOpenLacking: (DiscoveredVolume) -> Unit = {},
    /**
     * The play button of an Audible audiobook, in a build with the player: it leads the hero, and
     * the rating and the remarks stand beside it. Null draws the hero as for any book.
     */
    listening: HeroListening? = null,
    onListen: () -> Unit = {},
    /** Plays the audiobook next, first in the player's "À suivre": on a long press of the play button, for a book not playing nor finished. */
    onQueueNext: (() -> Unit)? = null,
    /** The audiobook is kept on the phone: a tag in the hero says so. */
    isDownloaded: Boolean = false,
    /** "Partager avec un ami": a round paper plane at the end of the hero, on a book read and shared, for a reader with a friend. Null draws none. */
    onRecommendToFriend: (() -> Unit)? = null,
    /** The book went to a friend from here: the plane fills, white. */
    hasRecommended: Boolean = false,
    /** What the reader's friends said of the story, set among the reader's own note at the foot of the page. Nobody until it arrives. */
    friendOpinions: FriendOpinions = FriendOpinions(),
    contentPadding: PaddingValues = PaddingValues(),
    /** What of the book is still on its way, drawn as placeholders where it will stand. Null once the page holds everything. */
    completion: BookCompletion? = null,
) {
    val loading = completion == BookCompletion.LOADING
    val scroll = rememberPageScrollState()
    val haptics = LocalHapticFeedback.current
    var revealNote by remember { mutableStateOf(0) }
    // How many times the book was just given five stars: each one a burst of hearts.
    var lovedBursts by remember { mutableIntStateOf(0) }
    var lastRating by remember { mutableStateOf(book.rating) }
    LaunchedEffect(book.rating) {
        if (book.rating == 5.0 && lastRating != 5.0) lovedBursts++
        lastRating = book.rating
    }
    // Where the rating button's centre stands in the row, for the hearts to fly from.
    var ratingCentre by remember { mutableStateOf(Offset.Zero) }
    LaunchedEffect(book.status) { haptics.performHapticFeedback(HapticFeedbackType.Confirm) }
    LaunchedEffect(revealNote, book.note, book.recommendation, isComposingNote) {
        if (revealNote > 0 || isComposingNote) scroll.animateScrollTo(scroll.maxValue)
    }
    // A gift just recorded is shown where it stands. Null until the whole record is there: what comes
    // with it was not said just now.
    var knownGift by remember(book.id) { mutableStateOf<java.util.Optional<BookGift>?>(null) }
    LaunchedEffect(book.id, book.gift, completion == null) {
        if (completion != null) return@LaunchedEffect
        val before = knownGift
        knownGift = java.util.Optional.ofNullable(book.gift)
        if (before != null && book.gift != null && before.orElse(null) != book.gift) {
            // The comment first takes its room.
            withFrameNanos {}
            scroll.animateScrollTo(scroll.maxValue)
        }
    }
    Column(
        modifier
            .fillMaxSize()
            .background(Boukin.colors.groupedBackground)
            .heroBarEdge()
            .verticalScroll(scroll, enabled = !isSaving)
            .padding(contentPadding),
    ) {
        BookHero(
            book,
            state = if (book.status == ReadingStatus.DROPPED) null else BookState.reading(book),
            isAwaited = awaited.isNotEmpty(),
            onOpenAuthor = onOpenAuthor,
            onOpenNarrator = onOpenNarrator,
            onOpenProgress = onOpenProgress,
            isDownloaded = isDownloaded,
        ) {
            // The next step white, the rating on glass and the reader's remarks as a round glass
            // icon, at the 50 dp of every other book page's buttons. Sideways past the width,
            // from edge to edge, rather than a label cut or an icon dropped.
            val buttons = rememberScrollState()
            Box {
            Row(Modifier.horizontalScroll(buttons).refusalShake(refusals), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                val statusEntries = (ReadingStatus.progression + ReadingStatus.DROPPED).map { status ->
                    MenuEntry.Item(status.label, status.symbol, checked = status == book.status) { onSetStatus(status) }
                }
                val step = NextStep.of(book.status)
                when {
                    // The play button stands for the status: the edit form changes a status set
                    // by mistake.
                    listening != null -> Box(Modifier.discoveryTipTarget(listOf(DiscoveryTip.LISTEN))) {
                        HeroButton(
                            listening.title,
                            listening.symbol,
                            prominent = true,
                            menu = if (onQueueNext != null && listening.isQueueable) {
                                listOf(MenuEntry.Item(L("À la suite"), "text.line.first.and.arrowtriangle.forward") { onQueueNext() })
                            } else {
                                emptyList()
                            },
                            height = HERO_BUTTON_HEIGHT,
                            onClick = onListen,
                        )
                    }
                    book.tracksPages -> HeroButton(L("Progression"), "bookmark.fill", prominent = true, menu = statusEntries, height = HERO_BUTTON_HEIGHT, onClick = onOpenProgress)
                    step != null -> HeroButton(step.title, step.symbol, prominent = true, menu = statusEntries, height = HERO_BUTTON_HEIGHT) { onSetStatus(step.status) }
                    else -> HeroButton(book.status.label, book.status.symbol, prominent = true, menu = statusEntries, menuOnTap = true, height = HERO_BUTTON_HEIGHT) {}
                }
                val rating = book.rating
                Box(Modifier.onGloballyPositioned { ratingCentre = it.boundsInParent().center }) {
                    if (rating != null) {
                        HeroButton(null, null, height = HERO_BUTTON_HEIGHT, content = {
                            Box(Modifier.iconGesture(IconGesture.HOP, rating)) { RatingStars(rating, size = 15.dp, monochrome = true, tint = actionForeground(ActionFill.GLASS)) }
                        }, onClick = onRate)
                    } else {
                        HeroButton(L("Noter"), "star", height = HERO_BUTTON_HEIGHT, onClick = onRate)
                    }
                }
                // The row that opened the page does not say whether a note exists: writing one now
                // could replace it.
                HeroButton(null, "text.bubble", height = HERO_BUTTON_HEIGHT, isRound = true, contentDescription = L("Remarques")) {
                    if (!loading) {
                        if (book.note == null) onEditNote() else revealNote++
                    }
                }
                // The paper plane that recommends the book to a friend: on glass, filled white once
                // sent from here, still there to send it to another. It slides in as the book becomes read.
                AnimatedVisibility(onRecommendToFriend != null, enter = slideInHorizontally { it } + fadeIn(), exit = slideOutHorizontally { it } + fadeOut()) {
                    HeroButton(
                        null,
                        if (hasRecommended) "paperplane.fill" else "paperplane",
                        prominent = hasRecommended,
                        height = HERO_BUTTON_HEIGHT,
                        isRound = true,
                        contentDescription = L("Partager avec un ami"),
                    ) { onRecommendToFriend?.invoke() }
                }
            }
            // Five stars: hearts fly from the button, well past the row — outside its scroll, which clips.
            if (lovedBursts > 0) {
                key(lovedBursts) {
                    Box(
                        Modifier
                            .matchParentSize()
                            .wrapContentSize(Alignment.TopStart, unbounded = true)
                            .offset { IntOffset((ratingCentre.x - buttons.value - 210.dp.toPx()).roundToInt(), (ratingCentre.y - 210.dp.toPx()).roundToInt()) }
                            .size(420.dp),
                    ) { HeartBurst() }
                }
            }
            }
        }
        Column(
            Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 4.dp, bottom = pageEndRoom()),
            verticalArrangement = Arrangement.spacedBy(28.dp),
        ) {
            book.synopsis?.let { BookSynopsisBlock(it) }
            book.series?.let { membership ->
                SeriesVolumesRow(
                    membership.name,
                    if (seriesVolumes.isEmpty()) listOf(SeriesStripItem.Owned(book)) else seriesVolumes,
                    book.id,
                    onOpenSeries,
                    onOpenVolume,
                    onOpenLacking,
                    isCataloguing = isCataloguingSaga,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                // The form over a row's worth of the book would save its blanks.
                RowHeader(L("Informations"), detail = L("modifier"), action = if (loading) ({}) else onEdit)
                FactGrid(listOf(FactGroup(dayTiles(book, onEditField, loading), 3), FactGroup(factTiles(book, onEdit, onEditGenre, onEditField, completion))), book.storeFactLinks)
            }
            val found = awaited.filter { it.state != AwaitedState.UNANNOUNCED }
            if (found.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    RowHeader(L("Éditions guettées"))
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Boukin.colors.secondaryGroupedBackground)) {
                        found.forEachIndexed { index, edition ->
                            var menu by remember { mutableStateOf(false) }
                            Box {
                                @OptIn(ExperimentalFoundationApi::class)
                                Box(
                                    Modifier
                                        .combinedClickable(onClick = { onOpenAwaited(edition) }, onLongClick = { menu = true })
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                ) { AwaitedEditionReleaseRow(edition) }
                                MenuEntries(
                                    // The binoculars of « Guetter », barred: a bell said series following, not an edition watched.
                                    listOf(MenuEntry.Item(L("Ne plus guetter"), "binoculars-slash", destructive = true) { onStopAwaiting(edition) }),
                                    menu,
                                ) { menu = false }
                            }
                            if (index < found.lastIndex) BoukinDivider(Modifier.padding(start = 14.dp))
                        }
                    }
                }
            }
            // What was said of the book, as a conversation in Messages: the recommender's words first, then the
            // giver's, then the friends who keep the same story — each one's note, then their verdict in words — and the reader's
            // own note in its place, the oldest first, the month written over each month's first line.
            val lines = CommentThread.lines(friendOpinions.opinions, book.note, friendOpinions.noteDate)
            if (book.recommendation != null || book.gift != null || lines.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    RowHeader(L("Commentaires"))
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        book.recommendation?.let { recommendation ->
                            MessageBubble(
                                recommendation.comment ?: L("Je te le conseille."),
                                sender = recommendation.recommenderName ?: L("Conseillé"),
                                avatar = recommenderAvatar,
                                portraitURL = recommenderPortrait,
                                action = onEditRecommendation,
                                onOpenSender = recommendation.recommenderName?.let { name -> { onOpenRecommender(name) } },
                            )
                        }
                        book.gift?.let { gift ->
                            MessageBubble(
                                gift.message ?: L("Je te l'offre."),
                                sender = gift.giverName,
                                caption = gift.giverName?.let { L("Offert par %@", it) } ?: L("Offert"),
                                captionSymbol = "gift",
                                avatar = giverAvatar,
                                action = onEditGift,
                            )
                        }
                        lines.forEach { line ->
                            key(line.id) {
                                if (line is CommentThread.Line.Mine) {
                                    Box(Modifier.graphicsLayer { alpha = if (isComposingNote) 0.4f else 1f }) { CommentLine(line, onEditNote) }
                                } else {
                                    CommentLine(line, onOpenFriend = onOpenFriend)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** The reading's days; the row that opened the page carries none of the three. */
private fun dayTiles(book: Book, onEditField: (BookField) -> Unit, loading: Boolean): List<FactTile> {
    fun day(date: Instant?) = date?.let { DateText.dayMonthShort(DateText.local(it)) }
    fun edit(field: BookField): (() -> Unit)? = if (field.isEditable(book)) ({ onEditField(field) }) else null
    return listOf(
        FactTile("addedAt", L("Ajouté"), day(book.addedAt), placeholder = "—", action = edit(BookField.ADDED_AT), isPending = loading),
        FactTile("startedAt", L("Commencé"), day(book.startedAt), placeholder = "—", action = edit(BookField.STARTED_AT), isPending = loading),
        FactTile("finishedAt", L("Terminé"), day(book.finishedAt), placeholder = "—", action = edit(BookField.FINISHED_AT), isPending = loading),
    )
}

private fun factTiles(book: Book, onEdit: () -> Unit, onEditGenre: () -> Unit, onEditField: (BookField) -> Unit, completion: BookCompletion?): List<FactTile> = buildList {
    // A fact the page does not hold yet and is about to.
    fun pending(value: Any?) = value == null && completion != null
    add(
        FactTile(
            "genre", L("Genre"), book.genre?.label, chips = book.subgenres, isWide = true,
            // A shelf book the AI has not described yet: its page comes.
            placeholder = if (book.awaitingDescription) L("Fiche IA à venir") else L("Non renseigné"),
            showsChevron = true, action = onEditGenre, isPending = pending(book.genre),
        ),
    )
    add(FactTile("format", L("Format"), book.formatFactValue, action = if (completion == BookCompletion.LOADING) null else onEdit))
    add(FactTile("publisher", L("Éditeur"), book.publisher, action = onEdit, isPending = pending(book.publisher)))
    add(FactTile("firstPublishedIn", L("Parution"), book.firstPublishedIn?.toString(), action = { onEditField(BookField.FIRST_PUBLISHED_IN) }, isPending = pending(book.firstPublishedIn)))
    val duration = book.durationLabel
    if (duration != null || book.format == BookFormat.AUDIOBOOK) {
        add(FactTile("duration", L("Durée"), duration))
    } else {
        add(FactTile("pageCount", L("Pages"), book.pageCount?.toString(), action = { onEditField(BookField.PAGE_COUNT) }, isPending = pending(book.pageCount)))
    }
    val year = book.editionYear
    if (BookFact.EDITION_YEAR.applies(book) && year != null) add(FactTile("editionYear", L("Année d'édition"), year.toString(), action = onEdit))
    if (book.format != BookFormat.AUDIOBOOK) add(FactTile("isbn13", L("ISBN"), book.isbn13, monospaced = true, fitsOneLine = true, action = { onEditField(BookField.ISBN13) }, isPending = pending(book.isbn13)))
    // Read only: how the book arrived is not the reader's to correct.
    book.origin?.let { add(FactTile("origin", L("Origine"), it.label)) }
}

/** The 50 dp of every book page's hero buttons (a suggestion, a friend's book). */
internal val HERO_BUTTON_HEIGHT = 50.dp

/**
 * A hero button: an action button, white for the first one, glass beside it, round when its icon
 * says it all. It presses as every action button does. A menu opens on a long press, as a SwiftUI
 * `Menu` with a primary action does, or on the tap when it has no action.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun HeroButton(
    title: String?,
    symbol: String?,
    prominent: Boolean = false,
    menu: List<MenuEntry> = emptyList(),
    menuOnTap: Boolean = false,
    height: Dp = 40.dp,
    isRound: Boolean = false,
    contentDescription: String? = null,
    /** A small chevron after the words, where the button opens a menu. */
    showsMenu: Boolean = false,
    content: (@Composable () -> Unit)? = null,
    onClick: () -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val foreground = actionForeground(if (prominent) ActionFill.WHITE else ActionFill.GLASS)
    val large = height >= 46.dp
    Box {
        Row(
            Modifier
                .pressEffect(pressed)
                .height(height)
                .then(if (isRound) Modifier.width(height) else Modifier)
                .actionFill(if (prominent) ActionFill.WHITE else ActionFill.GLASS, CircleShape)
                .combinedClickable(
                    interactionSource = interaction,
                    indication = null,
                    onClickLabel = contentDescription,
                    onClick = { if (menuOnTap) expanded = true else onClick() },
                    onLongClick = if (menu.isNotEmpty()) ({ expanded = true }) else null,
                )
                .then(if (isRound) Modifier else Modifier.padding(horizontal = if (large) 20.dp else 16.dp)),
            horizontalArrangement = Arrangement.spacedBy(if (large) 8.dp else 6.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (content != null) {
                content()
            } else {
                if (symbol != null) Icon(Symbol(symbol), contentDescription, Modifier.size(if (isRound) 22.dp else if (large) 20.dp else 18.dp), tint = foreground)
                if (title != null) {
                    Text(
                        title,
                        style = if (large) Boukin.type.headline else Boukin.type.subheadline.copy(fontWeight = FontWeight.SemiBold),
                        color = foreground,
                        maxLines = 1,
                    )
                }
                if (showsMenu) Icon(Symbol("chevron.down"), null, Modifier.size(12.dp), tint = foreground)
            }
        }
        if (menu.isNotEmpty()) MenuEntries(menu, expanded) { expanded = false }
    }
}

@Preview(showBackground = true)
@Composable
private fun BookPagePreview() = PreviewSurface {
    BookPage(
        com.polyforms.boukin.features.book.BookFixtures.previewPaper,
        isSaving = false,
        onSetStatus = {},
        onRate = {},
        onOpenSeries = {},
        onEdit = {},
        onEditGenre = {},
        onEditRecommendation = {},
        onEditGift = {},
        onEditNote = {},
        onEditField = {},
    )
}
