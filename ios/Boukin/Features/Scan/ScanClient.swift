import Foundation

/// Everything the scan flows ask of the server, as closures: `.live` goes
/// through the APIs, `.preview` answers from fixtures, and a test builds the
/// one it needs inline.
struct ScanClient: Sendable {
    var scan: @Sendable (_ jpeg: Data) async throws -> ScannedBook
    var lookUpLink: @Sendable (String) async throws -> ScannedBook
    var lookUpTitle: @Sendable (String) async throws -> ScannedBook
    /// The books a typed title may name, as the reader types it.
    var searchTitle: @Sendable (String) async throws -> [TitleCandidate]
    var add: @Sendable (BookDraft) async throws -> Book
    var update: @Sendable (_ id: String, BookCorrection) async throws -> Book
    var rate: @Sendable (_ id: String, _ stars: Double) async throws -> Book
    var setFavorite: @Sendable (_ id: String, Bool) async throws -> Book
    /// Records who recommended a book just added.
    var recommend: @Sendable (_ id: String, BookRecommendation) async throws -> Book = { _, _ in throw CancellationError() }
    /// The editions in the app's language a book in this language and format
    /// may be awaited in.
    var awaitableFormats: @Sendable (BookLanguage, BookFormat) async throws -> [ReleaseFormat]
    /// The formats a book not added yet may be wished for in: the book, and
    /// its recording once the release watch found it.
    var wishableFormats: @Sendable (_ title: String, _ author: String, BookLanguage, BookFormat) async throws -> [ReleaseFormat] = { _, _, _, _ in [.book] }
    /// What the reader keeps already of a book not added yet: their copy,
    /// their wish, the editions awaited. Nothing by default.
    var holdings: @Sendable (_ title: String, _ author: String, _ isbn13: String?) async throws -> DraftHoldings = { _, _, _ in DraftHoldings() }
    var vocabulary: @Sendable () async throws -> BookVocabulary
    var subgenres: @Sendable () async throws -> [String]
    var detectShelf: @Sendable (_ jpeg: Data) async throws -> [DetectedBook]
    /// Published covers loaded progressively while the shelf checklist is open.
    var shelfCovers: @Sendable ([DetectedBook]) async throws -> [URL?] = { $0.map { _ in nil } }
    /// Saves every ticked shelf book in one batch; spends nothing.
    var addDetectedBatch: @Sendable ([DetectedBook]) async throws -> [Book]
    /// Onto the wishlist rather than the shelf: the scan is then over.
    var wish: @Sendable (BookDraft) async throws -> Wish = { _ in throw CancellationError() }
    /// The volumes of the scanned book's saga, held or lacking, for the row
    /// the review draws as a book's page does. None by default.
    var sagaVolumes: @Sendable (_ seriesId: String, BookLanguage?) async throws -> [SeriesStripItem] = { _, _ in [] }
    /// The same row with the saga's catalogue built when nobody had: one
    /// grounded model call, paid once for every reader. None by default.
    var cataloguedSagaVolumes: @Sendable (_ seriesId: String, BookLanguage?, SeriesProposal?) async throws -> [SeriesStripItem] = { _, _, _ in [] }
    /// Readers' community rating loaded asynchronously once the review opens
    /// so the scan itself never waits on Amazon or Audible.
    var publicRating: @Sendable (_ title: String, _ author: String?, BookLanguage, BookFormat) async throws -> CommunityRating? = { _, _, _, _ in nil }
}

extension ScanClient {
    static let live = ScanClient(
        scan: { try await ScanAPI.scan(jpeg: $0) },
        lookUpLink: { try await ScanAPI.lookUp(link: $0) },
        lookUpTitle: { try await ScanAPI.lookUp(title: $0) },
        searchTitle: { try await ScanAPI.searchTitle($0) },
        add: { try await BookAPI.add($0) },
        update: { try await BookAPI.update(id: $0, correction: $1) },
        rate: { try await BookAPI.rate(id: $0, stars: $1) },
        setFavorite: { try await BookAPI.setFavorite(id: $0, favorite: $1) },
        recommend: { try await BookAPI.setRecommendation(id: $0, recommendation: $1) },
        awaitableFormats: { try await AwaitedAPI.formats(language: $0, format: $1) },
        wishableFormats: { try await AwaitedAPI.wishableFormats(title: $0, author: $1, language: $2, format: $3) },
        holdings: { try await ScanAPI.holdings(title: $0, author: $1, isbn13: $2) },
        vocabulary: { try await BookAPI.vocabulary() },
        subgenres: { try await BookAPI.subgenres() },
        detectShelf: { try await ShelfAPI.detect(jpeg: $0) },
        shelfCovers: { try await ShelfAPI.covers(for: $0) },
        addDetectedBatch: { try await ShelfAPI.addBatch($0) },
        // Who posted a shared screenshot is kept as the wish's source.
        wish: { try await WishlistAPI.wish($0, origin: .scan, label: $0.recommendation?.recommenderName, sharedOn: $0.sharedOn) },
        sagaVolumes: { try await BookAPI.sagaVolumes(seriesId: $0, language: $1) },
        cataloguedSagaVolumes: { try await BookAPI.cataloguedSagaVolumes(seriesId: $0, language: $1, proposal: $2) },
        publicRating: { title, author, language, format in
            let book = Book(
                id: "review",
                title: title,
                authors: author.map { [$0] } ?? [],
                format: format,
                language: language,
                status: .toRead
            )
            return try await BookAPI.publicRating(of: book)
        }
    )
}

#if DEBUG
extension ScanClient {
    /// Recognises Dune whatever is sent, adds it, and accepts every write.
    static let preview = ScanClient(
        scan: { _ in .preview },
        lookUpLink: { _ in .preview },
        lookUpTitle: { _ in .preview },
        searchTitle: { _ in [] },
        add: { _ in .preview },
        update: { _, _ in .preview },
        rate: { _, stars in
            var book = Book.preview
            book.rating = stars
            return book
        },
        setFavorite: { _, favorite in
            var book = Book.preview
            book.favorite = favorite
            return book
        },
        recommend: { _, recommendation in
            var book = Book.preview
            book.recommendation = recommendation
            return book
        },
        awaitableFormats: { _, _ in [.audiobook] },
        wishableFormats: { _, _, _, _ in [.book, .audiobook] },
        vocabulary: { ([], []) },
        subgenres: { [] },
        detectShelf: { _ in ShelfImportFixtures.books },
        shelfCovers: { $0.map(\.coverURL) },
        addDetectedBatch: { $0.map { _ in .preview } },
        wish: { _ in Wish.previews[0] }
    )
}

extension ScannedBook {
    static let preview = ScannedBook(
        recognized: true, title: "Dune", authors: ["Frank Herbert"], genre: .scienceFiction
    )
}
#endif
