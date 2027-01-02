package com.polyforms.boukin

import com.polyforms.boukin.features.discover.AwaitedState
import com.polyforms.boukin.features.discover.MonthlyDiscoveries
import com.polyforms.boukin.features.discover.ReleaseFormat
import com.polyforms.boukin.features.discover.Suggestion
import com.polyforms.boukin.features.home.Dashboard
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.BookFormat
import com.polyforms.boukin.shared.BookGenre
import com.polyforms.boukin.shared.BookLanguage
import com.polyforms.boukin.shared.ReadingStatus
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.VolumeKind
import java.time.Instant
import java.time.temporal.ChronoUnit

/**
 * Fixtures for the debug previews, their covers read from the app's own files folder, where
 * `adb push` to /data/local/tmp then `run-as … cp` into files/covers puts them.
 */
object DebugFixtures {
    private fun cover(slug: String) = "file:///data/data/com.polyforms.shiori.app/files/covers/$slug.jpg"
    private fun ago(days: Long) = Instant.now().minus(days, ChronoUnit.DAYS)

    private fun book(
        id: String,
        title: String,
        author: String,
        slug: String,
        status: ReadingStatus,
        days: Long = 3,
        series: Pair<String, Int>? = null,
        format: BookFormat = BookFormat.BOOK,
        pageCount: Int? = null,
        currentPage: Int? = null,
        listening: Int? = null,
        genre: BookGenre? = BookGenre.SCIENCE_FICTION,
    ) = Book(
        id = id,
        title = title,
        authors = listOf(author),
        format = format,
        genre = genre,
        pageCount = pageCount,
        currentPage = currentPage,
        durationMinutes = if (format == BookFormat.AUDIOBOOK) 1260 else null,
        listeningProgress = listening,
        language = BookLanguage.FR,
        series = series?.let { SeriesMembership(it.first.lowercase().replace(" ", "-"), it.first, it.second, VolumeKind.MAIN) },
        coverURL = cover(slug),
        status = status,
        startedAt = if (status == ReadingStatus.READING) ago(days) else null,
        addedAt = ago(days),
        shelvedAt = ago(days),
    )

    val reading = listOf(
        book("r1", "Le Nom du vent", "Patrick Rothfuss", "nom-du-vent", ReadingStatus.READING, 12, "Chronique du tueur de roi" to 1, pageCount = 662, currentPage = 214, genre = BookGenre.FANTASY),
        book("r2", "Hypérion", "Dan Simmons", "hyperion-audio-01", ReadingStatus.READING, 4, "Les Cantos d'Hypérion" to 1, BookFormat.AUDIOBOOK, listening = 38),
        book("r3", "Frieren", "Kanehito Yamada", "frieren-05", ReadingStatus.READING, 1, "Frieren" to 5, BookFormat.MANGA, genre = BookGenre.FANTASY),
    )

    val toRead = listOf(
        book("t1", "Fourth Wing", "Rebecca Yarros", "fourth-wing", ReadingStatus.TO_READ, 1, genre = BookGenre.FANTASY),
        book("t2", "La Horde du Contrevent", "Alain Damasio", "horde-du-contrevent", ReadingStatus.TO_READ, 6),
        book("t3", "Le Problème à trois corps", "Liu Cixin", "trois-corps", ReadingStatus.TO_READ, 20),
        book("t4", "Fondation", "Isaac Asimov", "fondation", ReadingStatus.TO_READ, 45),
        book("t5", "Dune", "Frank Herbert", "dune", ReadingStatus.TO_READ, 400),
    )

