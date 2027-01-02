import SwiftUI

/// An annex volume of a saga, connected: its page, and "Couverture" in the
/// "…", which picks the volume's cover for every reader of its edition.
struct AnnexVolumeScreen: View {
    let annex: AnnexVolume
    var coverClient: ReleaseCoverClient = .live
    var client: DiscoverClient = .live
    /// Says why it was refused, nil once it is in.
    let onAdd: (ReadingStatus, BookFormat, _ hidden: Bool) async -> String?

    @Environment(\.dismiss) private var dismiss
    @Environment(\.detailClosing) private var closing
    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    @State private var addFailed: String?
    /// The cover picked here, drawn at once.
    @State private var drawnCover: URL?
    /// The story told known here, and the key that forgets it.
    @State private var known: WayKnown?
    @State private var knownKey: String?
    @State private var refusals = 0

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private var asItStands: Self {
        var page = Self(annex: annex, coverClient: coverClient, client: client, onAdd: onAdd)
        page._drawnCover = State(initialValue: drawnCover)
        page._known = State(initialValue: known)
        page._knownKey = State(initialValue: knownKey)
        return page
    }

    var body: some View {
        AnnexVolumePage(
            annex: annex,
            onChooseCover: { choosesCover = true },
            drawnCover: drawnCover,
            known: known,
            refusals: refusals,
            onKnow: know,
            onForgetKnown: forgetKnown,
            onAdd: { status, format, hidden in
                let refusal = await onAdd(status, format, hidden)
                // Pushed, the saga's page closed it already and says a refusal;
                // taken up again over the app, it does both itself.
                guard closing.showsCloseButton else { return }
                if let refusal { addFailed = refusal } else { closing.close(dismiss) }
            }
        )
        .putsAway("annex-\(annex.author)-\(annex.id)", cover: shown) { asItStands }
        .bookPersonDestinations($openPerson)
        .discoveryTips([.reportError])
        .editionCoverPicker(
            isPresented: $choosesCover,
            book: shown,
            client: coverClient,
            onChosen: { url in withAnimation(.smooth) { drawnCover = url } }
        )
        .alert(
            "Ajout impossible",
            isPresented: .init(get: { addFailed != nil }, set: { if !$0 { addFailed = nil } })
        ) {
            Button("OK", role: .cancel) { addFailed = nil }
        } message: {
            Text(addFailed ?? "")
        }
    }

    /// Known already, read or seen on screen: no book of it kept, the page
    /// staying open to take it back.
    private func know(_ knownAs: KnownAs) async {
        do {
            knownKey = try await client.tellKnown(KnownStory(shown), knownAs)
            withAnimation(.snappy) { known = knownAs.how }
        } catch {
            refused(error)
        }
    }

    private func forgetKnown() async {
        do {
            if let knownKey { try await client.forgetKnown(knownKey) }
            knownKey = nil
            withAnimation(.snappy) { known = nil }
        } catch {
            refused(error)
        }
    }

    private func refused(_ error: Error) {
        guard !isCancellation(error) else { return }
        refusals += 1
        addFailed = reportError(error)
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
            coverClient: .preview,
            client: .preview
        ) { _, _, _ in nil }
    }
}
