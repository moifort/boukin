import SwiftUI

/// What a cover's foot says in the mosaic: how far a book under way has got,
/// "60%", even one read before and rated; else a white heart for a favourite,
/// else its stars. Nothing on a book not rated yet, nor on one under way whose
/// progress nobody knows: never a "0%" that is not true.
enum LibraryMosaicFoot: Equatable {
    case progress(String)
    case favorite(inherited: Bool)
    case stars(Double, inherited: Bool)

    init?(_ book: Book) {
        if let progress = book.progressUnderWayLabel { self = .progress(progress) }
        else if book.status == .reading { return nil }
        else if let opinion = book.shownOpinion {
            switch opinion {
            case let .favorite(inherited): self = .favorite(inherited: inherited)
            case let .stars(rating, inherited): self = .stars(rating, inherited: inherited)
            }
        }
        else { return nil }
    }

    /// The same said aloud, after the title the cover's button is read by.
    var spoken: Text {
        switch self {
        case let .progress(label): Text(verbatim: label)
        case .favorite(inherited: false): Text("Coup de cœur")
        case .favorite(inherited: true): Text("Coup de cœur de la série")
        case let .stars(rating, inherited: false): Text("Note : \(rating.starsText) sur \(5)")
        case let .stars(rating, inherited: true): Text("Note de la série : \(rating.starsText) sur \(5)")
        }
    }
}

/// A cover's foot: its progress, heart or stars, in white on a blur of the cover.
/// Shared by « Livres » and the enlarged year of the statistics.
struct MosaicRating: View {
    let book: Book
    /// Over a cover drawn in black and white.
    var isGreyed = false

    var body: some View {
        if let foot = LibraryMosaicFoot(book) {
            CoverFoot(book: book, isGreyed: isGreyed) { MosaicFootMark(foot: foot) }
                // Five stars must hold across the cover, whatever its size.
                .dynamicTypeSize(...DynamicTypeSize.large)
        }
    }
}

/// The five stars as one image, drawn once per rating and size: laid out star by
/// star under every cover, they were half of what scrolling a mosaic cost.
@MainActor private enum MosaicStars {
    private struct Key: Hashable {
        let rating: Double
        let size: CGFloat
        let scale: CGFloat
        let weight: LegibilityWeight?
    }

    private static var drawn: [Key: UIImage] = [:]

    static func image(rating: Double, size: CGFloat, scale: CGFloat, weight: LegibilityWeight?) -> UIImage? {
        // Drawn to the half star, as `StarSymbol` reads a rating: a handful of images.
        let rating = (rating * 2).rounded(.down) / 2
        let key = Key(rating: rating, size: size, scale: scale, weight: weight)
        if let image = drawn[key] { return image }
        let renderer = ImageRenderer(
            content: RatingStars(rating: rating, font: .system(size: size), monochrome: true)
                .foregroundStyle(.white)
                .environment(\.legibilityWeight, weight)
        )
        renderer.scale = scale
        let image = renderer.uiImage
        drawn[key] = image
        return image
    }
}

private struct MosaicFootMark: View {
    let foot: LibraryMosaicFoot

    @ScaledMetric(relativeTo: .caption2) private var textSize: CGFloat = 10
    @Environment(\.coverGridSize) private var gridSize
    @Environment(\.displayScale) private var displayScale
    @Environment(\.legibilityWeight) private var legibilityWeight
    @Environment(\.horizontalSizeClass) private var sizeClass
    /// Grown with the covers, so the stars keep their share of the width.
    private var size: CGFloat { textSize * gridSize.footScale(isWide: sizeClass == .regular) }

    var body: some View {
        switch foot {
        case let .progress(label):
            Text(label)
                .font(.system(size: size, weight: .semibold))
                .monospacedDigit()
        case let .favorite(inherited):
            Image(systemName: "heart.fill")
                .font(.system(size: size))
                .opacity(inherited ? RatingStars.inheritedOpacity : 1)
                .accessibilityLabel(foot.spoken)
        case let .stars(rating, inherited):
            if let image = MosaicStars.image(rating: rating, size: size * 0.8, scale: displayScale, weight: legibilityWeight) {
                Image(uiImage: image)
                    .opacity(inherited ? RatingStars.inheritedOpacity : 1)
                    .accessibilityLabel(foot.spoken)
            } else {
                RatingStars(rating: rating, font: .system(size: size * 0.8), inherited: inherited, monochrome: true)
            }
        }
    }
}

#Preview {
    HStack(spacing: 4) {
        ForEach(ReadingYear.preview[0].books.prefix(4)) { book in
            BookCover(book: book, width: 70, showsAudioTag: false, cornerRadius: 4)
                .overlay(alignment: .bottom) { MosaicRating(book: book) }
        }
    }
    .padding()
}
