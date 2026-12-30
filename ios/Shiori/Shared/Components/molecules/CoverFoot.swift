import SwiftUI

/// A cover's foot in a mosaic: one short mark in white on a blur of the cover,
/// fading up into it. The library draws its stars, progress or heart there; the
/// pile and the wishlist, a line of text. One look for the three lists.
struct CoverFoot<Content: View>: View {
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
                Rectangle()
                    .fill(.ultraThinMaterial)
                    .mask(LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .center))
            }
            // Dark in both schemes: the mark is white, over the cover.
            .environment(\.colorScheme, .dark)
    }
}

extension CoverFoot where Content == CoverFootText {
    /// A line of text at the cover's foot.
    init(text: String) {
        self.init { CoverFootText(text: text) }
    }
}

/// The text of a cover's foot: small, on one line, shrunk a little rather than
/// cut, and grown with the reader's text size and the grid's covers.
struct CoverFootText: View {
    let text: String

    @ScaledMetric(relativeTo: .caption2) private var size: CGFloat = 10
    @Environment(\.coverGridSize) private var gridSize

    var body: some View {
        Text(text)
            .font(.system(size: size * gridSize.footScale, weight: .semibold))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
    }
}

#if DEBUG
#Preview {
    HStack(spacing: 6) {
        ForEach(["68%", "Sortie 12 mars", "Audible"], id: \.self) { text in
            RoundedRectangle(cornerRadius: 4)
                .fill(.orange.gradient)
                .frame(width: 70, height: 105)
                .overlay(alignment: .bottom) { CoverFoot(text: text) }
                .clipShape(.rect(cornerRadius: 4))
        }
    }
    .padding()
}
#endif
