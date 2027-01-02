import SwiftUI

/// What the model proposed, before anything is saved, drawn as the book's page
/// draws a book: the hero over the cover's colours, then the summary, the
/// saga and the facts as tiles. Every fact is a guess — the safety net against
/// a misread cover — so every one can be corrected: the publisher, the year,
/// the pages and the ISBN from their tile, every tile shown even when the
/// cover said nothing; the title and author from the facts' header, the saga
/// and the genre from their sheets; the edition's language from its tile,
/// presumed the app's own. Nothing leaves the phone until the reader adds it.
///
/// A saga renamed here is not the one the scan keyed: it is handed over by
/// name, and the server files the book as the edit form files one — into the
/// saga the reader holds by that name, or a new one keyed on its author.
///
/// What the reader keeps of the book already — their copy, their wish — is
/// carded between the book and "Ajouter", each card opening its page while the
/// review waits as a floating cover. A second edition stays theirs to add, so
/// nothing is refused; "Ajouter" only steps back to glass.
///
/// Where the book goes is the hero's to say, in one button: "Ajouter" opens,
/// on a tap, its menu of every way in — "À lire", "En cours" and
/// "Déjà lu", each asking for its day, the wishlist, and, when its edition in
/// the app's language may be awaited, translated or recorded, awaiting it
/// instead. The last two close the scan at once, the server told behind it: a
/// reader who scanned it in a shop only wants to know when it comes out.
/// Adding the book files its saga already, so there is no second button for
/// it. The "+" of the bar
/// offers the same menu, within reach once the hero has scrolled away. What may be
/// awaited follows the language and the format as they are corrected.
/// Everything the review can ask for.
enum ScanReviewAction {
    /// The draft, and the saga as the reader renamed it, if they did.
    case save(BookDraft, SeriesPlacement?)
    /// The scan closed without the book: the bar's « Fermer ».
    case close
    /// The review put away as a floating cover: the bar's « Réduire ».
    case putAway
    /// The page of the reader's own copy, or of their wish, the review put
    /// away meanwhile.
    case open(LibraryDestination)
    /// The edition in the app's language awaited instead of the book added:
    /// the scan is then over.
    case awaitEdition(BookDraft, ReleaseFormat)
    /// Onto the wishlist rather than the shelf: the scan is then over.
    case wish(BookDraft)
    /// The language or the format was corrected: what may be awaited is asked again.
    case languageOrFormatChanged(BookLanguage?, BookFormat)
    /// The review opened, or the book it names was corrected: what the reader
    /// keeps of it is asked for that book.
    case identityChanged(BookDraft)
    /// A volume of the saga the reader lacks, tapped in the row: its own page,
    /// where it is added alone.
    case openLacking(DiscoveryVolume)
}

struct ScanReviewPage: View {
    /// The reader's corrections, held by the scan: the review put away and
    /// taken up again keeps them.
    @State private var edits: ScanReviewEdits
    @State private var position: ScrollPosition
    let ownedCopy: Book?
    /// Community rating loaded asynchronously after the review opens.
    let communityRating: CommunityRating?
    let isSaving: Bool
    /// The editions in the app's language this book may be awaited in, as the
    /// server says for its language and format.
    let awaitable: [ReleaseFormat]
    /// The formats it may be wished for in — the book, and its recording once
    /// the server found it — and so taken in from the "+".
    let wishable: [ReleaseFormat]
    /// The reader's wish for it and its editions awaited: a card each, and
    /// "Ajouter aux envies" brings the wish to the top again.
    let wanted: [WishlistEntry]
    /// The saga's volumes, held or lacking, as the book's page will list them.
    let sagaVolumes: [SeriesStripItem]
    /// The saga's catalogue is being built: covers wait in the row.
    let isCataloguingSaga: Bool
    /// The proposals under the genre and saga sheets.
    let loadSubgenres: () async -> [String]
    let loadVocabulary: () async -> BookVocabulary?
    /// Off when pushed over another review — a volume opened from the saga's
    /// row —: Back closes it, neither « Fermer » nor « Réduire ».
    let leadsScan: Bool
    let onAction: (ScanReviewAction) async -> Void

    /// The hero button whose work is under way, under its spinner.
    @State private var working: HeroWork?
    @State private var editsIdentity = false
    @State private var editsSeries = false
    @State private var editsGenre = false
    @State private var editedField: BookField?
    @State private var choosesLanguage = false
    @State private var editsRecommendation = false
    /// The status the book is being added as, while its day is asked.
    @State private var askedDate: ReadingStatus?
    /// The format the book is being added in, while its day is asked: the
    /// scanned one, or its recording taken from « Livre audio ».
    @State private var askedFormat: BookFormat?
    @Environment(\.horizontalSizeClass) private var sizeClass

