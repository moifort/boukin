import Foundation

/// An author the reader holds at least one book of, as the Authors tab draws
/// them: derived by the server from the books on every request, never stored.
struct FollowedAuthor: Identifiable, Codable, Sendable {
    /// The name folded the way the server folds it, so two spellings of one
    /// author are one row.
    let key: String
    var id: String { key }
    /// The spelling most of the reader's books use.
    let name: String
    /// The letter of the alphabet index they are filed under, as a bookshop
    /// files them — Balzac under B, Le Guin under L — or "#". Filed by the
    /// server, which orders the alphabetical list on the same rule.
    let indexLetter: String
    /// Their photograph, once somebody has opened their page and Wikipedia had
    /// one. Nil until then: the row draws their initials.
    var portraitURL: URL?
    let bookCount: Int
    let seriesCount: Int
    /// Hearted books plus hearted sagas: what the tab is ranked on first.
    let favoriteCount: Int
    /// The mean of the stars given to their books and sagas. Nil when nothing
    /// of theirs is rated.
    let averageRating: Double?
    /// The date their newest book is shelved on — finished, else started, else
    /// added — which the list by activity is ordered and cut into months by.
    /// Nil where the server was not asked for it.
    let shelvedAt: Date?
    /// Their books, newest shelved first, each with its cover and status.
    let books: [Book]
    /// The reader hearted the author themself, apart from the hearts their
    /// books and sagas carry: the heart of the author's page.
    var favorite = false
    /// Their surname as the name writes it — Le Guin, Balzac — set in bold in
    /// the A to Z list. Nil where the server was not asked for it.
    var surname: String?
}

/// Everything an author's page draws: who they are, what the reader holds and
/// thinks of their work, and what they could add.
struct AuthorPage: Codable, Sendable {
    var author: FollowedAuthor
    /// Books of theirs the reader has read.
    let readCount: Int
    let nationality: String?
    let birthYear: Int?
    let deathYear: Int?
    let biography: String?
    /// The reader's sagas of this author, read into first, as the Series tab
    /// draws them.
    let sagas: [FollowedSeries]
    /// Their sagas the reader holds nothing of, on paper or heard: a saga
    /// held in either format is never offered. Offered in the format the
    /// reader takes the author in, in the app's language.
    let sagasNotHeld: [AuthorSeries]
    /// The reader's books of theirs outside any saga, read ones first.
    let books: [Book]
    /// Their other books outside any saga, which the reader does not hold.
    let booksNotHeld: [AuthorWork]
    /// Nobody had described the author: only the reader's books, while the AI
    /// builds the catalogue the screen asks for next.
    var isAwaitingCatalogue = false

    /// The reader holds one of theirs, in a saga or not, that they did not
    /// give up on: what the release watch follows them through.
    var keepsABook: Bool {
        (books + sagas.flatMap(\.volumes)).contains { $0.status != .dropped }
    }

    /// The cover the hero's ground is blurred from, as the TV app sets a film
    /// over a person: the first the page draws — their first saga's card, else
    /// their first book, else one they could add. A portrait blurs into the
    /// brown of skin and studio grey, so it is the last resort.
    var backdropURL: URL? {
        let covers: [URL?] = sagas.map(\.cardCoverURL)
            + books.map(\.coverURL)
            + sagasNotHeld.map(\.coverURL)
            + booksNotHeld.map(\.coverURL)
        return covers.compactMap(\.self).first ?? author.portraitURL
    }
}

/// A saga the author wrote that the reader holds nothing of.
struct AuthorSeries: Identifiable, Codable, Sendable {
    /// The id its catalogue is keyed on: a volume added with it joins the saga.
    let id: String
    let name: String
    /// Offered among the recordings: the id names the saga heard.
    var isAudio = false
    /// The author as the catalogue spells them, which the id was folded from:
    /// with the name, what the saga screen catalogues the saga from.
    let author: String
    let volumeCount: Int?
    let firstVolumeTitle: String?
    /// The first volume's cover as Open Library shows the work, often the
    /// original edition's. Nil draws the placeholder.
    let coverURL: URL?

    /// The saga as the rail offers it: its first volume, a book like the
    /// others, whose page shows the saga.
    var firstVolume: AuthorWork {
        AuthorWork(
            title: firstVolumeTitle ?? name,
            publishedIn: nil,
            coverURL: coverURL,
            series: SeriesMembership(id: id, name: name, volume: 1, kind: .main)
        )
    }

    /// How the saga screen names this saga, since the reader holds no volume of it.
    var proposal: SeriesProposal { SeriesProposal(name: name, author: author) }
}

/// A book the author wrote outside any saga, that the reader does not hold in
/// any language: its edition in the reader's language, or the original when it
/// was never translated into it.
struct AuthorWork: Identifiable, Hashable, Codable, Sendable {
    var id: String { title }
    let title: String
    let publishedIn: Int?
    /// The cover of that edition. Nil draws the placeholder.
    let coverURL: URL?
    /// The language of that edition, tagged on the rail when it is not the
    /// reader's.
    var language: BookLanguage? = nil
    /// The saga it starts, for the first volume of a saga the reader holds
    /// nothing of: its page shows the saga's row.
    var series: SeriesMembership? = nil
    /// Who wrote it, on a narrator's page, where the works are not one
    /// author's. Nil on an author's page.
    var author: String? = nil
    /// Who reads it, on a recording a narrator's page or news offers: said on
    /// its page before the server describes it.
    var narrator: String? = nil
    /// Heard rather than read: a recording. Nil is a book.
    var format: ReleaseFormat? = nil
    /// The drawn format the server names, for an album, a comic or a manga
    /// announced. Nil on a rail, whose works say no format.
    var drawnFormat: BookFormat? = nil
    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`: the day of a work announced or just
    /// out. Nil on an author's or a narrator's rail, whose works are out.
    var date: String? = nil
    /// Everybody who wrote and reads it, when the list it comes from says so:
    /// its page draws them from the first frame.
    var people: WorkPeople? = nil

    /// The work as the rail drew it, until the server describes it for its page.
    func release(author: String) -> Release {
        var release = Release(
            key: "author-work-\(author)-\(title)",
            title: title,
            authors: [self.author ?? author],
            releaseFormat: format ?? .book,
            language: language,
            state: date.map { ReleaseDateText.isUpcoming($0) } == true ? .announced : .available,
            watched: false,
            date: date,
            coverURL: coverURL,
            series: series
        )
        release.firstPublishedIn = publishedIn
        release.narrators = narrator.map { [$0] } ?? []
        if let people {
            release.authors = people.authors
            release.authorKeys = people.authorKeys
            release.narrators = people.narrators
            release.narratorKeys = people.narratorKeys
        }
        return release
    }
}

/// Who wrote a work and who reads it, with the key of each one's page.
struct WorkPeople: Hashable, Codable, Sendable {
    var authors: [String] = []
    var authorKeys: [String]? = nil
    var narrators: [String] = []
    var narratorKeys: [String]? = nil
}

extension AuthorPage {
    /// What the edit form opens on.
    var facts: PersonFacts {
        PersonFacts(nationality: nationality, birthYear: birthYear, deathYear: deathYear, biography: biography)
    }
}
