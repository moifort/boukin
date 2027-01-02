package com.polyforms.boukin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.book.components.pages.BookPage
import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.features.discover.Release
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.discover.SagaReleases
import com.polyforms.boukin.features.discover.Suggestion
import com.polyforms.boukin.features.discover.SuggestionReference
import com.polyforms.boukin.features.discover.book
import com.polyforms.boukin.features.discover.components.organisms.DiscoveryChoices
import com.polyforms.boukin.features.discover.components.pages.SuggestionPage
import com.polyforms.boukin.features.friends.Friend
import com.polyforms.boukin.features.friends.components.pages.RecommendToFriendContent
import com.polyforms.boukin.features.home.Dashboard
import com.polyforms.boukin.features.home.ReadingYear
import com.polyforms.boukin.features.home.components.pages.StatisticsPage
import com.polyforms.boukin.features.listening.ListeningQueueEntry
import com.polyforms.boukin.features.listening.ListeningTitle
import com.polyforms.boukin.features.listening.components.pages.PlayerPage
import com.polyforms.boukin.features.listening.components.pages.PlayerPageItem
import com.polyforms.boukin.features.news.FeedEvent
import com.polyforms.boukin.features.news.FeedEventKind
import com.polyforms.boukin.features.news.NewsAgenda
import com.polyforms.boukin.features.news.NewsFeedLayout
import com.polyforms.boukin.features.news.ReleaseCalendar
import com.polyforms.boukin.features.news.ReleaseSource
import com.polyforms.boukin.features.news.UpcomingRelease
import com.polyforms.boukin.features.news.components.pages.NewsPage
import com.polyforms.boukin.features.scan.ScanReviewEdits
import com.polyforms.boukin.features.scan.components.pages.ScanReviewPage
import com.polyforms.boukin.features.series.components.pages.SeriesPage
import com.polyforms.boukin.shared.*
import com.polyforms.boukin.shared.account.AvatarHero
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.BoukinTheme
import com.polyforms.boukin.shared.platform.ScreenBar
import com.polyforms.boukin.shared.platform.BoukinSheet
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale

/** The Google Play screenshots' screens, on the App Store showcase's texts and covers, in French or English. Never shipped. */
private object Play {
    val isEnglish get() = Locale.getDefault().language == "en"
    fun s(french: String, english: String) = if (isEnglish) english else french
    val language get() = if (isEnglish) BookLanguage.EN else BookLanguage.FR
    private const val ROOT = "/data/data/com.polyforms.shiori.app/files/covers"
    fun cover(slug: String): String {
        val english = "$ROOT/en/$slug.jpg"
        return "file://" + if (isEnglish && File(english).exists()) english else "$ROOT/$slug.jpg"
    }
    fun ago(days: Double): Instant = Instant.now().minus((days * 24 * 60).toLong(), ChronoUnit.MINUTES)
    fun day(offset: Long) = LocalDate.now().plusDays(offset).toString()