    init(
        draft: BookDraft,
        edits: ScanReviewEdits? = nil,
        ownedCopy: Book? = nil,
        communityRating: CommunityRating? = nil,
        isSaving: Bool,
        awaitable: [ReleaseFormat] = [],
        wishable: [ReleaseFormat] = [],
        wanted: [WishlistEntry] = [],
        sagaVolumes: [SeriesStripItem] = [],
        isCataloguingSaga: Bool = false,
        loadSubgenres: @escaping () async -> [String] = { [] },
        loadVocabulary: @escaping () async -> BookVocabulary? = { nil },
        leadsScan: Bool = true,
        onAction: @escaping (ScanReviewAction) async -> Void
    ) {
        let edits = edits ?? ScanReviewEdits(draft: draft)
        _edits = State(initialValue: edits)
        _position = State(initialValue: edits.scrollOffset > 0 ? ScrollPosition(y: edits.scrollOffset) : ScrollPosition())
        self.ownedCopy = ownedCopy
        self.communityRating = communityRating
        self.isSaving = isSaving
        self.awaitable = awaitable
        self.wishable = wishable
        self.wanted = wanted
        self.sagaVolumes = sagaVolumes
        self.isCataloguingSaga = isCataloguingSaga
        self.loadSubgenres = loadSubgenres
        self.loadVocabulary = loadVocabulary
        self.leadsScan = leadsScan
        self.onAction = onAction
    }

    private var draft: BookDraft {
        get { edits.draft }
        nonmutating set { edits.draft = newValue }
    }

    private var renamedSeries: SeriesPlacement? { edits.renamedSeries }

    private var book: Book {
        var book = draft.asReviewedBook
        if !edits.ratingCleared, book.communityRating == nil {
            book.communityRating = communityRating
        }
        if let renamedSeries {
            book.series = SeriesMembership(
                id: "",
                name: renamedSeries.name,
                volume: renamedSeries.volume,
                kind: .main
            )
        }
        return book
    }

    /// The saga's row with the book scanned in its own place, bright and
    /// ringed: in place of the volume the reader lacks, or of their own copy
    /// of it. The book alone when the saga was renamed here, or before its
    /// volumes have loaded.
    private var rowVolumes: [SeriesStripItem] {
        let current = SeriesStripItem.owned(book)
        guard renamedSeries == nil, let number = book.series?.volume, !sagaVolumes.isEmpty else { return [current] }
        var placed = false
        let items: [SeriesStripItem] = sagaVolumes.compactMap { item in
            let isThisVolume = switch item {
            case let .missing(_, itemNumber, _, _, _, _): itemNumber == number
            case let .owned(held): held.series?.kind == .main && held.series?.volume == number
            }
            guard isThisVolume else { return item }
            defer { placed = true }
            return placed ? nil : current
        }
        return placed ? items : items + [current]
    }

    /// The editions a scan is checked against, and the cover's own language
    /// when it plainly said another.
    private var languageChoices: [BookLanguage] {
        let choices = BookLanguage.reviewChoices
        guard let language = draft.language, !choices.contains(language) else { return choices }
        return choices + [language]
    }

    private var canSave: Bool {
        !draft.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !isSaving && working == nil
    }

    /// Runs a hero action under the spinner of the button that asked it, so
    /// the page never looks frozen while the server works.
    private func run(_ work: HeroWork, _ action: ScanReviewAction) {
        withAnimation(.snappy) { working = work }
        Task {
            await onAction(action)
            withAnimation(.snappy) { working = nil }
        }
    }

    /// On the pile at once; under way or read once its day is picked.
    private func add(as status: ReadingStatus, in format: BookFormat? = nil) {
        askedFormat = format
        if status == .toRead {
            save(as: .toRead, on: nil)
        } else {
            askedDate = status
        }
    }

    /// The page of a volume the reader lacks, the saga read as this edition's.
    private func openLacking(_ volume: DiscoveredVolume, in series: SeriesMembership) {
        let owned = sagaVolumes.count { if case .owned = $0 { true } else { false } }
        let saga = SagaDiscovery(holding: book, in: series, ownedCount: owned)
        Task { await onAction(.openLacking(DiscoveryVolume(saga: saga, volume: volume))) }
    }

