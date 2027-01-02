import SwiftUI

/// « Taille des grilles », connected: the choice kept on the iPhone, which the
/// app's root hands to every grid, and the reader's latest books to show it on.
struct CoverGridSizeScreen: View {
    var client: LibraryClient = .live

    @AppStorage(CoverGridSize.storageKey) private var kept = CoverGridSize.standard
    /// The notch the slider stands on, kept once it rests: every grid of the
    /// app redraws at a new size, which would fall in the middle of the
    /// preview's animation.
    @State private var picked: CoverGridSize?
    @State private var books: [Book] = []
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        CoverGridSizePage(size: picked ?? kept, books: books) { picked = $0 }
            .task(id: picked) {
                guard picked != nil else { return }
                try? await Task.sleep(for: .seconds(0.6))
                guard !Task.isCancelled else { return }
                keep()
            }
            .onDisappear(perform: keep)
            // Left for another app, or closed there, before the slider rested.
            .onChange(of: scenePhase) { if scenePhase != .active { keep() } }
            .task {
                guard books.isEmpty else { return }
                // Unread, the preview keeps its blank covers: the choice works without them.
                books = (try? await client.shelf(ShelfQuery(), CoverGridSizePage.previewCount, nil).books) ?? []
            }
    }

    private func keep() {
        guard let picked else { return }
        if picked != kept { kept = picked }
        self.picked = nil
    }
}

#if DEBUG
#Preview {
    NavigationStack { CoverGridSizeScreen(client: .preview) }
}
#endif
