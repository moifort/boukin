import SwiftUI

/// What readers make of a book: its average out of five and how many rated it.
struct CommunityRating: Hashable, Codable, Sendable {
    let stars: Double
    let count: Int
    /// Whose readers rated it. Nil when the rating did not record it.
    var source: Source?

    enum Source: String, Hashable, Codable, Sendable {
        case goodreads, amazon, audible

        /// Its name, the same in every language.
        var name: String {
            switch self {
            case .goodreads: "Goodreads"
            case .amazon: "Amazon"
            case .audible: "Audible"
            }
        }
    }

    /// "498", "3k", "90k", "1,2M": how many rated it, at a glance.
    var countLabel: String {
        switch count {
        case ..<1000: "\(count)"
        case ..<1_000_000: "\(count / 1000)k"
        default: "\((Double(count) / 1_000_000).formatted(.number.precision(.fractionLength(0...1))))M"
        }
    }
}

/// "★★★★☆ 4,8 (3k)": the logo of whose readers rated it, the stars as a row
/// draws them, in the text's colour, then the average and the count, as a store
/// shows them. No logo when the source is unknown.
struct CommunityRatingLine: View {
    let rating: CommunityRating

    /// The square's side, growing with the text beside it. Scaled whole: a
    /// metric is rounded to the pixel, too coarse for a factor near one.
    @ScaledMetric(relativeTo: .caption) private var side: CGFloat = 14

    var body: some View {
        HStack(alignment: .center, spacing: 5) {
            if let source = rating.source { logo(of: source) }
            RatingStars(rating: (rating.stars * 2).rounded() / 2, font: .caption2, monochrome: true)
            Text(verbatim: "\(rating.stars.formatted(.number.precision(.fractionLength(1)))) (\(rating.countLabel))")
                .font(.caption)
                .monospacedDigit()
        }
        .foregroundStyle(Color.primary.opacity(0.75))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Note des lecteurs : \(rating.stars.starsText) sur 5, \(rating.count) notes"))
        .accessibilityValue(Text(verbatim: rating.source?.name ?? ""))
        .accessibilityIdentifier("book-community-rating")
    }

    @ViewBuilder
    private func logo(of source: CommunityRating.Source) -> some View {
        let point = side / 14
        switch source {
        case .goodreads: ServiceLogo(name: "goodreads-badge", width: side, height: side)
        case .audible: ServiceLogo(name: "audible-logo", width: 15 * point, height: 10 * point)
        // The smile alone: low, as under its own name.
        case .amazon: ServiceLogo(name: "amazon-logo", width: 15 * point, height: 5 * point).offset(y: 1.5 * point)
        }
    }
}

/// The readers' line of a book shown outside its page — a discovery's card —
/// asked of the server once drawn, as the page asks it. A stack even while
/// empty, so its task starts; it takes no room in a stack without spacing.
struct LookedUpCommunityRatingLine: View {
    let book: Book
    var topPadding: CGFloat = 4

    @Environment(\.communityRatingSource) private var communityRatingSource
    @State private var lookedUp: CommunityRating?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let rating = book.shownCommunityRating ?? lookedUp {
                CommunityRatingLine(rating: rating)
                    .padding(.top, topPadding)
                    .transition(.opacity)
            }
        }
        .task(id: CommunityRatingAsk(book: book)) {
            guard book.shownCommunityRating == nil, let communityRatingSource else { return }
            lookedUp = nil
            let rating = await communityRatingSource(book)
            guard !Task.isCancelled else { return }
            withAnimation(.smooth) { lookedUp = rating }
        }
    }
}

/// What names a book for its rating: another title, author or language is
/// another question.
struct CommunityRatingAsk: Hashable {
    let id: String
    let title: String
    let author: String?
    let language: BookLanguage?
    let format: BookFormat

    init(book: Book) {
        id = book.id
        title = book.title
        author = book.authors.first
        language = book.language
        format = book.format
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
}

extension Book {
    /// The rating drawn on the hero. The showcase lends one to every book
    /// out, so its captures show the line.
    var shownCommunityRating: CommunityRating? {
        if let communityRating { return communityRating }
        #if DEBUG
        if Showcase.isOn {
            let seed = title.unicodeScalars.reduce(0) { $0 + Int($1.value) } % 7
            return CommunityRating(stars: 4.1 + Double(seed) / 10, count: [498, 3_412, 27_904, 90_102, 1_284, 151_377, 6_023][seed], source: format == .audiobook ? .audible : .goodreads)
        }
        #endif
        return nil
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 8) {
        CommunityRatingLine(rating: CommunityRating(stars: 4.8, count: 498, source: .goodreads))
        CommunityRatingLine(rating: CommunityRating(stars: 4.3, count: 3_412, source: .amazon))
        CommunityRatingLine(rating: CommunityRating(stars: 4.7, count: 90_102, source: .audible))
        CommunityRatingLine(rating: CommunityRating(stars: 4.2, count: 850))
    }
    .padding()
}
