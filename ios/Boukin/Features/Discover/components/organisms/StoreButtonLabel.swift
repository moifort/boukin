import SwiftUI

/// What the button that orders a book says: "Précommander" while it is to
/// come, "Commander" once out, then its store — Audible's or Amazon's logo,
/// any other seller's name in the same words, "Précommander Lizzie". The
/// button gives the font. A long name shrinks the whole line rather than push
/// what stands beside the button off the edge.
struct StoreButtonLabel: View {
    let seller: UnownedBookStore.Seller
    var isUpcoming = true
    /// The room a logo takes: both marks at the width Audible's glyph takes at
    /// this height.
    var logo = CGSize(width: 26, height: 16)
    var spacing: CGFloat = 8

    var body: some View {
        switch seller {
        case .audible: withLogo("audible-logo")
        case .amazon: withLogo("amazon-logo")
        case let .named(name):
            Text(isUpcoming ? "Précommander \(name)" : "Commander \(name)")
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }

    private func withLogo(_ name: String) -> some View {
        HStack(spacing: spacing) {
            Text(isUpcoming ? "Précommander" : "Commander")
            ServiceLogo(name: name, width: logo.width, height: logo.height)
                .accessibilityHidden(true)
        }
        .lineLimit(1)
        .fixedSize()
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 16) {
        ForEach(
            [.audible, .amazon, .named("Lizzie"), .named("Au diable vauvert")] as [UnownedBookStore.Seller], id: \.self
        ) { seller in
            StoreButtonLabel(seller: seller)
        }
        StoreButtonLabel(seller: .named("Bragelonne"), isUpcoming: false)
    }
    .font(.headline)
    .padding()
}