    /// The draft as the reader approves it, in the status picked.
    private func approved(as status: ReadingStatus, on day: Date?) -> BookDraft {
        var approved = draft
        if let askedFormat, askedFormat != draft.format {
            approved.format = askedFormat
            approved.media = askedFormat == .audiobook ? [] : [.print]
        }
        approved.status = status
        approved.rating = 0
        approved.favorite = false
        approved.startedAt = status == .reading ? day : nil
        approved.finishedAt = status == .read ? day : nil
        return approved
    }

    /// Saves the book in the status picked, with the day the reader gave it:
    /// the start of a book under way, the finish of one read — the server
    /// stamps the start of a read book on its finish.
    private func save(as status: ReadingStatus, on day: Date?) {
        let approved = approved(as: status, on: day)
        run(.book, .save(approved, renamedSeries))
    }

    private func wish(as format: ReleaseFormat) {
        run(.book, .wish(draft.wished(as: format)))
    }

    private func awaitEdition(_ format: ReleaseFormat) {
        run(.book, .awaitEdition(draft, format))
    }

    /// Every way in, under "Ajouter" and under the bar's "+", as every
    /// "+ Ajouter" draws them: « Livre », with "En cours" since the book is in
    /// hand, then « Livre audio » once its recording exists or is awaited — a
    /// reader may hold both — each with its "Ajouter aux envies", which
    /// awaits an edition still to come.
    ///
    /// « Ne pas partager » heads them, as in every "+ Ajouter": ticked, the
    /// status touched next adds the book hidden from friends.
    @ViewBuilder private var addChoices: some View {
        AddMenuSections(
            sections: AddMenuSection.of(
                taken: [draft.format],
                wishable: Array(Set(wishable + [draft.format == .audiobook ? .audiobook : .book])),
                awaitable: awaitable,
                takesEveryFormat: true,
                language: draft.language
            ),
            offersReading: draft.format != .audiobook,
            wanted: Set(wanted.map(\.format)),
            hidden: $edits.draft.hidden,
            identifier: identifier
        ) { row, section in
            let taken = section.taken == draft.format ? nil : section.taken
            switch row {
            case .take: add(as: .toRead, in: taken)
            case .reading: add(as: .reading, in: taken)
            case .read: add(as: .read, in: taken)
            case .wish: wish(as: section.format)
            case .await: awaitEdition(section.format)
            }
        }
        .disabled(!canSave)
    }

    /// The rows' identifiers: the scanned format's keep the ones they had,
    /// the other format's add it.
    private func identifier(_ row: AddMenuRow, _ section: AddMenuSection) -> String {
        let isScanned = section.format == (draft.format == .audiobook ? .audiobook : .book)
        let suffix = isScanned ? "" : "-\(section.format.rawValue)"
        return switch row {
        case .take: "review-save\(suffix)"
        case .reading: "review-save-reading\(suffix)"
        case .read: "review-save-read\(suffix)"
        case .wish: "review-wish\(suffix)"
        case .await: "review-await-\(section.format.rawValue)"
        }
    }

    /// Everything the hero offers, in the bar.
    private var addMenu: some View {
        Menu {
            addChoices
        } label: {
            Label("Ajouter", systemImage: "plus")
                .labelStyle(.iconOnly)
        }
        .allowsHitTesting(!isSaving && working == nil)
        .accessibilityIdentifier("review-add")
    }