    val dashboard = Dashboard(
        currentYear = 2026,
        booksPerYear = listOf(0, 0, 0, 2, 4, 6, 7, 9, 14, 21, 16, 18).mapIndexed { i, count -> Dashboard.YearCount(2015 + i, count) },
        pagesPerMonth = listOf(410, 720, 380, 910, 760, 600, 1180, 1100, 260, 840, 0, 0).mapIndexed { i, p -> Dashboard.MonthPages(i + 1, p) },
        hoursPerMonth = listOf(6, 11, 4, 0, 9, 14, 7, 12, 3, 5, 0, 0).mapIndexed { i, h -> Dashboard.MonthHours(i + 1, h) },
        reading = reading,
        toRead = toRead,
        toReadCount = 27,
        readCount = 142,
        pagesRead = 41_230,
        hoursListened = 212,
        genres = listOf(BookGenre.SCIENCE_FICTION to 48, BookGenre.FANTASY to 39, BookGenre.CRIME to 17, null to 38).map { Dashboard.GenreSlice(it.first, it.second) },
        lastFinished = reading.first().copy(id = "f1", status = ReadingStatus.READ, rating = 4.5, startedAt = ago(20), finishedAt = ago(3)),
        series = listOf(
            Dashboard.SeriesProgress("one-piece", "One Piece", readCount = 107, totalCount = 111, favorite = true, coverURL = cover("one-piece-107")),
            Dashboard.SeriesProgress("frieren", "Frieren", readCount = 5, totalCount = 15, coverURL = cover("frieren-05")),
            Dashboard.SeriesProgress("blacksad", "Blacksad", readCount = 4, totalCount = 7, rating = 4.5, coverURL = cover("blacksad-04")),
            Dashboard.SeriesProgress("hyperion", "Les Cantos d'Hypérion", isAudio = true, readCount = 1, totalCount = 4, coverURL = cover("hyperion-audio-01")),
            Dashboard.SeriesProgress("blue-lock", "Blue Lock", readCount = 20, totalCount = 35, coverURL = cover("blue-lock-20")),
        ),
        favoriteCount = 15,
        hasAudiobooks = true,
        libraryIsEmpty = false,
    )

    val discoveries = MonthlyDiscoveries(
        month = MonthlyDiscoveries.month(Instant.now()),
        suggestions = listOf(
            Suggestion(
                id = "s1", format = ReleaseFormat.BOOK, title = "Les Dépossédés", originalTitle = "The Dispossessed", originalLanguage = BookLanguage.EN,
                authors = listOf("Ursula K. Le Guin"), reason = "Parce que vous avez aimé La Main gauche de la nuit.", short = "", references = emptyList(),
                state = AwaitedState.AVAILABLE, watched = false, date = null, coverURL = cover("depossedes"), storeURL = null,
                awaitableFormats = emptyList(), awaitedEditionId = null,
            ),
            Suggestion(
                id = "s2", format = ReleaseFormat.BOOK, title = "Neuromancien", originalTitle = "Neuromancer", originalLanguage = BookLanguage.EN,
                authors = listOf("William Gibson"), reason = "Pour prolonger Les Furtifs.", short = "", references = emptyList(),
                state = AwaitedState.AVAILABLE, watched = false, date = null, coverURL = cover("neuromancien"), storeURL = null,
                awaitableFormats = listOf(ReleaseFormat.AUDIOBOOK), awaitedEditionId = null,
            ),
            // Keyed as the server keys them, so their lines open.
        ).map { it.copy(release = it.release.copy(authorKeys = it.authors.map { name -> name.lowercase().replace(Regex("[^a-z]+"), "-") })) },
    )

