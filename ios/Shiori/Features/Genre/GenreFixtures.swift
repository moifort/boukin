import Foundation

extension GenreContent {
    private static func waiting(_ id: String, _ title: String, _ author: String, genre: BookGenre, days: Double) -> Book {
        var book = Book(id: id, title: title, authors: [author], genre: genre, status: .toRead)
        book.shelvedAt = .now.addingTimeInterval(-days * 86400)
        return book
    }

    /// A genre with everything: books on the pile, prizes, a chart.
    static let preview = GenreContent(
        pile: [
            waiting("hyperion", "Hypérion", "Dan Simmons", genre: .scienceFiction, days: 1),
            waiting("ubik", "Ubik", "Philip K. Dick", genre: .scienceFiction, days: 3),
        ],
        offers: GenreOffers(winners: [.preview], popular: AcclaimedBook.previews)
    )

    /// A genre none of the reader's books is in, and no award crowns.
    static let popularOnly = GenreContent(offers: GenreOffers(popular: AcclaimedBook.previews))

    /// A genre no store chart answers for.
    static let pileOnly = GenreContent(
        pile: [waiting("fleurs-du-mal", "Les Fleurs du mal", "Charles Baudelaire", genre: .poetry, days: 1)],
        offers: GenreOffers()
    )
}