    var body: some View {
        let isTablet = TabSelection.standAtTop(in: sizeClass)
        let bleed: CGFloat = isTablet ? 0 : 20
        ScrollView {
            VStack(spacing: 0) {
                BookHero(book: book) {
                    VStack(alignment: .leading, spacing: 18) {
                        if !isTablet, !held.isEmpty { heldCards }
                        // Sideways past the width rather than a label cut.
                        ScrollView(.horizontal) {
                            heroButtons
                                .padding(.horizontal, bleed)
                        }
                        .scrollIndicators(.hidden)
                        .scrollClipDisabled()
                        .padding(.horizontal, -bleed)
                    }
                    .animation(.smooth, value: held)
                }
                VStack(alignment: .leading, spacing: 28) {
                    if isTablet, !held.isEmpty {
                        heldCards
                            .animation(.smooth, value: held)
                    }
                    if let synopsis = draft.synopsis {
                        BookSynopsisBlock(synopsis: synopsis)
                    }
                    if let membership = book.series {
                        SeriesVolumesRow(
                            name: membership.name,
                            volumes: rowVolumes,
                            currentId: book.id,
                            onOpenSeries: { editsSeries = true },
                            onOpenVolume: { _ in },
                            onOpenLacking: { openLacking($0, in: membership) },
                            isCataloguing: renamedSeries == nil && isCataloguingSaga
                        )
                    }
                    facts
                }
                .padding(.horizontal, 20)
                .padding(.top, 4)
                .padding(.bottom, 32)
            }
        }
        .scrollPosition($position)
        .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.y + $0.contentInsets.top } action: { _, offset in
            edits.scrollOffset = max(offset, 0)
        }
        // The bar of the tabs' lists: the name leaves as the page scrolls
        // down, the close button and the "+" stay.
        .scrollAwayBar(
            String(localized: "Vérifier"),
            onClose: leadsScan ? { Task { await onAction(.close) } } : nil
        )
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Vérifier")
        .navigationBarTitleDisplayMode(.inline)
        // Untouchable while the server works, the button at work still bright
        // under its spinner, as the board draws it.
        .allowsHitTesting(!isSaving && working == nil)
        .task(id: [draft.language?.rawValue, draft.format.rawValue]) {
            await onAction(.languageOrFormatChanged(draft.language, draft.format))
        }
        .task(id: [draft.title, draft.authors.first, draft.isbn13]) {
            await onAction(.identityChanged(draft))
        }
        .confirmationDialog("Langue", isPresented: $choosesLanguage, titleVisibility: .visible) {
            ForEach(languageChoices, id: \.self) { language in
                Button(language.label) { draft.language = language }
            }
        }
        .sheet(isPresented: $editsIdentity) {
            ScanIdentitySheet(book: book) { correction in
                if (correction.title != nil && correction.title != draft.title) ||
                    (correction.authors != nil && correction.authors != draft.authors)
                {
                    edits.ratingCleared = true
                }
                draft.apply(correction)
            }
        }
        .sheet(isPresented: $editsGenre) {
            GenreEditSheet(book: book, loadSubgenres: loadSubgenres) { correction in
                draft.apply(correction)
                return nil
            }
        }
        .sheet(isPresented: $editsSeries) {
            SeriesJoinSheet(book: book, loadVocabulary: loadVocabulary) { correction in
                if case let .set(placement) = correction.series { edits.renamedSeries = placement }
                return nil
            }
        }
        .sheet(item: $editedField) { field in
            FieldEditSheet(book: book, field: field) { correction in
                draft.apply(correction)
                return nil
            }
        }
        .sheet(isPresented: $editsRecommendation) {
            RecommendationSheet(current: draft.recommendation, isDraft: true) { recommendation in
                withAnimation { draft.correct(recommendation: recommendation) }
                return nil
            }
        }
        .sheet(item: $askedDate) { status in
            ReadingDateSheet(
                title: status == .read ? "Terminé le" : "Commencé le",
                date: .now,
                range: .distantPast...Date.now
            ) { day in
                save(as: status, on: day)
            }
        }
        .toolbar {
            ToolbarItemGroup(placement: .confirmingAction) {
                if leadsScan {
                    ToolbarIconButton(title: "Réduire la fiche", systemImage: PutAwayToolbarItem.symbol) {
                        Task { await onAction(.putAway) }
                    }
                    .accessibilityIdentifier("review-put-away")
                }
                addMenu
            }
        }
    }

    // MARK: - Hero

    /// What the reader keeps of the book already: their copy, then their wish
    /// and what they await.
    private var held: [HeldCard.Held] {
        (ownedCopy.map { [.copy($0, OwnedCopyFate(of: draft, beside: $0))] } ?? []) + wanted.map { .wanted($0) }
    }

    private var heldCards: some View {
        VStack(spacing: 8) {
            ForEach(held, id: \.page.id) { held in
                HeldCard(held: held) { Task { await onAction(.open(held.page)) } }
                    .transition(.scale(scale: 0.94).combined(with: .opacity))
            }
        }
    }

    /// The reader has the book and adding it brings nothing but a second
    /// copy: seldom wanted, so "Ajouter" no longer leads.
    private var addsLittle: Bool {
        ownedCopy.map { !OwnedCopyFate(of: draft, beside: $0).bringsAMedium } ?? false
    }

    /// "Ajouter" white, at the size of the book page's own buttons, every way
    /// in under its menu.
    private var heroButtons: some View {
        HStack(spacing: 8) {
            Menu {
                addChoices
            } label: {
                ReviewButtonLabel(title: "Ajouter", systemImage: "plus", isWorking: working == .book || isSaving)
            }
            .menuStyle(.button)
            .buttonStyle(.action(addsLittle ? .glass : .white))
            .disabled(!canSave)
            .accessibilityIdentifier("review-hero-add")
            .discoveryTipTarget(canSave ? [.hideScanned] : [])
            .discoveryTipUsed(.hideScanned, when: draft.hidden)
        }
        .font(.headline)
        .controlSize(.large)
        .fixedSize()
    }

    // MARK: - Facts

    /// What the cover said, as the book's page tiles it, every tile there to
    /// be corrected; the title and author from the header.
    private var facts: some View {
        VStack(alignment: .leading, spacing: 12) {
            RowHeader(title: "Informations", detail: String(localized: "titre et auteur"), action: { editsIdentity = true })
                .accessibilityIdentifier("review-identity")
            FactGrid(tiles: factTiles)
        }
    }

    private var factTiles: [FactTile] {
        var tiles = [
            FactTile(
                id: "genre",
                title: "Genre",
                value: book.genre?.label,
                chips: book.subgenres,
                isWide: true,
                showsChevron: true,
                action: { editsGenre = true }
            ),
        ]
        // A saga read off the cover heads its own row; none, and it is
        // joined from here.
        if book.series == nil {
            tiles.append(FactTile(
                id: "series",
                title: "Série",
                value: nil,
                isWide: true,
                placeholder: String(localized: "Aucune"),
                showsChevron: true,
                action: { editsSeries = true }
            ))
        }
        tiles += [
            FactTile(id: "format", title: "Format", value: formatValue),
            FactTile(id: "publisher", title: "Éditeur", value: book.publisher, action: { editedField = .publisher }),
            FactTile(
                id: "firstPublishedIn",
                title: "Parution",
                value: book.firstPublishedIn.map(String.init),
                action: { editedField = .firstPublishedIn }
            ),
            FactTile(
                id: "pageCount",
                title: "Pages",
                value: book.pageCount.map(String.init),
                action: { editedField = .pageCount }
            ),
        ]
        if book.format != .audiobook {
            tiles.append(FactTile(
                id: "isbn13",
                title: "ISBN",
                value: book.isbn13,
                valueFont: .subheadline.weight(.semibold).monospacedDigit(),
                fitsOneLine: true,
                action: { editedField = .isbn13 }
            ))
        }
        // The edition decides which volumes of its saga are out: a French
        // copy taken for the English one drew volumes not translated yet.
        // Presumed from the cover and its ISBN, switched here.
        tiles.append(FactTile(
            id: "language",
            title: "Langue",
            value: draft.language?.label,
            placeholder: String(localized: "Non renseignée"),
            showsChevron: true,
            chevronSymbol: "chevron.up.chevron.down",
            action: { choosesLanguage = true }
        ))
        // Whoever posted a shared screenshot, read off it: corrected or
        // taken away here, recorded on the book once added.
        if let recommendation = draft.recommendation {
            tiles.append(FactTile(
                id: "recommendation",
                title: "Conseillé par",
                value: recommendation.recommenderName ?? recommendation.comment,
                logo: network,
                isWide: true,
                showsChevron: true,
                action: { editsRecommendation = true }
            ))
        }
        return tiles
    }

    /// The network the shared screenshot was posted on. Nil for one the scan
    /// did not recognize.
    private var network: FactLogo? {
        guard let platform = draft.recommendedOn, let logo = platform.logo, let name = platform.name else { return nil }
        return FactLogo(asset: logo, name: name)
    }

    /// What the book is and how the reader holds it, as the book's page says
    /// it: "Livre · papier", "Livre audio".
    private var formatValue: String {
        guard book.format != .audiobook, !book.media.isEmpty else { return book.format.label }
        return "\(book.format.label) · \(BookMedium.label(of: book.media).lowercased())"
    }
}

