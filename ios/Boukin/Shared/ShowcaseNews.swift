#if DEBUG
import Foundation

/// Découvrir as the App Store shows it: every section filled — what is to
/// come, the year's prizes, the friends' favourites, a narrator's new
/// recording — on the showcase's own covers, so no
/// cover waits on the network.
extension Showcase {
    static var newsOpening: NewsOpening {
        NewsOpening(
            feed: CursorPage(items: recommendedEvents + newsEvents, hasMore: false, endCursor: nil),
            liked: newsLiked,
            upcoming: newsUpcoming,
            yearReleases: newsReleased,
            narratorNews: [newsNarrator],
            awards: newsAwards,
            readersChoice: newsReadersChoice,
            discoveries: monthlyDiscoveries.suggestions,
            acclaimed: popularBooks
        )
    }

    /// « Populaires »: what the store charts of the reader's genres acclaim,
    /// the board's books.
    static var popularBooks: [AcclaimedBook] {
        func book(
            _ slug: String, _ title: String, _ author: String, _ genre: BookGenre, _ stars: Double, _ count: Int
        ) -> AcclaimedBook {
            AcclaimedBook(
                id: "\(slug)~book~fr", key: slug, format: .book, genre: genre, stars: stars, ratingsCount: count,
                ratingSource: .goodreads,
                release: Release(
                    key: "\(slug)~book~fr", title: title, authors: [author], releaseFormat: .book, language: .fr,
                    state: .available, watched: false, coverURL: cover(slug)
                ).withPeople
            )
        }
        return [
            book("projet-derniere-chance", local("Projet Dernière Chance", "Project Hail Mary"), "Andy Weir", .scienceFiction, 4.8, 9412),
            book("trois-corps", local("Le Problème à trois corps", "The Three-Body Problem"), "Liu Cixin", .scienceFiction, 4.6, 3127),
            book("demain-et-demain", local("Demain, et demain, et demain", "Tomorrow, and Tomorrow, and Tomorrow"), "Gabrielle Zevin", .literaryFiction, 4.6, 2871),
        ]
    }

    private static func event(
        _ friendId: String, _ name: String, _ hero: AvatarHero, _ kind: FeedEventKind, _ slug: String,
        _ title: String, _ author: String, _ format: BookFormat = .book, days: Double, rating: Double? = nil
    ) -> FeedEvent {
        FeedEvent(
            id: "\(friendId)~\(kind.rawValue)~\(slug)", kind: kind, at: daysAgo(days),
            friendId: friendId, friendName: name, avatarHero: hero, bookId: "\(friendId)-\(slug)",
            title: title, authors: [author], format: format, language: language, coverURL: cover(slug),
            rating: rating, alsoStartedBy: 0, inLibrary: false
        )
    }

    private static let lea = local("Léa", "Emma")
    private static let hugo = local("Hugo", "Jack")
    private static let camille = local("Camille", "Chloe")

    /// Whom Découvrir offers to heart: the board's authors, a narrator among
    /// three already hearted.
    static var missingFavorites: MissingFavorites {
        func people(_ kind: PersonToHeart.Kind, _ names: [String]) -> [PersonToHeart] {
            names.map { name in
                PersonToHeart(
                    kind: kind, key: name.lowercased(), name: name,
                    portraitURL: cover("portrait-" + name.lowercased().replacingOccurrences(of: " ", with: "-"))
                )
            }
        }
        return MissingFavorites(
            authors: PeopleToHeart(
                people: people(.author, ["Andy Weir", "Pierce Brown", "Patrick Rothfuss", "Matt Dinniman", "Alain Damasio"]),
                coverURL: cover("projet-derniere-chance")
            ),
            narrators: PeopleToHeart(
                people: people(.narrator, ["Bernard Gabay", "Frédéric Kneip", "Kelly Marot"]),
                coverURL: cover("red-rising")
            )
        )
    }

    static var heartedFromCard: Set<String> { Set(missingFavorites.narrators.people.prefix(1).map(\.id)) }

