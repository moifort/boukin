import SwiftUI

/// Stars as a row draws them, half stars included. Inherited ones — a saga's
/// rating lent to a volume the reader left unrated — are drawn with opacity so
/// a judgement given is told from one lent at a glance, on glass and covers as
/// on rows. Monochrome ones take the text's colour, for a button or cover that
/// keeps to one colour.
struct RatingStars: View {
    let rating: Double
    var total: Int = 5
    var font: Font = .caption2
    var inherited: Bool = false
    /// In the text's colour rather than yellow: the book hero's button.
    var monochrome: Bool = false

    /// Opacity shared by every inherited mark (stars or heart) across covers,
    /// rows and heroes so a saga's lent verdict reads clearly yet apart from
    /// the book's own.
    static let inheritedOpacity: Double = 0.5

    private var filled: AnyShapeStyle {
        AnyShapeStyle(.primary)
    }

    private var empty: AnyShapeStyle {
        monochrome ? AnyShapeStyle(.primary.opacity(0.35)) : AnyShapeStyle(.gray.opacity(0.3))
    }

    var body: some View {
        HStack(spacing: 1) {
            ForEach(1...total, id: \.self) { star in
                let symbol = StarSymbol(star: star, rating: rating)
                Image(systemName: symbol.name)
                    .foregroundStyle(symbol == .empty ? empty : filled)
                    .font(font)
            }
        }
        .opacity(inherited ? Self.inheritedOpacity : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
            inherited
                ? Text("Note de la série : \(rating.starsText) sur \(total)")
                : Text("Note : \(rating.starsText) sur \(total)")
        )
    }
}

/// How one star of a row is drawn for a rating: full, half, or empty.
enum StarSymbol: Equatable {
    case full, half, empty

    init(star: Int, rating: Double) {
        if Double(star) <= rating {
            self = .full
        } else if Double(star) - 0.5 <= rating {
            self = .half
        } else {
            self = .empty
        }
    }

    var name: String {
        switch self {
        case .full: "star.fill"
        case .half: "star.leadinghalf.filled"
        case .empty: "star"
        }
    }
}

extension Double {
    /// A rating as a reader reads it: "4", "3,5" — no trailing zero.
    var starsText: String {
        formatted(.number.precision(.fractionLength(0...1)))
    }
}

#Preview("Inherited") {
    RatingStars(rating: 4, inherited: true)
}

#Preview("None") {
    RatingStars(rating: 0)
}

#Preview("3 of 5") {
    RatingStars(rating: 3)
}

#Preview("3.5 of 5") {
    RatingStars(rating: 3.5)
}

#Preview("Monochrome") {
    RatingStars(rating: 3.5, font: .footnote, monochrome: true)
}

#Preview("5 of 5") {
    RatingStars(rating: 5)
}
