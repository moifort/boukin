import Foundation
import SwiftUI

/// A book the reader does not hold — an edition awaited, an award winner, a
/// discovery, a saga's volume — as every list and its page draw it. One record,
/// built on the server from what the web found of the edition and what its
/// page described: a tile and the page it opens read this, and nothing is
/// merged on the device.
struct Release: Hashable, Codable, Sendable {
    /// Who sells it when neither Audible nor Amazon does, and its page there.
    struct Seller: Hashable, Codable, Sendable {
        let name: String
        let url: URL
    }

    /// The same book, format and edition, whoever shows it.
    var key: String
    /// Its title as shown: the edition's once found, else the original's.
    var title: String
    var originalTitle: String
    var authors: [String]
    /// The key of each author's page, in the order of `authors`. Empty when
    /// the server did not say, as in a snapshot kept before it did.
    var authorKeys: [String]? = nil
    /// What the book is: a novel, a manga, a recording.
    var format: BookFormat
    var releaseFormat: ReleaseFormat
    /// The language of the book shown: the original's while nobody announced
    /// the edition, the edition's once found.
    var language: BookLanguage?
    var originalLanguage: BookLanguage?
    var state: AwaitedState
    /// Whether the web was ever searched for it.
    var watched: Bool
    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Nil until found, and for an edition
    /// announced with no date.
    var date: String?
    var isbn13: String?
    var coverURL: URL?
    /// Where to get it: the recording on Audible, the printed edition on
    /// Amazon. Nil until the edition is found.
    var storeURL: URL?
    /// Where to get it while neither of the two sells it: another platform, or
    /// its publisher's site. Nil when they do, and when no page is known.
    var seller: Seller? = nil
    /// Who announces it while it is to come: the platform for a recording, the
    /// publishing house for a book. Nil once out, and when nobody is known.
    var announcer: String? = nil
    /// Its saga, when the server knows which: a volume announced. Nil for an
    /// edition, whose page reads the saga off the reader's copy.
    var series: SeriesMembership?
    var publisher: String?
    var firstPublishedIn: Int?
    var synopsis: String?
    var genre: BookGenre?
    var subgenres: [String] = []
    var pageCount: Int?
    var narrators: [String] = []
    /// The key of each narrator's page, in the order of `narrators`. Nil when
    /// the server did not say, as in a snapshot kept before it did.
    var narratorKeys: [String]? = nil
    var durationMinutes: Int?
    /// What readers make of the book, carried directly on the release once
    /// looked up so lists and pages draw it without asking `PublicRating` again.
    var communityRating: CommunityRating? = nil
    /// Whether its page's description is kept and fresh. False, opening its
    /// page asks the server to describe it.
    var described = false

    /// Drawn as the shelves draw a book, on its tile and on its page alike. A
    /// recording says no medium.
    func book(id: String) -> Book {
        var book = Book(
            id: id,
            title: title,
            authors: authors,
            format: format,
            coverURL: coverURL,
            status: .toRead
        )
        if format == .audiobook { book.media = [] }
        book.publisher = publisher
        book.firstPublishedIn = firstPublishedIn
        book.synopsis = synopsis
        book.genre = genre
        book.subgenres = subgenres
        book.pageCount = pageCount
        book.isbn13 = isbn13
        book.language = language
        book.series = series
        book.narrators = narrators
        // What the hero's author and "Lu par" lines open.
        book.authorKeys = authorKeys
        book.narratorKeys = narratorKeys
        book.durationMinutes = durationMinutes
        book.communityRating = communityRating
        book.releaseKey = key
        return book
    }
}