    /// What the friends liked, hearts and stars, older than the headlines
    /// reach, so no cover shows twice on the page's first screens.
    static var newsLiked: [FeedEvent] {
        [
            event("lea", lea, .katniss, .loved, "sorceleur-01", local("Le Dernier Vœu", "The Last Wish"),
                  "Andrzej Sapkowski", days: 22, rating: 5),
            event("camille", camille, .alice, .finished, "station-eleven", "Station Eleven",
                  "Emily St. John Mandel", days: 24, rating: 4.5),
            event("hugo", hugo, .kvothe, .loved, "dune", "Dune", "Frank Herbert", days: 26, rating: 5),
            event("lea", lea, .katniss, .finished, "leviathan", local("L'Éveil du Léviathan", "Leviathan Wakes"),
                  "James S. A. Corey", days: 28, rating: 4),
        ]
    }

    /// What the friends did lately: each friend's latest move a book of its
    /// own.
    private static var newsEvents: [FeedEvent] {
        [
            event("lea", lea, .katniss, .finished, "horde-du-contrevent",
                  local("La Horde du Contrevent", "The Wind Chasers"), "Alain Damasio", days: 1.3, rating: 5),
            event("hugo", hugo, .kvothe, .started, "neuromancien", local("Neuromancien", "Neuromancer"),
                  "William Gibson", days: 1.6),
            event("camille", camille, .alice, .started, "rama", local("Rendez-vous avec Rama", "Rendezvous with Rama"),
                  "Arthur C. Clarke", days: 2.2),
        ]
    }

    /// Out lately: two new novels for the headlines, then the series' volumes,
    /// older than the headlines reach, for the series' rail.
    private static var newsReleased: [UpcomingRelease] {
        [
            // A prize novel of the reader's own language, its cover in that language.
            novel(local("jacaranda", "james"), local("Jacaranda", "James"),
                  local("Gaël Faye", "Percival Everett"), days: -2),
            novel("anomalie", local("L'Anomalie", "The Anomaly"), "Hervé Le Tellier", days: -6),
            seriesRelease("frieren", 15, local("Frieren", "Frieren"), "Kanehito Yamada", .manga, days: -22),
            seriesRelease("blue-lock", 34, "Blue Lock", "Muneyuki Kaneshiro", .manga, days: -25),
            seriesRelease("one-piece", 113, "One Piece", "Eiichiro Oda", .manga, days: -28),
        ]
    }

    /// Announced: a novel soon for the headlines, the series' next volumes
    /// further out; the favourite authors' news — a volume of a hearted
    /// author's saga, their own next novel, an edition awaited still undated.
    private static var newsUpcoming: [UpcomingRelease] {
        [
            novel("silo", "Silo", "Hugh Howey", days: 8, announcer: local("Actes Sud", "Mariner Books")),
            UpcomingRelease(
                id: "saga~dungeon-crawler-carl~6", source: .saga, format: .book,
                title: local("L'Œil de la Veuve du Chaos", "The Eye of the Bedlam Bride"),
                authors: ["Matt Dinniman"], date: isoDay(heroIsDungeonCrawlerCarl ? -4 : 40), coverURL: cover("dcc-06"),
                seriesName: "Dungeon Crawler Carl", volume: 6, author: nil, sagaRating: 5, sagaFavorite: true,
                language: language, favoriteAuthor: true, announcer: local("Lorestone", "Ace")
            ),
            Showcase.heroIsRecording
                ? novel("hyperion-audio-04", local("L'Éveil d'Endymion", "The Rise of Endymion"), "Dan Simmons",
                        days: -14, hearted: true, format: .audiobook)
                : novel("murderbot", local("Journal d'un AssaSynth", "The Murderbot Diaries"), "Martha Wells",
                        days: Showcase.heroIsAuthor ? -3 : 34, hearted: true,
                        announcer: local("L'Atalante", "Tordotcom")),
            seriesRelease("one-piece", 114, "One Piece", "Eiichiro Oda", .manga, days: 45,
                          announcer: local("Glénat", "Viz Media")),
            seriesRelease("blue-lock", 35, "Blue Lock", "Muneyuki Kaneshiro", .manga, days: 50,
                          announcer: local("Pika", "Kodansha")),
            UpcomingRelease(
                id: "awaited~hyperion-audio-04", source: .awaited, format: .audiobook,
                title: local("L'Éveil d'Endymion", "The Rise of Endymion"), authors: ["Dan Simmons"],
                date: nil, coverURL: cover("hyperion-audio-04"), seriesName: nil, volume: nil, author: nil,
                sagaRating: nil, sagaFavorite: false, language: language, favoriteAuthor: true, announcer: "Audible",
                authorKeys: [narratorKey("Dan Simmons")],
                narrators: [lateNarrator], narratorKeys: [narratorKey(lateNarrator)]
            ),
        ]
    }