    // The saga
    val dccTitles get() = if (isEnglish) {
        listOf("Dungeon Crawler Carl", "Carl’s Doomsday Scenario", "The Dungeon Anarchist’s Cookbook", "The Gate of the Feral Gods", "The Butcher’s Masquerade", "The Eye of the Bedlam Bride")
    } else {
        listOf("Dungeon Crawler Carl", "L'Ogive du jugement dernier", "Le Livre de recettes de l'Anarchiste", "Le Portail des dieux infernaux", "La Mascarade du boucher", "L'Œil de la Veuve du Chaos")
    }
    fun membership(n: Int) = SeriesMembership("dungeon-crawler-carl", "Dungeon Crawler Carl", n, VolumeKind.MAIN)
    val dcc get() = (1..5).map { n ->
        Book(
            id = "dcc-$n", title = dccTitles[n - 1], authors = listOf("Matt Dinniman"), format = BookFormat.BOOK, genre = BookGenre.SCIENCE_FICTION,
            pageCount = 480, language = language, series = membership(n), coverURL = cover("dcc-0$n"), status = ReadingStatus.READ,
            startedAt = ago(300.0 - n * 50), finishedAt = ago(295.0 - n * 50), addedAt = ago(310.0 - n * 50), shelvedAt = ago(295.0 - n * 50),
        )
    }
    val sixth get() = DiscoveredVolume(
        6, dccTitles[5], day(12), null, cover("dcc-06"),
        release = Release(
            key = "dcc-6", title = dccTitles[5], authors = listOf("Matt Dinniman"), format = BookFormat.BOOK, releaseFormat = ReleaseFormat.BOOK, language = language,
            state = AwaitedState.ANNOUNCED, date = day(12), coverURL = cover("dcc-06"), storeURL = s("https://www.amazon.fr/dp/2811239999", "https://www.amazon.com/dp/0593956060"),
            announcer = s("Lorestone", "Ace"), series = membership(6),
        ),
    )
    val catalogue get() = BookSeries(
        id = "dungeon-crawler-carl", language = language, name = "Dungeon Crawler Carl", author = "Matt Dinniman",
        description = s(
            "Quand la Terre est rasée pour devenir le décor d'un jeu télévisé intergalactique, Carl et la chatte de son ex, Princesse Beignet, n'ont qu'une issue : descendre les dix-huit étages du donjon, sous l'œil de milliards de spectateurs.",
            "When Earth is razed to become the set of an intergalactic game show, Carl and his ex-girlfriend's cat, Princess Donut, have one way out: down the eighteen floors of the dungeon, under the eyes of billions of viewers.",
        ),
        spine = (1..6).map { n ->
            val date = if (n == 6) day(12) else "${2020 + (n - 1) / 3}-05-0$n"
            Volume(n, dccTitles[n - 1], date.take(4).toInt(), VolumeKind.MAIN, releases = listOf(VolumeRelease(language, date, dccTitles[n - 1], cover("dcc-0$n"))))
        },
    )

    // The scan
    val draft get() = BookDraft(
        title = dccTitles[5], authors = listOf("Matt Dinniman"), publisher = s("Bragelonne", "Ace"), firstPublishedIn = 2023,
        synopsis = s(
            "Sixième étage du donjon : Carl et Princesse Beignet affrontent un immense jeu de chasse où chaque proie peut devenir chasseur, pendant que les spectateurs de la galaxie parient sur leur survie.",
            "The sixth floor of the dungeon: Carl and Princess Donut face a vast hunting game where any prey can turn hunter, while the galaxy's viewers bet on their survival.",
        ),
        genre = BookGenre.SCIENCE_FICTION, subgenres = listOf("LitRPG"), pageCount = 712, language = language, coverURL = cover("dcc-06"), series = membership(6),
    )
    val strip get(): List<SeriesStripItem> = dcc.map { SeriesStripItem.Owned(it) } + SeriesStripItem.Missing("main-6", 6, dccTitles[5], forthcoming = false, coverURL = cover("dcc-06"))

