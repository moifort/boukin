import SwiftUI

/// Says a book put forward comes from the reader's own wish list: the
/// bookmark of its lists, then "Liste d'envies". In the colour of the text
/// around it.
struct WishlistLine: View {
    let font: Font

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 5) {
            Image(systemName: "bookmark")
                .imageScale(.small)
                .accessibilityHidden(true)
            Text("Liste d'envies")
        }
        .font(font)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("wishlist-line")
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 12) {
        WishlistLine(font: .subheadline)
        WishlistLine(font: .caption)
    }
    .padding()
}
