import SwiftUI

/// The large plus in an iPad's bottom trailing corner, over every tab: the one
/// way to add a book, set apart from the pages the bar above opens. It is the
/// glass of the phone's own add entry, in its bar.
struct FloatingAddButton: View {
    /// Where the sheet it opens finds it, to grow out of it.
    var zoom: Namespace.ID?
    let action: () -> Void

    static let zoomID = "floating-add"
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
        .glassEffect(.regular.interactive(), in: .circle)
        .accessibilityLabel(Text("Ajouter un livre"))
        .accessibilityIdentifier("floating-add")
        .hoverEffect(.lift)
        .modifier(AddZoomSource(namespace: zoom))
    }
}

private struct AddZoomSource: ViewModifier {
    let namespace: Namespace.ID?

    func body(content: Content) -> some View {
        if let namespace {
            content.matchedTransitionSource(id: FloatingAddButton.zoomID, in: namespace) {
                $0.clipShape(.rect(cornerRadius: FloatingAddButton.side / 2))
            }
        } else {
            content
        }
    }
}

#Preview {
    HStack(spacing: 0) {
        ForEach([ColorScheme.light, .dark], id: \.self) { scheme in
            FloatingAddButton {}
                .padding(60)
                .background(Color(.systemGroupedBackground))
                .environment(\.colorScheme, scheme)
        }
    }
}