    val genreInsights = com.polyforms.boukin.features.home.GenreInsights(
        readCount = 142,
        shares = listOf(BookGenre.SCIENCE_FICTION to 48, BookGenre.FANTASY to 39, BookGenre.CRIME to 17, BookGenre.LITERARY_FICTION to 14, BookGenre.HISTORY to 9, BookGenre.HORROR to 6)
            .map { com.polyforms.boukin.features.home.GenreInsights.Share(it.first, it.second) },
        formats = listOf(
            com.polyforms.boukin.features.home.GenreInsights.FormatShare(BookFormat.BOOK, 92, BookGenre.SCIENCE_FICTION),
            com.polyforms.boukin.features.home.GenreInsights.FormatShare(BookFormat.MANGA, 31, BookGenre.FANTASY),
            com.polyforms.boukin.features.home.GenreInsights.FormatShare(BookFormat.AUDIOBOOK, 19, BookGenre.FANTASY),
        ),
        tastes = listOf(
            com.polyforms.boukin.features.home.GenreInsights.Taste(BookGenre.SCIENCE_FICTION, readCount = 48, averageRating = 4.3),
            com.polyforms.boukin.features.home.GenreInsights.Taste(BookGenre.FANTASY, readCount = 39, averageRating = 4.0),
            com.polyforms.boukin.features.home.GenreInsights.Taste(BookGenre.CRIME, readCount = 17, averageRating = 3.6),
            com.polyforms.boukin.features.home.GenreInsights.Taste(BookGenre.HORROR, readCount = 6, averageRating = 4.7),
            com.polyforms.boukin.features.home.GenreInsights.Taste(BookGenre.HISTORY, readCount = 9, averageRating = 3.2),
        ),
        averageRating = 4.0,
        gem = com.polyforms.boukin.features.home.GenreInsights.Taste(BookGenre.HORROR, readCount = 6, averageRating = 4.7),
        longest = com.polyforms.boukin.features.home.GenreInsights.LongestRecord(BookGenre.FANTASY, 612),
        fastest = com.polyforms.boukin.features.home.GenreInsights.FastestRecord(BookGenre.CRIME, 5),
        mostDropped = com.polyforms.boukin.features.home.GenreInsights.DroppedRecord(BookGenre.HISTORY, 3, 12),
        unexplored = listOf(
            com.polyforms.boukin.features.home.GenreInsights.Unexplored(BookGenre.POETRY, 2),
            com.polyforms.boukin.features.home.GenreInsights.Unexplored(BookGenre.COOKING, 0),
            com.polyforms.boukin.features.home.GenreInsights.Unexplored(BookGenre.TRAVEL, 0),
        ),
    )

    val reviewDraft = com.polyforms.boukin.features.book.BookDraft(
        title = "La Horde du Contrevent",
        authors = listOf("Alain Damasio"),
        publisher = "Folio",
        firstPublishedIn = 2004,
        synopsis = "Imaginez une Terre poncée, avec en son centre une bande de cinq cents kilomètres de large et de cinq mille de long, battue par un vent continu. Vingt-trois hordiers remontent ce vent jusqu'à sa source.",
        genre = BookGenre.SCIENCE_FICTION,
        subgenres = listOf("Aventure"),
        pageCount = 736,
        isbn13 = "9782070342266",
        language = BookLanguage.FR,
        coverURL = cover("horde-du-contrevent"),
    )

    private fun event(id: String, kind: com.polyforms.boukin.features.news.FeedEventKind, hours: Long, friend: String, color: com.polyforms.boukin.shared.account.AvatarColor, title: String, author: String, slug: String, rating: Double? = null) =
        com.polyforms.boukin.features.news.FeedEvent(
            id = id, kind = kind, at = Instant.now().minus(hours, ChronoUnit.HOURS), friendId = friend.lowercase(), friendName = friend,
            avatarColor = color, bookId = "b-$id", title = title, authors = listOf(author), format = BookFormat.BOOK, coverURL = cover(slug),
            rating = rating, alsoStartedBy = 0, inLibrary = false,
        )

    val newsEvents = listOf(
        event("e1", com.polyforms.boukin.features.news.FeedEventKind.FINISHED, 3, "Léa", com.polyforms.boukin.shared.account.AvatarColor.PINK, "Dune", "Frank Herbert", "dune", 5.0),
        event("e2", com.polyforms.boukin.features.news.FeedEventKind.STARTED, 26, "Hugo", com.polyforms.boukin.shared.account.AvatarColor.BLUE, "Fondation", "Isaac Asimov", "fondation"),
        event("e3", com.polyforms.boukin.features.news.FeedEventKind.LOVED, 72, "Léa", com.polyforms.boukin.shared.account.AvatarColor.PINK, "Le Problème à trois corps", "Liu Cixin", "trois-corps"),
    )

