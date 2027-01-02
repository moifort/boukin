import SwiftUI

/// A cover's foot in a mosaic: one short mark in white on a blur of the cover,
/// fading up into it. The library draws its stars, progress or heart there; the
/// pile and the wishlist, a line of text. One look for the three lists.
///
/// The blur is computed once (`CoverEffect.foot`), never a live material: a
/// grid of small covers draws a hundred feet at once.
struct CoverFoot<Content: View>: View {
    let book: Book
    /// Over a cover set aside: in black and white, and dimmed as much.
    var isGreyed = false
    @ViewBuilder let content: Content

    var body: some View {
        content
            .foregroundStyle(.white)
            .shadow(color: .black.opacity(0.45), radius: 2)
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 2)
            .padding(.top, 10)
            .padding(.bottom, 4)
            .background(alignment: .bottom) {
                blur
                    .saturation(isGreyed ? 0 : 1)
                    .colorMultiply(Color(white: isGreyed ? 1 - PosterLabel.setAsideDimming : 1))
            }
            // Dark in both schemes: the mark is white, over the cover.
            .environment(\.colorScheme, .dark)
    }

    @ViewBuilder private var blur: some View {
        if let url = book.coverURL {
            // Computed already, a plain image: a loader per cover, with its
            // state and its task, costs more to scroll than the blur saved.
            if let image = CoverImages.cached(url, effect: .foot) {
                Image(uiImage: image).resizable()
            } else {
                CoverEffectImage(url: url, effect: .foot) { ground }
            }
        } else {
            ground
        }
    }

    /// The typeset stand-in has no photo to blur: its own ground, over its print.
    private var ground: some View {
        LinearGradient(colors: [book.coverTintDeep.opacity(0), book.coverTintDeep], startPoint: .top, endPoint: .center)
    }
}

extension CoverFoot where Content == CoverFootText {
    /// A line of text at the cover's foot.
    init(book: Book, isGreyed: Bool = false, text: String) {
        self.init(book: book, isGreyed: isGreyed) { CoverFootText(text: text) }
    }
}

/// The text of a cover's foot: small, on one line, shrunk a little rather than
/// cut, and grown with the reader's text size and the grid's covers.
struct CoverFootText: View {
    let text: String

    @ScaledMetric(relativeTo: .caption2) private var size: CGFloat = 10
    @Environment(\.coverGridSize) private var gridSize
    @Environment(\.horizontalSizeClass) private var sizeClass

    /// Already large on a wide screen's covers: the reader's text size then
    /// raises it to what they read, never past it.
    private var fontSize: CGFloat {
        sizeClass == .regular ? max(size, 10 * gridSize.footScale(isWide: true)) : size * gridSize.footScale(isWide: false)
    }

    var body: some View {
        Text(text)
            .font(.system(size: fontSize, weight: .semibold))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
    }
}

#if DEBUG
#Preview {
    HStack(spacing: 6) {
        ForEach(Array(zip(ReadingYear.preview[0].books, ["68%", "Sortie 12 mars", "Audible"])), id: \.1) { book, text in
            BookCover(book: book, width: 70, showsAudioTag: false, cornerRadius: 4)
                .overlay(alignment: .bottom) { CoverFoot(book: book, text: text) }
                .clipShape(.rect(cornerRadius: 4))
        }
    }
    .padding()
}
#endif
