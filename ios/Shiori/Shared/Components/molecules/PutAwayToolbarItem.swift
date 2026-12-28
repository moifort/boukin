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
/// picture in picture symbol. First of the bar's trailing buttons.
struct PutAwayToolbarItem: ToolbarContent {
    /// On a glass of its own, left of the friend a page names in its bar.
    var standsApart = false
    @Environment(\.putAwayPage) private var putAway

    var body: some ToolbarContent {
        if let putAway {
            ToolbarItem(placement: standsApart ? .topBarTrailing : .primaryAction) {
                ToolbarIconButton(title: "Réduire la fiche", systemImage: Self.symbol, action: putAway.run)
                    .accessibilityIdentifier("book-put-away")
            }
            if standsApart { ToolbarSpacer(.fixed, placement: .topBarTrailing) }
        }
    }

    /// AVKit's `pictureInPictureButtonStartImage`, by its name.
    static let symbol = "pip.enter"
}

#Preview {
    NavigationStack {
        Text(verbatim: "Dune")
            .toolbar {
                PutAwayToolbarItem()
                ToolbarItem(placement: .primaryAction) {
                    ToolbarIconButton(title: "Ajouter aux favoris", systemImage: "heart") {}
                }
            }
            .environment(\.putAwayPage, PutAwayAction {})
    }
}
