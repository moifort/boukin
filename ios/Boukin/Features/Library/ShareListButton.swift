import SwiftUI

/// "Partager" in the bar of a list's own page, connected: opens the share
/// sheet of that list.
struct ShareListButton: View {
    let list: ShareList
    var client: ShareListClient = .live

    @State private var isSharing = false

    var body: some View {
        Button("Partager", systemImage: "square.and.arrow.up") { isSharing = true }
            .labelStyle(.iconOnly)
            .accessibilityIdentifier("share-lists")
            .sheet(isPresented: $isSharing) { ShareListScreen(list: list, client: client) }
    }
}

#if DEBUG
#Preview {
    NavigationStack {
        Color.clear
            .navigationTitle("Liste d'envies")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    ShareListButton(list: .wishlist, client: ShareListClient(library: .preview, wishlist: .preview))
                }
            }
    }
}
#endif
