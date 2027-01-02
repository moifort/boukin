import SwiftUI

extension View {
    /// A page that names itself in its own content: its `navigationTitle` stays
    /// for VoiceOver and the Back button, and the bar draws none.
    ///
    /// A phone's bar is given an empty middle. An iPad holds its tabs there: the
    /// empty item would be sent to a second row, a blank band over the page, so
    /// the title is removed instead.
    func blankBarTitle() -> some View {
        modifier(BlankBarTitle())
    }
}

private struct BlankBarTitle: ViewModifier {
    @Environment(\.horizontalSizeClass) private var sizeClass

    func body(content: Content) -> some View {
        content
            .toolbar(removing: sizeClass == .regular ? .title : nil)
            .toolbar {
                if sizeClass != .regular {
                    ToolbarItem(placement: .principal) { Text(verbatim: "").accessibilityHidden(true) }
                }
            }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        Text(verbatim: "Page")
            .navigationTitle(Text(verbatim: "Accueil"))
            .navigationBarTitleDisplayMode(.inline)
            .blankBarTitle()
    }
}
#endif
