import SwiftUI

/// Everything a suggestion's page can ask for.
enum SuggestionAction {
    case close
    /// One of the reader's own books it was drawn from.
    case openReference(SuggestionReference)
    /// Another cover picked for it, for every reader.
    case chooseCover
    /// The saga's screen, from the name over its row.
    case openSaga
    /// A volume of its saga the reader holds.
    case openSagaVolume(Book)
    /// A volume of its saga the reader lacks.
    case openSagaLacking(DiscoveredVolume)
}

/// A suggestion's page, in the reader's own book page's grammar: the hero over
/// the cover's colours — where its edition stands on the detail line, the
/// white "Ajouter" and the home hero's closed eye under it — then why it was chosen, as a card over the colours of the
/// reader's books it draws on, the summary once written, and the facts as
/// tiles. "+ Ajouter" adds, wishes for or awaits it, one action at a time;
/// the eye turns it down, black and white, and the page closes unless it is
/// taken back in time. It stays open on any other choice, which the same
/// button takes back.
struct SuggestionPage: View {
    let suggestion: Suggestion
    /// The suggestion once described, as a book's page draws it.
    let shown: Book
    /// Where it is ordered, as its description left it; nil draws no store.
    let storeURL: URL?
    let isDescribing: Bool
    /// Its saga's volumes, this book in its place; empty draws no row.
    var sagaVolumes: [SeriesStripItem] = []
    /// The saga's catalogue is being built: covers wait in the row.
    var isCataloguingSaga = false
    /// The cover ringed in the saga's row.
    var sagaCurrentId = ""
    /// False when the page is pushed: Back closes it, not a Close button.
    var showsClose = true
    let choices: DiscoveryChoices
    /// A sheet of the screen's over the page: the eye's fill waits.
    var isCovered = false
    /// Asks the server, and says whether it took the choice.
    let onChoice: (Suggestion, DiscoveryChoice) async -> Bool
    let onAction: (SuggestionAction) async -> Void

    @State private var isReporting = false
    @Environment(\.horizontalSizeClass) private var sizeClass

    /// Why the book was chosen stands beside it on an iPad, under it elsewhere.
    private var standsBeside: Bool { TabSelection.standAtTop(in: sizeClass) }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                hero
                VStack(alignment: .leading, spacing: 28) {
                    if !standsBeside { reasonCard }
                    synopsis
                    saga
                    facts
                }
                .padding(.horizontal, 20)
                .padding(.top, 4)
                .padding(.bottom, 32)
            }
        }
        // The bar's buttons float over the page as it scrolls, as on a book's.
        .heroBarEdge()
        .background(Color(.systemGroupedBackground))
        .generatingPill(isDescribing)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if showsClose {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel) { act(.close) }
                }
            }
            PutAwayToolbarItem()
            ToolbarItem(placement: .primaryAction) {
                UnownedBookActionsMenu(
                    onChooseCover: { act(.chooseCover) },
                    report: DataReportSubject(book: shown, place: .discovery),
                    onReporting: { isReporting = $0 }
                )
            }
        }
    }

    private func act(_ action: SuggestionAction) {
        Task { await onAction(action) }
    }

    private var reasonCard: some View {
        SuggestionReasonCard(reason: suggestion.reason, references: suggestion.references) {
            act(.openReference($0))
        }
    }

    // MARK: - Hero

    private var hero: some View {
        BookHero(
            book: shown,
            state: state,
            stateTag: suggestion.watched && suggestion.state == .unannounced ? String(localized: "Pas annoncé") : nil,
            showsLength: false,
            status: choices.isTurnedDown(suggestion) ? .notInterested : nil,
            isSetAside: choices.isTurnedDown(suggestion),
            aside: standsBeside ? AnyView(reasonCard) : nil
        ) {
            HStack(spacing: 12) {
                DiscoveryButtons(
                    item: suggestion, choices: choices, onChoice: onChoice, look: .full,
                    // Not taken back in time: the page closes on its own.
                    hiding: .init(isShown: !isCovered && !isReporting, leavesOnNextAction: false) { act(.close) }
                )
            }
            .controlSize(.large)
        }
    }

    /// Said on the detail line: when an edition announced comes out, or where
    /// it stands once a reader awaited it and it was looked up.
    private var state: BookState? {
        if suggestion.state == .announced, let date = suggestion.date, ReleaseDateText.isUpcoming(date) {
            return .release(date)
        }
        // Nothing announced is a tag, beside the format's.
        if !suggestion.watched || suggestion.state == .unannounced { return nil }
        return BookState(text: suggestion.stateLine, tint: suggestion.stateTint)
    }

    // MARK: - Blocks

    /// Its saga, as a book's page draws its own: this book ringed in its
    /// place, the volumes opening their pages, the name the saga's screen.
    @ViewBuilder private var saga: some View {
        if let name = shown.series?.name, !sagaVolumes.isEmpty || isCataloguingSaga {
            SeriesVolumesRow(
                name: name,
                volumes: sagaVolumes,
                currentId: sagaCurrentId,
                onOpenSeries: { act(.openSaga) },
                onOpenVolume: { act(.openSagaVolume($0)) },
                onOpenLacking: { act(.openSagaLacking($0)) },
                isCataloguing: isCataloguingSaga
            )
        }
    }

    /// The summary once the model wrote it; nothing while it writes, the bar
    /// saying so.
    @ViewBuilder private var synopsis: some View {
        if !isDescribing, let synopsis = shown.synopsis, !synopsis.isEmpty {
            BookSynopsisBlock(synopsis: synopsis)
        }
    }

    /// What the book is, as a book's page tiles it, its title in its own
    /// language heading them when the edition translates it, and the store
    /// that sells it closing them.
    private var facts: some View {
        VStack(alignment: .leading, spacing: 12) {
            RowHeader(title: "Informations")
            FactGrid(groups: [FactGroup(tiles: originalTitleTile + shown.readOnlyFactTiles)], links: storeLinks)
        }
    }

    private var originalTitleTile: [FactTile] {
        guard suggestion.title != suggestion.originalTitle else { return [] }
        return [FactTile(id: "originalTitle", title: "Titre original", value: suggestion.originalTitle, isWide: true)]
    }

    private var storeLinks: [FactLink] {
        guard let url = storeURL else { return [] }
        return switch suggestion.format {
        case .audiobook: [FactLink(id: "audible", title: "Écouter sur Audible", logo: "audible-logo", url: url)]
        case .book: [FactLink(id: "amazon", title: "Voir sur Amazon", logo: "amazon-logo", url: url)]
        }
    }
}

#Preview("Describing") {
    NavigationStack {
        SuggestionPage(
            suggestion: .preview,
            shown: Suggestion.preview.cover,
            storeURL: Suggestion.preview.storeURL,
            isDescribing: true,
            choices: DiscoveryChoices(),
            onChoice: { _, _ in true }
        ) { _ in }
    }
}

#Preview("Described") {
    NavigationStack {
        SuggestionPage(
            suggestion: .preview,
            shown: Suggestion.preview.release.describedForPreview.book(id: "suggestion-preview"),
            storeURL: Suggestion.preview.storeURL,
            isDescribing: false,
            choices: DiscoveryChoices(),
            onChoice: { _, _ in true }
        ) { _ in }
    }
}