extension Release {
    /// A release known only by what a list or a fixture says of it: nothing
    /// described yet.
    init(
        key: String,
        title: String,
        originalTitle: String? = nil,
        authors: [String],
        releaseFormat: ReleaseFormat,
        format: BookFormat? = nil,
        language: BookLanguage? = nil,
        originalLanguage: BookLanguage? = nil,
        state: AwaitedState,
        watched: Bool = true,
        date: String? = nil,
        isbn13: String? = nil,
        coverURL: URL? = nil,
        storeURL: URL? = nil,
        series: SeriesMembership? = nil
    ) {
        self.init(
            key: key,
            title: title,
            originalTitle: originalTitle ?? title,
            authors: authors,
            format: format ?? (releaseFormat == .audiobook ? .audiobook : .book),
            releaseFormat: releaseFormat,
            language: language,
            originalLanguage: originalLanguage,
            state: state,
            watched: watched,
            date: date,
            isbn13: isbn13,
            coverURL: coverURL,
            storeURL: storeURL,
            series: series
        )
    }

    init(fields: BoukinGraphQL.ReleaseFields) {
        let state: AwaitedState = switch fields.state.value {
        case .available: .available
        case .announced: .announced
        case .unannounced, nil: .unannounced
        }
        self.init(
            key: fields.key,
            title: fields.title,
            originalTitle: fields.originalTitle,
            authors: fields.authors,
            authorKeys: fields.authorKeys,
            format: fields.format.asDomain,
            releaseFormat: fields.releaseFormat.value == .audiobook ? .audiobook : .book,
            language: fields.language.asDomain,
            originalLanguage: fields.originalLanguage.asDomain,
            state: state,
            watched: fields.watched,
            date: fields.date,
            isbn13: fields.isbn13,
            coverURL: fields.coverUrl.flatMap(URL.init(string:)),
            storeURL: fields.storeUrl.flatMap(URL.init(string:))?.storeProductPage,
            seller: fields.seller.flatMap { seller in
                URL(string: seller.url).map { Seller(name: seller.name, url: $0) }
            },
            announcer: fields.announcer,
            series: fields.series.flatMap { series in
                series.seriesId.map {
                    SeriesMembership(id: $0, name: series.name, volume: series.volume, kind: .main)
                }
            },
            publisher: fields.publisher,
            firstPublishedIn: fields.firstPublishedIn,
            synopsis: fields.synopsis,
            genre: fields.genre?.asDomain,
            subgenres: fields.subgenres,
            pageCount: fields.pageCount,
            narrators: fields.narrators,
            narratorKeys: fields.narratorKeys,
            durationMinutes: fields.durationMinutes,
            communityRating: fields.publicRating.map {
                CommunityRating(stars: $0.stars, count: $0.count, source: $0.source?.asDomain)
            },
            described: fields.described
        )
    }
}

/// What a list showed a release as, which its page asks the server to
/// describe: the server knows the book from it, and nothing of the book is
/// sent.
enum ReleaseItem: Hashable, Sendable {
    case awaitedEdition(id: String)
    case awardWinner(key: String, format: ReleaseFormat)
    case suggestion(id: String, format: ReleaseFormat)
    case sagaVolume(seriesId: String, number: Int)
    case wish(id: String)
    /// A book on a friend's wishlist: described as the reader's own wishes
    /// are, the friendship checked by the server.
    case friendWish(friendId: String, id: String)
    /// A book an author's page offers to discover, by the author's key and
    /// its title in the bibliography of the reader's language, or a work their
    /// release watch found: the recording when `format` says so.
    case authorWork(authorKey: String, title: String, format: ReleaseFormat = .book)
    /// A recording a narrator's page offers, as its rail lists it.
    case narratorWork(narratorKey: String, title: String)
    /// A book Découvrir's « Populaires » offers, by its key and format.
    case acclaimedBook(key: String, format: ReleaseFormat)
}

enum ReleaseAPI {
    /// The model looks the book up on the web the first time anybody opens it.
    private static let requestTimeout: TimeInterval = 90