    /// A novel by an author the reader follows: the headlines show it, the
    /// favourite authors' rail only when the reader `hearted` them.
    private static func novel(
        _ slug: String, _ title: String, _ author: String, days: Int, hearted: Bool = false,
        format: BookFormat = .book, announcer: String? = nil
    ) -> UpcomingRelease {
        UpcomingRelease(
            id: "author~\(slug)", source: .author, format: format, title: title, authors: [author],
            date: isoDay(days), coverURL: cover(slug), seriesName: nil, volume: nil,
            author: .init(key: slug, name: author, favorite: hearted, portraitURL: nil),
            sagaRating: nil, sagaFavorite: false, language: language, favoriteAuthor: hearted,
            announcer: announcer, authorKeys: [narratorKey(author)],
            narrators: format == .audiobook ? [lateNarrator] : nil,
            narratorKeys: format == .audiobook ? [narratorKey(lateNarrator)] : nil
        )
    }

    /// Who reads « L'Éveil d'Endymion » here.
    private static let lateNarrator = "Matthieu Dahan"

    /// A narrator the reader follows lent their voice to a new recording.
    static var newsNarrator: NarratorNews {
        let narrator = local("Frédéric Kneip", "Victor Bevine")
        return NarratorNews(
            id: "\(narratorKey(narrator))~fondation", narratorKey: narratorKey(narrator), narrator: narrator,
            title: local("Fondation", "Foundation"), authors: ["Isaac Asimov"], date: isoDay(-23),
            coverURL: cover("fondation"), format: .audiobook, language: language,
            // As the shelf's authors are keyed here.
            authorKeys: [narratorKey("Isaac Asimov")]
        )
    }

    /// The year's prizes, crowned this year so the section shows.
    private static var newsAwards: [AwardSection] {
        let year = calendar.component(.year, from: .now)
        return AwardSection.previews.map { section in
            AwardSection(genre: section.genre, winners: section.winners.map { winner in
                AwardWinner(
                    id: winner.id, format: winner.format, title: winner.title, originalTitle: winner.originalTitle,
                    originalLanguage: winner.originalLanguage, authors: winner.authors,
                    mentions: winner.mentions.map { AwardMention(award: $0.award, year: year) },
                    state: winner.state, watched: winner.watched, date: winner.date,
                    coverURL: cover(winner.title == "La Maison vide" ? "maison-vide" : "buffalo-hunter"),
                    storeURL: nil, awaitableFormats: winner.awaitableFormats, awaitedEditionId: nil,
                    // The eye turns the novel down by it.
                    key: winner.id
                )
            })
        }
    }

    /// The readers' vote, on the showcase's own covers.
    private static var newsReadersChoice: [AwardWinner] {
        let covers = ["kiss-slay-replay", "mad-mabel", "yesteryear", "the-night-we-met"]
        return zip(AwardWinner.readersChoicePreviews, covers).map { winner, slug in
            var winner = winner
            winner.release.coverURL = cover(slug)
            return winner
        }
    }

    private static func seriesRelease(
        _ slug: String, _ volume: Int, _ series: String, _ author: String, _ format: BookFormat, days: Int,
        announcer: String? = nil
    ) -> UpcomingRelease {
        UpcomingRelease(
            id: "saga~\(slug)~\(volume)", source: .saga, format: format,
            title: local("\(series), tome \(volume)", "\(series), Vol. \(volume)"), authors: [author],
            date: isoDay(days), coverURL: cover("\(slug)-\(String(format: "%02d", volume))"),
            seriesName: series, volume: volume, author: nil, sagaRating: 5, sagaFavorite: true,
            language: language, announcer: announcer
        )
    }

    private static func isoDay(_ days: Int) -> String {
        Date.now.addingTimeInterval(Double(days) * 86400).formatted(.iso8601.year().month().day())
    }
}
#endif
