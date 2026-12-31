import SwiftUI

/// Closes the page and leaves its cover floating over the app.
struct PutAwayAction {
    let run: @MainActor () -> Void
}

extension EnvironmentValues {
    /// Set by the screen of a book page; nil where nothing holds the pages put
    /// away, and the bar then draws no button for it.
    @Entry var putAwayPage: PutAwayAction? = nil
}

/// « Réduire la fiche » in the bar of every book page, wearing the system's own
/// picture in picture symbol. First of the bar's trailing buttons. An iPad's
/// bar, which holds the tabs, has no room for it: the page's menu holds it
/// (`PutAwayMenuButton`).
struct PutAwayToolbarItem: ToolbarContent {
    /// On a glass of its own, left of the friend a page names in its bar.
    var standsApart = false
    @Environment(\.putAwayPage) private var putAway

    var body: some ToolbarContent {
        if let putAway, !Self.isInMenu {
            ToolbarItem(placement: standsApart ? .topBarTrailing : .primaryAction) {
                ToolbarIconButton(title: "Réduire la fiche", systemImage: Self.symbol, action: putAway.run)
                    .accessibilityIdentifier("book-put-away")
            }
            if standsApart { ToolbarSpacer(.fixed, placement: .topBarTrailing) }
        }
    }

    /// Whether the page's menu holds it rather than the bar.
    @MainActor static var isInMenu: Bool { UIDevice.current.userInterfaceIdiom == .pad }

    /// AVKit's `pictureInPictureButtonStartImage`, by its name.
    static let symbol = "pip.enter"
}

/// « Réduire la fiche » as the first line of a book page's menu, on an iPad.
struct PutAwayMenuButton: View {
    @Environment(\.putAwayPage) private var putAway

    var body: some View {
        if let putAway, PutAwayToolbarItem.isInMenu {
            Button("Réduire la fiche", systemImage: PutAwayToolbarItem.symbol, action: putAway.run)
                .accessibilityIdentifier("book-put-away")
        }
    }
}

#Preview {
    NavigationStack {
        Text(verbatim: "Dune")
            .toolbar {
                PutAwayToolbarItem()
                ToolbarItem(placement: .primaryAction) {
                    ToolbarIconButton(title: "Ajouter aux favoris", systemImage: "heart") {}
                }
                ToolbarItem(placement: .primaryAction) {
                    Menu("Plus d'actions", systemImage: "ellipsis") { PutAwayMenuButton() }
                }
            }
            .environment(\.putAwayPage, PutAwayAction {})
    }
}