    // The releases
    private fun novel(slug: String, title: String, author: String, days: Long, hearted: Boolean = false, announcer: String? = null) = UpcomingRelease(
        "author~$slug", ReleaseSource.AUTHOR, BookFormat.BOOK, title, listOf(author), day(days), cover(slug), null, null,
        UpcomingRelease.AuthorRef(slug, author, hearted, null), null, false, language = language, favoriteAuthor = hearted, announcer = announcer,
    )
    private fun volume(slug: String, n: Int, series: String, author: String, format: BookFormat, days: Long, announcer: String? = null, title: String? = null) = UpcomingRelease(
        "saga~$slug~$n", ReleaseSource.SAGA, format, title ?: s("$series, tome $n", "$series, Vol. $n"), listOf(author), day(days), cover("$slug-${"%02d".format(n)}"),
        series, n, null, 5.0, true, language = language, announcer = announcer,
    )
    val released get() = listOf(
        novel(s("jacaranda", "james"), s("Jacaranda", "James"), s("Gaël Faye", "Percival Everett"), -2),
        novel("anomalie", s("L'Anomalie", "The Anomaly"), "Hervé Le Tellier", -6),
        volume("frieren", 14, "Frieren", "Kanehito Yamada", BookFormat.MANGA, -22),
        volume("blue-lock", 34, "Blue Lock", "Muneyuki Kaneshiro", BookFormat.MANGA, -25),
    )
    val upcoming get() = listOf(
        novel("silo", "Silo", "Hugh Howey", 8, announcer = s("Actes Sud", "Mariner Books")),
        volume("dcc", 6, "Dungeon Crawler Carl", "Matt Dinniman", BookFormat.BOOK, 12, s("Lorestone", "Ace"), dccTitles[5]),
        novel("murderbot", s("Journal d'un AssaSynth", "The Murderbot Diaries"), "Martha Wells", 34, true, s("L'Atalante", "Tordotcom")),
        volume("one-piece", 114, "One Piece", "Eiichirō Oda", BookFormat.MANGA, 45, s("Glénat", "Viz Media")),
        volume("blue-lock", 35, "Blue Lock", "Muneyuki Kaneshiro", BookFormat.MANGA, 50, s("Pika", "Kodansha")),
    )
    val lea get() = s("Léa", "Emma")
    val hugo get() = s("Hugo", "Jack")
    val camille get() = s("Camille", "Chloe")
    private fun event(id: String, name: String, hero: AvatarHero, kind: FeedEventKind, slug: String, title: String, author: String, days: Double, rating: Double? = null) =
        FeedEvent("$id~$kind~$slug", kind, ago(days), id, name, hero, null, "$id-$slug", title, listOf(author), BookFormat.BOOK, language, cover(slug), rating, 0, false)
    val events get() = listOf(
        event("lea", lea, AvatarHero.KATNISS, FeedEventKind.FINISHED, "horde-du-contrevent", s("La Horde du Contrevent", "The Wind Chasers"), "Alain Damasio", 1.3, 5.0),
        event("hugo", hugo, AvatarHero.KVOTHE, FeedEventKind.STARTED, "neuromancien", s("Neuromancien", "Neuromancer"), "William Gibson", 1.6),
        event("camille", camille, AvatarHero.ALICE, FeedEventKind.STARTED, "rama", s("Rendez-vous avec Rama", "Rendezvous with Rama"), "Arthur C. Clarke", 2.2),
    )
    val liked get() = listOf(
        event("lea", lea, AvatarHero.KATNISS, FeedEventKind.LOVED, "sorceleur-01", s("Le Dernier Vœu", "The Last Wish"), "Andrzej Sapkowski", 22.0, 5.0),
        event("camille", camille, AvatarHero.ALICE, FeedEventKind.FINISHED, "station-eleven", "Station Eleven", "Emily St. John Mandel", 24.0, 4.5),
        event("hugo", hugo, AvatarHero.KVOTHE, FeedEventKind.LOVED, "dune", "Dune", "Frank Herbert", 26.0, 5.0),
        event("lea", lea, AvatarHero.KATNISS, FeedEventKind.FINISHED, "leviathan", s("L'Éveil du Léviathan", "Leviathan Wakes"), "James S. A. Corey", 28.0, 4.0),
    )
    // No prize: the store page must not credit a real book with one it did not win.
    val agenda get() = NewsAgenda.of(
        released = NewsFeedLayout.released(released, emptyList(), null), events = events, upcoming = ReleaseCalendar(upcoming).dated, announced = upcoming,
        suggestions = listOf(suggestion), awards = emptyList(), liked = liked,
    )

