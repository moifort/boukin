import Foundation

/// A book a store's best-seller chart of one of the reader's genres acclaims —
/// rated highly by many of its readers — in the app's language, that the
/// reader does not keep: Découvrir's « Populaires ».
struct AcclaimedBook: Identifiable, Hashable, Sendable, Codable {
    /// The edition's shared watch: stable for a book, format and language.
    let id: String
    /// The book whatever its format, which "Pas intéressé" turns down.
    let key: String
    let format: ReleaseFormat
    /// The reader's genre whose chart lists it: what its cover's foot names.
    let genre: BookGenre
    /// The readers' average out of five, how many rated it, and whose readers
    /// they are: nil on a chart kept before it was recorded.
    let stars: Double
    let ratingsCount: Int
    var ratingSource: CommunityRating.Source?
    /// Its edition as every list and its page draw it.
    var release: Release
    /// The formats it may be wished for in, as the server sent them.
    var wishable: [ReleaseFormat] = [.book]

    var title: String { release.title }
    var authors: [String] { release.authors }
    var coverURL: URL? { release.coverURL }

    /// Its rating as every line draws it, the source's logo before the stars.
    var communityRating: CommunityRating {
        CommunityRating(stars: stars, count: ratingsCount, source: ratingSource)
    }

    /// Drawn as the Books tab draws a book: on its card and on its page alike.
    var cover: Book { release.book(id: "acclaimed-\(id)") }

    /// What adding it or wishing it sends: the store's edition, in the app's
    /// language.
    var draft: BookDraft {
        var draft = BookDraft(title: title, authors: authors)
        draft.format = format == .audiobook ? .audiobook : .book
        if draft.format == .audiobook { draft.media = [] }
        draft.language = release.language
        draft.isbn13 = release.isbn13
        draft.coverURL = coverURL
        draft.genre = genre
        return draft
    }

    /// The book as its page opens it: the page every book offered to discover
    /// is drawn on.
    var work: AuthorWork {
        AuthorWork(
            title: title,
            publishedIn: release.firstPublishedIn,
            coverURL: coverURL,
            language: release.language,
            series: release.series,
            author: authors.first,
            format: format,
            people: WorkPeople(
                authors: authors, authorKeys: release.authorKeys,
                narrators: release.narrators, narratorKeys: release.narratorKeys
            )
        )
    }
}

extension AcclaimedBook: Discovery {
    /// In the app's language already: no other edition to await.
    var awaitableFormats: [ReleaseFormat] { [] }
    var wishableFormats: [ReleaseFormat] { wishable }
    var awaitedEditionId: String? { nil }
}

enum AcclaimedAPI {
    /// "Pas intéressé": the book leaves the reader's « Populaires ».
    static func dismiss(key: String) async throws {
        #if DEBUG
        if Showcase.isOn { return }
        #endif
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.DismissAcclaimedBookMutation(key: key),
            changesLibrary: false
        )
    }

    /// A dismissal taken back from the eye.
    static func reconsider(key: String) async throws {
        #if DEBUG
        if Showcase.isOn { return }
        #endif
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.ReconsiderAcclaimedBookMutation(key: key),
            changesLibrary: false
        )
    }

    /// What the charts of the reader's genres acclaim, asked alone when the
    /// tab's opening fails.
    static func books() async throws -> [AcclaimedBook] {
        #if DEBUG
        if Showcase.isOn {
            return []
        }
        #endif
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.AcclaimedBooksQuery()
        )
        return data.acclaimedBooks.map { AcclaimedBook(fields: $0.fragments.acclaimedBookFields) }
    }
}

extension AcclaimedBook {
    init(fields: ShioriGraphQL.AcclaimedBookFields) {
        self.init(
            id: fields.id,
            key: fields.key,
            format: fields.format.value == .audiobook ? .audiobook : .book,
            genre: fields.genre.asDomain,
            stars: fields.stars,
            ratingsCount: fields.ratingsCount,
            ratingSource: fields.ratingSource?.asDomain,
            release: Release(fields: fields.release.fragments.releaseFields),
            wishable: fields.wishableFormats.compactMap { format -> ReleaseFormat? in
                switch format.value {
                case .book: return .book
                case .audiobook: return .audiobook
                case nil: return nil
                }
            }
        )
    }
}
