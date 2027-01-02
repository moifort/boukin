import SwiftUI

/// The large plus in an iPad's bottom trailing corner, over every tab: the one
/// way to add a book, set apart from the pages the bar above opens. Its glass
/// is drawn by `AddPanel`, which opens up from it.
struct FloatingAddButton: View {
    let action: () -> Void

    static let side: CGFloat = 68
    /// Off the page's trailing edge, as the rails are.
    static let margin: CGFloat = 20
    /// Over the home indicator.
    static let footMargin: CGFloat = 8
    /// What a page leaves free at its foot, so its last row scrolls clear of
    /// the button.
    static let clearance = side + footMargin

    var body: some View {
        Button(action: action) {
            Image(systemName: "plus")
                .font(.system(size: 30, weight: .medium))
                .foregroundStyle(.primary)
                .frame(width: Self.side, height: Self.side)
                .contentShape(.circle)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("Ajouter un livre"))
        .accessibilityIdentifier("floating-add")
    }
}

#Preview {
    FloatingAddButton {}
        .glassEffect(.regular.interactive(), in: .circle)
        .padding(60)
}