    // The year
    private val slugs = listOf(
        "dcc-05", "projet-derniere-chance", "dcc-04", "red-rising", "trois-corps", "dcc-03", "golden-son", "silo", "seul-sur-mars", "foret-sombre", "dcc-02", "morning-star",
        "nom-du-vent", "blacksad-01", "fondation", "ubik", "dcc-01", "messie-de-dune", "blacksad-02", "dune", "hyperion", "neuromancien", "fourth-wing", "sapiens",
        "mort-immortelle", "horde-du-contrevent", "blacksad-03", "station-eleven", "peur-du-sage", "leviathan", "monte-cristo", "1984", "servante-ecarlate", "solaris",
        "blacksad-04", "main-gauche-nuit", "ender", "petit-prince", "fahrenheit-451", "demain-et-demain", "blacksad-05", "etranger", "veiller-sur-elle", "rama", "androides",
        "vingt-mille-lieues", "meilleur-des-mondes", "sorceleur-01", "furtifs", "blacksad-06", "guide-galactique", "murderbot", "germinal", "frieren-13", "one-piece-08", "peste", "blacksad-07",
    )
    private fun books(count: Int, year: Int) = (0 until count).map { index ->
        val slug = slugs[(index + (2026 - year) * 11) % slugs.size]
        Book(id = "$year-$index", title = slug, authors = emptyList(), coverURL = cover(slug), status = ReadingStatus.READ, language = language, favorite = index % 5 == 0, rating = if (index % 4 == 3) null else index % 3 + 2.5)
    }
    private val counts = listOf(2026 to 57, 2025 to 20, 2024 to 12, 2023 to 8, 2022 to 5)
    val years get() = counts.map { (year, count) -> ReadingYear(year, count, books(count, year)) }
    val dashboard get() = DebugFixtures.dashboard.copy(
        booksPerYear = (2015..2026).map { year -> Dashboard.YearCount(year, counts.toMap()[year] ?: 0) }, toReadCount = 18, readCount = 102, favoriteCount = 15,
    )

    // The discovery
    val suggestion get() = Suggestion(
        id = "toile-du-temps", format = ReleaseFormat.BOOK, title = s("Dans la toile du temps", "Children of Time"), originalTitle = "Children of Time", originalLanguage = BookLanguage.EN,
        authors = listOf("Adrian Tchaikovsky"),
        reason = s(
            "Un premier contact vertigineux, raconté du côté des araignées : l'émerveillement scientifique de Projet Dernière Chance et le vertige du Problème à trois corps, à l'échelle de millénaires.",
            "A dizzying first contact, told from the spiders' side: the scientific wonder of Project Hail Mary and the vertigo of The Three-Body Problem, across millennia.",
        ),
        short = s("comme Projet Dernière Chance", "like Project Hail Mary"),
        references = listOf(
            SuggestionReference("projet-derniere-chance", null, s("Projet Dernière Chance", "Project Hail Mary"), true, 5.0, false, cover("projet-derniere-chance")),
            SuggestionReference("trois-corps", null, s("Le Problème à trois corps", "The Three-Body Problem"), false, 4.5, false, cover("trois-corps")),
        ),
        state = AwaitedState.AVAILABLE, watched = false, date = null, coverURL = cover("toile-du-temps"), storeURL = null, awaitableFormats = emptyList(), awaitedEditionId = null,
    )
    val described get() = suggestion.release.copy(
        publisher = s("Denoël", "Orbit"), firstPublishedIn = 2015, genre = BookGenre.SCIENCE_FICTION, subgenres = listOf(s("Premier contact", "First contact")),
        pageCount = if (isEnglish) 600 else 576, language = language,
        synopsis = s(
            "Les derniers humains fuient une Terre morte et visent une planète terraformée, sans savoir qu'une autre civilisation y a grandi.",
            "The last humans flee a dead Earth for a terraformed planet, unaware that another civilisation has grown there.",
        ),
    ).book("toile-du-temps")

    // The friends
    val featured get() = Book(
        id = "projet-derniere-chance", title = s("Projet Dernière Chance", "Project Hail Mary"), authors = listOf("Andy Weir"), format = BookFormat.BOOK, genre = BookGenre.SCIENCE_FICTION,
        pageCount = 496, language = language, coverURL = cover("projet-derniere-chance"), status = ReadingStatus.READ, rating = 5.0, favorite = true,
        startedAt = ago(20.0), finishedAt = ago(11.0), addedAt = ago(26.0), shelvedAt = ago(11.0),
    )
    val friends get() = listOf(
        Friend("lea", lea, ago(300.0), avatarHero = "KATNISS"), Friend("hugo", hugo, ago(200.0), avatarHero = "KVOTHE"), Friend("camille", camille, ago(90.0), avatarHero = "ALICE"),
    )

