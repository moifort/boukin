import SwiftUI

/// An annex volume of a saga, connected: its page, and "Couverture" in the
/// "…", which picks the volume's cover for every reader of its edition.
struct AnnexVolumeScreen: View {
    let annex: AnnexVolume
    var coverClient: ReleaseCoverClient = .live
    let onAdd: (ReadingStatus, BookFormat, _ hidden: Bool) async -> Void

    @State private var choosesCover = false
    /// The cover picked here, drawn at once.
    @State private var drawnCover: URL?

    var body: some View {
        AnnexVolumePage(
            annex: annex,
            onChooseCover: { choosesCover = true },
            drawnCover: drawnCover,
            onAdd: onAdd
        )
        .editionCoverPicker(
            isPresented: $choosesCover,
            book: shown,
            client: coverClient,
            onChosen: { url in withAnimation(.smooth) { drawnCover = url } }
        )
    }

    private var shown: Book {
        var book = annex.book
        if let drawnCover { book.coverURL = drawnCover }
        return book
    }
}

#Preview("Smoke") {
    NavigationStack {
        AnnexVolumeScreen(
            annex: AnnexVolume(
                volume: Volume(number: nil, title: "Le Fils de l'aube", publishedIn: 2023, kind: .prequel),
                title: "Le Fils de l'aube",
                coverURL: nil,
                author: "Pierce Brown",
                format: .book
            ),
            coverClient: .preview
        ) { _, _, _ in }
    }
}
