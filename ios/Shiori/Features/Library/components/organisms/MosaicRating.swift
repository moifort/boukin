import SwiftUI

/// What a cover's foot says in the mosaic: how far a book under way has got,
/// "60%", even one read before and rated; else a white heart for a favourite,
/// else its stars. Nothing on a book not rated yet, nor on one under way whose
/// progress nobody knows: never a "0%" that is not true.
enum LibraryMosaicFoot: Equatable {
    case progress(String)
    case favorite
    case stars(Double)

    init?(_ book: Book) {
        if let progress = book.progressUnderWayLabel { self = .progress(progress) }
        else if book.status == .reading { return nil }
        else if book.favorite { self = .favorite }
        else if let rating = book.shownRating { self = .stars(rating) }
        else { return nil }
    }

    /// The same said aloud, after the title the cover's button is read by.
    var spoken: Text {
        switch self {
        case let .progress(label): Text(verbatim: label)
        case .favorite: Text("Coup de cœur")
        case let .stars(rating): Text("Note : \(rating.starsText) sur \(5)")
        }
    }
}

/// A cover's foot: its progress, heart or stars, in white on a blur of the cover.
/// Shared by « Livres » and the enlarged year of the statistics.
struct MosaicRating: View {
    let book: Book

    var body: some View {
        if let foot = LibraryMosaicFoot(book) {
            CoverFoot { MosaicFootMark(foot: foot) }
                // Five stars must hold across the cover, whatever its size.
                .dynamicTypeSize(...DynamicTypeSize.large)
        }
    }
}

private struct MosaicFootMark: View {
    let foot: LibraryMosaicFoot

    @ScaledMetric(relativeTo: .caption2) private var textSize: CGFloat = 10
    @Environment(\.coverGridSize) private var gridSize
    /// Grown with the covers, so the stars keep their share of the width.
    private var size: CGFloat { textSize * gridSize.footScale }

    var body: some View {
        switch foot {
        case let .progress(label):
            Text(label)
                .font(.system(size: size, weight: .semibold))
                .monospacedDigit()
        case .favorite:
            Image(systemName: "heart.fill")
                .font(.system(size: size))
                .accessibilityLabel(Text("Coup de cœur"))
        case let .stars(rating):
            RatingStars(rating: rating, font: .system(size: size * 0.8), monochrome: true)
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