    val upcoming = listOf(
        com.polyforms.boukin.features.news.UpcomingRelease(
            id = "u1", source = com.polyforms.boukin.features.news.ReleaseSource.SAGA, format = BookFormat.MANGA, title = "Frieren", authors = listOf("Kanehito Yamada"),
            date = java.time.LocalDate.now().plusDays(4).toString(), coverURL = cover("frieren-05"), seriesName = "Frieren", volume = 16, author = null, sagaRating = 4.5, sagaFavorite = true,
        ),
        com.polyforms.boukin.features.news.UpcomingRelease(
            id = "u2", source = com.polyforms.boukin.features.news.ReleaseSource.SAGA, format = BookFormat.MANGA, title = "One Piece", authors = listOf("Eiichirō Oda"),
            date = java.time.LocalDate.now().plusDays(12).toString(), coverURL = cover("one-piece-107"), seriesName = "One Piece", volume = 112, author = null, sagaRating = null, sagaFavorite = false,
        ),
    )

    private fun friendBook(book: Book, favoritedAt: Instant? = null) = com.polyforms.boukin.features.friends.FriendBook(book, inLibrary = false, favoritedAt = favoritedAt, lastActivityAt = book.startedAt ?: book.addedAt)

    val myShelf = com.polyforms.boukin.features.friends.FriendProfile(
        userId = "me",
        firstName = "Thibaut",
        reading = reading.map { friendBook(it) },
        pile = toRead.map { friendBook(it) },
        favorites = listOf(friendBook(toRead[4].copy(favorite = true, status = ReadingStatus.READ), ago(2))),
        sagas = emptyList(),
        lastAdded = friendBook(toRead[0]),
        bookCount = 84,
        readThisYear = 17,
    )

    private fun activity(kind: com.polyforms.boukin.features.friends.RecentActivity.Kind, book: Book, days: Long) =
        com.polyforms.boukin.features.friends.RecentActivity(kind, friendBook(book), ago(days))

    val friends = listOf(
        com.polyforms.boukin.features.friends.Friend(
            "lea", "Léa", ago(200), bookCount = 132, favoriteCount = 12, readingCount = 2, toReadCount = 9, readThisYear = 21,
            recentActivity = listOf(
                activity(com.polyforms.boukin.features.friends.RecentActivity.Kind.READING, toRead[2], 2),
                activity(com.polyforms.boukin.features.friends.RecentActivity.Kind.FINISHED, toRead[4], 5),
                activity(com.polyforms.boukin.features.friends.RecentActivity.Kind.HEARTED, toRead[3], 9),
                activity(com.polyforms.boukin.features.friends.RecentActivity.Kind.ADDED, toRead[0], 12),
            ),
        ),
        com.polyforms.boukin.features.friends.Friend(
            "hugo", "Hugo", ago(90), bookCount = 47, favoriteCount = 4, readingCount = 1, toReadCount = 3, readThisYear = 9,
            recentActivity = listOf(activity(com.polyforms.boukin.features.friends.RecentActivity.Kind.READING, reading[2], 1)),
        ),
    )

    val friendBook = com.polyforms.boukin.features.friends.FriendBook(
        toRead[4].copy(status = ReadingStatus.READ, finishedAt = ago(5), rating = 5.0, favorite = true, synopsis = "Sur Arrakis, la planète des sables, la famille Atréides prend la tête de l'exploitation de l'Épice.", note = "Le meilleur space opera que j'aie lu. Lis-le !"),
        inLibrary = false,
    )