    static func describe(_ item: ReleaseItem) async throws -> Release {
        #if DEBUG
        if Showcase.isOn, let release = Showcase.release(of: item) {
            return release
        }
        #endif
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: BoukinGraphQL.DescribeReleaseOfMutation(item: item.input),
            requestTimeout: requestTimeout,
            // A description: nothing reaches the library.
            changesLibrary: false
        )
        return Release(fields: data.describeReleaseOf.fragments.releaseFields)
    }

    /// The covers any reader may pick for the release, the one its page draws
    /// now first: what the release knows and what Amazon and Open Library have
    /// for it. Free — no AI, no scan spent.
    static func coverChoices(key: String, drawn: URL?) async throws -> [CoverChoice] {
        #if DEBUG
        if Showcase.isOn {
            return CoverChoice.previews
        }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: BoukinGraphQL.ReleaseCoverChoicesQuery(
                key: key,
                drawn: GraphQLHelpers.graphQLNullable(drawn?.absoluteString)
            )
        )
        return data.releaseCoverChoices.compactMap {
            CoverChoice(source: $0.source, url: $0.url, current: $0.current)
        }
    }

    /// Draws the release with the cover picked, in every list and on every
    /// page, for every reader. Answers the cover now drawn. Every open list
    /// reloads on the notice, its tile drawn anew.
    /// The key of the shared record of the edition a page draws — a
    /// friend's book, a recording, a saga's annex volume — kept bare when
    /// nobody kept it yet, so its cover is picked for every reader.
    static func releaseOfEdition(_ book: Book) async throws -> String {
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: BoukinGraphQL.ReleaseOfEditionMutation(edition: BoukinGraphQL.EditionInput(
                author: GraphQLHelpers.graphQLNullable(book.authors.first),
                format: .case(book.format == .audiobook ? .audiobook : .book),
                language: LibraryAPI.graphQLLanguage(book.language ?? BookLanguage.app ?? .fr),
                title: book.title
            ))
        )
        return data.releaseOfEdition
    }

    static func chooseCover(key: String, url: URL) async throws -> URL {
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: BoukinGraphQL.ChooseReleaseCoverMutation(key: key, url: url.absoluteString)
        )
        return URL(string: data.chooseReleaseCover) ?? url
    }
}

private extension ReleaseItem {
    var input: BoukinGraphQL.ReleaseItemInput {
        switch self {
        case let .awaitedEdition(id):
            BoukinGraphQL.ReleaseItemInput(awaitedEditionId: .some(id))
        case let .awardWinner(key, format):
            BoukinGraphQL.ReleaseItemInput(
                awardWinner: .some(BoukinGraphQL.AwardWinnerReleaseInput(format: .case(format.graphQL), key: key))
            )
        case let .suggestion(id, format):
            BoukinGraphQL.ReleaseItemInput(
                suggestion: .some(BoukinGraphQL.SuggestionReleaseInput(format: .case(format.graphQL), id: id))
            )
        case let .sagaVolume(seriesId, number):
            BoukinGraphQL.ReleaseItemInput(
                sagaVolume: .some(BoukinGraphQL.SagaVolumeReleaseInput(number: number, seriesId: seriesId))
            )
        case let .wish(id):
            BoukinGraphQL.ReleaseItemInput(wishId: .some(id))
        case let .friendWish(friendId, id):
            BoukinGraphQL.ReleaseItemInput(
                friendWish: .some(BoukinGraphQL.FriendWishReleaseInput(friendId: friendId, wishId: id))
            )
        case let .authorWork(authorKey, title, format):
            BoukinGraphQL.ReleaseItemInput(
                authorWork: .some(BoukinGraphQL.AuthorWorkReleaseInput(
                    authorKey: authorKey, format: .some(.case(format.graphQL)), title: title
                ))
            )
        case let .narratorWork(narratorKey, title):
            BoukinGraphQL.ReleaseItemInput(
                narratorWork: .some(BoukinGraphQL.NarratorWorkReleaseInput(narratorKey: narratorKey, title: title))
            )
        case let .acclaimedBook(key, format):
            BoukinGraphQL.ReleaseItemInput(
                acclaimedBook: .some(BoukinGraphQL.AcclaimedBookReleaseInput(format: .case(format.graphQL), key: key))
            )
        }
    }
}
