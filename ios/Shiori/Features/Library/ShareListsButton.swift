import SwiftUI

/// "Partager" in the bar of a list's own page, connected: opens the share
/// sheet on that list, the others a swipe away.
struct ShareListsButton: View {
    let list: ShareList
    var client: ShareListsClient = .live

    @State private var isSharing = false

    var body: some View {
        Button("Partager", systemImage: "square.and.arrow.up") { isSharing = true }
            .labelStyle(.iconOnly)
            .accessibilityIdentifier("share-lists")
            .sheet(isPresented: $isSharing) { ShareListsScreen(opening: list, client: client) }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        Color.clear
            .navigationTitle("Liste d'envies")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    ShareListsButton(list: .wishlist, client: ShareListsClient(library: .preview, wishlist: .preview))
                }
            }
    }
}
#endif