    private fun saga(id: String, name: String, author: String, owned: List<Book>, next: com.polyforms.boukin.shared.DiscoveredVolume?, recent: List<com.polyforms.boukin.shared.DiscoveredVolume> = emptyList()) =
        com.polyforms.boukin.features.discover.SagaDiscovery(
            com.polyforms.boukin.shared.FollowedSeries(id, name, author = author, language = BookLanguage.FR, state = com.polyforms.boukin.shared.SeriesState.IN_PROGRESS, genre = BookGenre.FANTASY, ownedCount = owned.size, volumes = owned),
            com.polyforms.boukin.features.discover.SagaReleases(true, next),
            missing = recent.map { it.number },
            recent = recent,
        )

    private fun volume(number: Int, title: String, days: Long, slug: String) =
        com.polyforms.boukin.shared.DiscoveredVolume(number, title, java.time.LocalDate.now().plusDays(days).toString(), null, cover(slug))

    private fun awaitedEdition(id: String, title: String, author: String, slug: String, state: com.polyforms.boukin.features.discover.AwaitedState, days: Long?) =
        com.polyforms.boukin.features.discover.AwaitedEdition(
            id, com.polyforms.boukin.features.discover.ReleaseFormat.BOOK, state, title, title, BookLanguage.EN, listOf(author),
            days?.let { java.time.LocalDate.now().plusDays(it).toString() }, cover(slug), null, ago(10), null, "me",
        )

    val discoverFeed = com.polyforms.boukin.features.discover.DiscoveryFeed(
        rows = mapOf(
            com.polyforms.boukin.features.discover.ReleaseFormat.BOOK to listOf(
                saga("frieren", "Frieren", "Kanehito Yamada", listOf(reading[2]), volume(16, "Frieren 16", 4, "frieren-05")),
                saga("one-piece", "One Piece", "Eiichirō Oda", emptyList(), volume(112, "One Piece 112", 12, "one-piece-107"), listOf(volume(111, "One Piece 111", -6, "one-piece-107"))),
                saga("blue-lock", "Blue Lock", "Muneyuki Kaneshiro", emptyList(), null, listOf(volume(21, "Blue Lock 21", -3, "blue-lock-20"))),
            ),
        ),
        followed = mapOf(com.polyforms.boukin.features.discover.ReleaseFormat.BOOK to 3),
        picks = com.polyforms.boukin.features.friends.FriendPicks(
            books = listOf(
                com.polyforms.boukin.features.friends.LovedBook(friendBook(toRead[2]), com.polyforms.boukin.features.friends.FriendLovers(listOf(com.polyforms.boukin.features.friends.FriendLovers.Lover("lea", "Léa"), com.polyforms.boukin.features.friends.FriendLovers.Lover("hugo", "Hugo")), true)),
                com.polyforms.boukin.features.friends.LovedBook(friendBook(toRead[3]), com.polyforms.boukin.features.friends.FriendLovers(listOf(com.polyforms.boukin.features.friends.FriendLovers.Lover("lea", "Léa")), false)),
            ),
        ),
        awaited = mapOf(
            com.polyforms.boukin.features.discover.ReleaseFormat.BOOK to listOf(
                awaitedEdition("a1", "Les Dépossédés", "Ursula K. Le Guin", "depossedes", com.polyforms.boukin.features.discover.AwaitedState.ANNOUNCED, 20),
                awaitedEdition("a2", "Neuromancien", "William Gibson", "neuromancien", com.polyforms.boukin.features.discover.AwaitedState.AVAILABLE, -2),
                awaitedEdition("a3", "Blacksad", "Juan Díaz Canales", "blacksad-04", com.polyforms.boukin.features.discover.AwaitedState.UNANNOUNCED, null),
            ),
        ),
    )

    val discoverAwaited get() = discoverFeed.awaited.values.flatten()

    val coverSlugs = (reading + toRead).mapNotNull { it.coverURL?.substringAfterLast('/')?.removeSuffix(".jpg") } +
        listOf("one-piece-107", "frieren-05", "blacksad-04", "hyperion-audio-01", "blue-lock-20", "depossedes", "neuromancien")