/// Which hero button is at work, drawn under its spinner.
private enum HeroWork: Equatable {
    case book
}

/// A hero button's label, as the book's page sets its own: the symbol at the
/// text's size six points from it, one height whatever the symbol.
private struct ReviewButtonLabel: View {
    let title: LocalizedStringKey
    let systemImage: String
    var isWorking = false

    var body: some View {
        HStack(spacing: 6) {
            Group {
                if isWorking {
                    WorkingRing()
                } else {
                    Image(systemName: systemImage)
                        .imageScale(.medium)
                }
            }
            .frame(width: 20)
            .accessibilityHidden(true)
            Text(title)
        }
        .lineLimit(1)
        .fixedSize()
        .padding(.horizontal, 2)
        .frame(height: 24)
    }
}

extension BookDraft {
    /// The draft as the book's page would draw it once saved.
    var asReviewedBook: Book {
        Book(
            id: "review",
            title: title,
            authors: authors,
            format: format,
            media: format == .audiobook ? [] : media,
            publisher: publisher,
            firstPublishedIn: firstPublishedIn,
            synopsis: synopsis,
            genre: genre,
            subgenres: subgenres,
            pageCount: pageCount,
            communityRating: communityRating,
            isbn13: isbn13,
            language: language,
            series: series,
            coverURL: coverURL,
            status: status
        )
    }

