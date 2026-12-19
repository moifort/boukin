import SwiftUI

/// What readers make of a book: its average out of five and how many rated it.
struct CommunityRating: Hashable, Codable, Sendable {
    let stars: Double
    let count: Int

    /// "498", "3k", "90k", "1,2M": how many rated it, at a glance.
    var countLabel: String {
        switch count {
        case ..<1000: "\(count)"
        case ..<1_000_000: "\(count / 1000)k"
        default: "\((Double(count) / 1_000_000).formatted(.number.precision(.fractionLength(0...1))))M"
        }
    }
}

/// "★★★★☆ 4,8 (3k)": the stars as a row draws them, in the text's colour,
/// then the average and the count, as a store shows them.
struct CommunityRatingLine: View {
    let rating: CommunityRating

    var body: some View {
        HStack(alignment: .center, spacing: 5) {
            RatingStars(rating: (rating.stars * 2).rounded() / 2, font: .caption2, monochrome: true)
            Text(verbatim: "\(rating.stars.formatted(.number.precision(.fractionLength(1)))) (\(rating.countLabel))")
                .font(.caption)
                .monospacedDigit()
        }
        .foregroundStyle(Color.primary.opacity(0.75))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Note des lecteurs : \(rating.stars.starsText) sur 5, \(rating.count) notes"))
        .accessibilityIdentifier("book-community-rating")
    }
}

extension EnvironmentValues {
    /// Where a hero asks what readers make of a book its record does not
    /// rate yet. Nil in previews: the line is then drawn from the book alone.
    @Entry var communityRatingSource: CommunityRatingSource? = nil
}

/// Asks the server what readers make of a book, once its page is open.
/// Wrapped so the environment can tell it unchanged.
struct CommunityRatingSource: Equatable, Sendable {
    let rate: @Sendable (Book) async -> CommunityRating?

    func callAsFunction(_ book: Book) async -> CommunityRating? { await rate(book) }

    static func == (_: Self, _: Self) -> Bool { true }

    /// Any book, named by its title, first author and language: a wish, a
    /// suggestion, a friend's book, a scan being checked.
    static let named = CommunityRatingSource { book in
        try? await BookAPI.publicRating(of: book)
    }

    /// A book of the reader's library: the rating found is written on it.
    static let owned = CommunityRatingSource { book in
        try? await BookAPI.publicRating(bookId: book.id)
    }
}

extension Book {
    /// The rating drawn on the hero. The showcase lends one to every book
    /// out, so its captures show the line.
    var shownCommunityRating: CommunityRating? {
        if let communityRating { return communityRating }
        #if DEBUG
        if Showcase.isOn {
            let seed = title.unicodeScalars.reduce(0) { $0 + Int($1.value) } % 7
            return CommunityRating(stars: 4.1 + Double(seed) / 10, count: [498, 3_412, 27_904, 90_102, 1_284, 151_377, 6_023][seed])
        }
        #endif
        return nil
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 8) {
        CommunityRatingLine(rating: CommunityRating(stars: 4.8, count: 498))
        CommunityRatingLine(rating: CommunityRating(stars: 4.3, count: 3_412))
        CommunityRatingLine(rating: CommunityRating(stars: 4.7, count: 90_102))
    }
    .padding()
}