    /** The sagas the reader follows, as the shelves and pages hold them. */
    val followedSeries: List<com.polyforms.boukin.shared.FollowedSeries>
        get() = discoverFeed.rows.values.flatten().map { it.series }

    val sagas: List<com.polyforms.boukin.features.discover.SagaDiscovery>
        get() = discoverFeed.rows.values.flatten()

    val announcedVolume = volume(16, "Frieren 16", 4, "frieren-05")

    val seriesCatalogue = com.polyforms.boukin.shared.BookSeries(
        id = "frieren", language = BookLanguage.FR, name = "Frieren", author = "Kanehito Yamada",
        description = "Après la défaite du roi démon, l'elfe Frieren voit vieillir ses compagnons.",
    )

    val author = com.polyforms.boukin.features.authors.FollowedAuthor(
        key = "patrick-rothfuss", name = "Patrick Rothfuss", indexLetter = "R", bookCount = 2, seriesCount = 1,
        favoriteCount = 1, averageRating = 4.5, shelvedAt = ago(30), books = listOf(reading[0]),
    )

    val authorPage = com.polyforms.boukin.features.authors.AuthorPage(
        author = author, readCount = 1, nationality = "Américain", birthYear = 1973, deathYear = null,
        biography = "Auteur de fantasy, connu pour la Chronique du tueur de roi.",
        sagas = followedSeries.take(1), sagasNotHeld = emptyList(), books = listOf(reading[0]),
        booksNotHeld = listOf(com.polyforms.boukin.features.authors.AuthorWork("The Slow Regard of Silent Things", 2014, null)),
    )

    /** A recording a hearted author's watch announced, sold by Audible. */
    val recordingToCome = com.polyforms.boukin.features.authors.AuthorWork(
        "L'Éveil d'Endymion", null, null, format = com.polyforms.boukin.features.discover.ReleaseFormat.AUDIOBOOK,
        date = java.time.LocalDate.now().plusDays(12).toString(),
        people = com.polyforms.boukin.features.authors.WorkPeople(
            listOf("Dan Simmons"), listOf("dan-simmons"), listOf("Matthieu Dahan"), listOf("matthieu-dahan"),
        ),
    )

    val narratorPage = com.polyforms.boukin.features.narrators.NarratorPage(
        key = "jean-pierre-michael", name = "Jean-Pierre Michaël", portraitURL = null, favorite = false, bookCount = 3,
        readCount = 1, seriesCount = 1, averageRating = 4.0, sagas = emptyList(), books = listOf(reading[1]),
    )

    /** Stephen King's faces, as the server offers them: Wikipedia's drawn now. */
    val portraitChoices = listOf(
        com.polyforms.boukin.features.authors.PortraitChoice(
            com.polyforms.boukin.features.authors.PortraitChoice.Source.WIKIPEDIA,
            "https://upload.wikimedia.org/wikipedia/commons/thumb/2/24/Stephen_King_at_the_2024_Toronto_International_Film_Festival_2_%28cropped%29.jpg/330px-Stephen_King_at_the_2024_Toronto_International_Film_Festival_2_%28cropped%29.jpg",
            isCurrent = true,
        ),
        com.polyforms.boukin.features.authors.PortraitChoice(
            com.polyforms.boukin.features.authors.PortraitChoice.Source.WIKIDATA,
            "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/Stephen_King%2C_Comicon.jpg/330px-Stephen_King%2C_Comicon.jpg",
            isCurrent = false,
        ),
        com.polyforms.boukin.features.authors.PortraitChoice(
            com.polyforms.boukin.features.authors.PortraitChoice.Source.OPEN_LIBRARY,
            "https://covers.openlibrary.org/a/id/14853840-L.jpg",
            isCurrent = false,
        ),
    )
}
