import SwiftUI

/// « Taille des grilles », connected: the choice kept on the iPhone, which the
/// app's root hands to every grid, and the reader's latest books to show it on.
struct CoverGridSizeScreen: View {
    var client: LibraryClient = .live

    @AppStorage(CoverGridSize.storageKey) private var size = CoverGridSize.standard
    @State private var books: [Book] = []

    var body: some View {
        CoverGridSizePage(size: size, books: books) { size = $0 }
            .task {
                guard books.isEmpty else { return }
                // Unread, the preview keeps its blank covers: the choice works without them.
                books = (try? await client.shelf(ShelfQuery(), CoverGridSizePage.previewCount, nil).books) ?? []
            }
    }
}

#if DEBUG
#Preview {
    NavigationStack { CoverGridSizeScreen(client: .preview) }
}
#endif