    // The player
    private fun queued(slug: String, title: String, subtitle: String, heard: Int? = null) = ListeningQueueEntry(ListeningTitle(slug, title, subtitle, cover(slug)), heard, isUnderWay = heard != null)
    val player get() = PlayerPageItem.preview.copy(
        title = s("Hypérion", "The Three-Body Problem"),
        subtitle = s("Les Cantos d'Hypérion · Tome 1", "Remembrance of Earth’s Past · Book 1"),
        coverURL = cover(s("hyperion-audio-01", "three-body-audio")),
        queue = listOf(
            queued("hyperion-audio-02", s("La Chute d'Hypérion", "The Fall of Hyperion"), s("Les Cantos d'Hypérion · Tome 2", "Hyperion Cantos · Book 2")),
            queued("projet-derniere-chance", s("Projet Dernière Chance", "Project Hail Mary"), "Andy Weir"),
        ),
    )
}

@Composable
fun PlayPanel(name: String) {
    when (name) {
        "series" -> SeriesPage(
            series = Play.catalogue, owned = remember { Play.dcc }, opinion = SeriesOpinion("dungeon-crawler-carl", rating = 5.0, favorite = true), isLoading = false, errorMessage = null,
            language = Play.language, friend = null, isFollowed = true, addingTitle = null, releases = SagaReleases(true, Play.sixth), takenFormat = BookFormat.BOOK,
            announcedVolume = { if (it.number == 6) Play.sixth else null },
        ) {}
        "import" -> BoukinTheme(dark = true) {
            Box(Modifier.fillMaxSize()) {
                com.polyforms.boukin.shared.shell.CoverWall()
                com.polyforms.boukin.shared.shell.CoverVeil(covering = true)
                Column(Modifier.fillMaxSize().padding(horizontal = 20.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Text(L("Préparation de votre bibliothèque"), style = Boukin.type.headline, color = Color.White, modifier = Modifier.padding(bottom = 18.dp))
                    com.polyforms.boukin.features.home.components.organisms.PreparationChecklist(
                        listOf(
                            com.polyforms.boukin.features.home.components.organisms.PreparationLine("profile", L("Votre profil"), com.polyforms.boukin.features.home.components.organisms.PreparationState.DONE),
                            com.polyforms.boukin.features.home.components.organisms.PreparationLine("audible", L("Votre bibliothèque Audible"), com.polyforms.boukin.features.home.components.organisms.PreparationState.DONE),
                            com.polyforms.boukin.features.home.components.organisms.PreparationLine("kindle", L("Votre bibliothèque Kindle"), com.polyforms.boukin.features.home.components.organisms.PreparationState.DONE),
                            com.polyforms.boukin.features.home.components.organisms.PreparationLine(
                                "goodreads", L("Votre bibliothèque Goodreads"), com.polyforms.boukin.features.home.components.organisms.PreparationState.WORKING,
                                L("%lld couvertures sur %lld", 640, 1424),
                            ),
                        ),
                    )
                }
            }
        }
        "scan" -> Box(Modifier.fillMaxSize().background(Boukin.colors.groupedBackground)) {
            ScanReviewPage(
                remember { ScanReviewEdits(Play.draft) }, null, isSaving = false, awaitable = emptyList(), loadSubgenres = { emptyList() }, loadVocabulary = { null },
                sagaVolumes = remember { Play.strip },
            ) {}
        }
        "news" -> NewsPage(remember { Play.agenda }, isLoading = false, errorMessage = null) {}
        "statistics" -> Box(Modifier.fillMaxSize()) {
            StatisticsPage(remember { Play.dashboard }, remember { Play.years }) {}
            ScreenBar()
        }
        "suggestion" -> SuggestionPage(remember { Play.suggestion }, remember { Play.described }, storeURL = null, isDescribing = false, choices = remember { DiscoveryChoices() }, onChoice = { _, _ -> true }) {}
        "friends" -> Box(Modifier.fillMaxSize()) {
            BookPage(
                Play.featured, isSaving = false, onSetStatus = {}, onRate = {}, onOpenSeries = {}, onEdit = {}, onEditGenre = {}, onEditRecommendation = {}, onEditGift = {}, onEditNote = {}, onEditField = {},
            )
            BoukinSheet({}) { dismiss ->
                RecommendToFriendContent(Play.featured, Play.friends, setOf("camille"), { true }, dismiss, shownPicked = listOf("lea"))
            }
        }
        "player" -> PlayerPage(Play.player, queueProgress = 0f) {}
    }
}