    /// Lands a correction made on the review page. The saga is never part of
    /// one: it is the server's answer, and stays as the scan resolved it.
    fileprivate mutating func apply(_ correction: BookCorrection) {
        // Another title or author is another book: its rating is asked again.
        if let title = correction.title, title != self.title { self.title = title; communityRating = nil }
        if let authors = correction.authors, authors != self.authors { self.authors = authors; communityRating = nil }
        if let format = correction.format { self.format = format }
        if let media = correction.media { self.media = media }
        if let change = correction.publisher { publisher = change.value }
        if let change = correction.firstPublishedIn { firstPublishedIn = change.value }
        if let change = correction.synopsis { synopsis = change.value }
        if let change = correction.genre { genre = change.value }
        if let subgenres = correction.subgenres { self.subgenres = subgenres }
        if let change = correction.pageCount { pageCount = change.value }
        if let change = correction.isbn13 { isbn13 = change.value }
        if let change = correction.language { language = change.value }
    }
}

private extension BookCorrection.Change {
    var value: Value? {
        switch self {
        case let .set(value): value
        case .clear: nil
        }
    }
}

#Preview("Owned already") {
    NavigationStack {
        ScanReviewPage(
            draft: BookDraft(title: "Dune", authors: ["Frank Herbert"], genre: .scienceFiction),
            ownedCopy: Book(id: "dune", title: "Dune", authors: ["Frank Herbert"], status: .read),
            isSaving: false
        ) { _ in }
    }
}

#Preview("Same edition owned") {
    NavigationStack {
        ScanReviewPage(
            draft: BookDraft(title: "Dune", authors: ["Frank Herbert"], isbn13: "9782266320481"),
            ownedCopy: Book(
                id: "dune", title: "Dune", authors: ["Frank Herbert"], isbn13: "9782266320481", status: .read
            ),
            isSaving: false
        ) { _ in }
    }
}

#Preview {
    NavigationStack {
        ScanReviewPage(
            draft: BookDraft(
                title: "Le Nom du vent",
                authors: ["Patrick Rothfuss"],
                publisher: "Bragelonne",
                firstPublishedIn: 2007,
                synopsis: "Kvothe raconte sa propre légende.",
                genre: .fantasy,
                subgenres: ["Roman initiatique"],
                pageCount: 662,
                isbn13: "9782352943556",
                series: SeriesMembership(id: "kkc", name: "Chronique du tueur de roi", volume: 1, kind: .main)
            ),
            isSaving: false,
            awaitable: [.audiobook],
            sagaVolumes: [
                .missing(key: "kkc-1", number: 1, title: "Le Nom du vent", forthcoming: false),
                .missing(key: "kkc-2", number: 2, title: "La Peur du sage", forthcoming: false),
            ]
        ) { _ in }
    }
}

#Preview("Wished for already") {
    NavigationStack {
        ScanReviewPage(
            draft: BookDraft(
                title: "Le Nom du vent",
                authors: ["Patrick Rothfuss"],
                synopsis: "Kvothe raconte sa propre légende.",
                genre: .fantasy
            ),
            isSaving: false,
            awaitable: [.audiobook],
            wanted: [.wish(Wish.previews[0])]
        ) { _ in }
    }
}

#Preview("Shared screenshot") {
    NavigationStack {
        ScanReviewPage(
            draft: BookDraft(
                title: "Le Nom du vent",
                authors: ["Patrick Rothfuss"],
                genre: .fantasy,
                recommendation: BookRecommendation(recommenderName: "@lecturesdelea"),
                recommendedOn: .tiktok
            ),
            isSaving: false
        ) { _ in }
    }
}
