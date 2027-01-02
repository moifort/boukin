import SwiftUI

/// A recording a hearted narrator lent their voice to, connected: its page,
/// and "Couverture" in the "…", which picks the recording's cover for every
/// reader of its edition.
struct NarratedRecordingScreen: View {
    let card: NewsCard
    let news: NarratorNews
    /// Read as the page draws: put away, it still follows what is wished.
    var wishes: () -> NewsWishes = { [] }
    var coverClient: ReleaseCoverClient = .live
    let onAction: (NewsAction) async -> Void

    @State private var choosesCover = false
    /// The author or narrator the hero's lines opened.
    @State private var openPerson: BookPerson?
    /// The cover picked here, drawn at once.
    @State private var drawnCover: URL?

    /// The page as it stands, for it to be put away and taken up again. Built
    /// anew: a copy of a view on screen keeps the surroundings it was read in,
    /// its way of closing among them.
    private var asItStands: Self {
        var page = Self(card: card, news: news, wishes: wishes, coverClient: coverClient, onAction: onAction)
        page._drawnCover = State(initialValue: drawnCover)
        return page
    }

    var body: some View {
        NarratedRecordingPage(
            card: card,
            news: news,
            isWished: wishes().contains(card.key),
            wishes: wishes(),
            onChooseCover: { choosesCover = true },
            drawnCover: drawnCover,
            onAction: onAction
        )
        .putsAway("recording-\(card.key)", cover: recording) { asItStands }
        .bookPersonDestinations($openPerson)
        .discoveryTips([.reportError])
        .editionCoverPicker(
            isPresented: $choosesCover,
            book: recording,
            client: coverClient,
            onChosen: { url in withAnimation(.smooth) { drawnCover = url } }
        )
    }

    /// The recording as its edition is kept: heard, in its language.
    private var recording: Book {
        var book = news.cover
        book.format = .audiobook
        if let drawnCover { book.coverURL = drawnCover }
        return book
    }
}

#Preview("Smoke") {
    NavigationStack {
        NarratedRecordingScreen(
            card: .released(.narrator(.preview, day: .now)),
            news: .preview,
            coverClient: .preview
        ) { _ in }
    }
}
