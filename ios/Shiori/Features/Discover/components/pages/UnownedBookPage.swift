import SwiftUI

/// Where a book the reader does not hold is ordered: the recording on
/// Audible, the printed edition on Amazon, else the platform or the publisher
/// that has a page for it.
struct UnownedBookStore: Hashable {
    enum Seller: Hashable {
        case audible, amazon
        /// Said by its name on the button, where the two others have a logo.
        case named(String)
    }

    let url: URL
    let seller: Seller

    /// The link closing the facts, as a book's page words it. None for a
    /// seller named: the button alone leads there.
    var factLink: FactLink? {
        switch seller {
        case .audible: FactLink(id: "audible", title: "Écouter sur Audible", logo: "audible-logo", url: url)
        case .amazon: FactLink(id: "amazon", title: "Voir sur Amazon", logo: "amazon-logo", url: url)
        case .named: nil
        }
    }
}

extension Release {
    /// Where it is ordered: Audible or Amazon when they sell it, else the
    /// seller whose page the server read.
    var store: UnownedBookStore? {
        if let storeURL {
            return UnownedBookStore(url: storeURL, seller: releaseFormat == .audiobook ? .audible : .amazon)
        }
        return seller.map { UnownedBookStore(url: $0.url, seller: .named($0.name)) }
    }
}

/// What the "+" of a book not in the library makes of it: on the pile,
/// read already, or on the wishlist.
enum UnownedBookAddition: CaseIterable, Sendable {
    case pile, read, wishlist
}

/// A book that is not in the reader's library — a volume announced or out,
/// an edition awaited — opened from "Nouveautés", Découvrir or a saga, and
/// drawn as the reader's own book page is, so nothing new is to be learnt:
/// the hero over the cover's colours, then the summary, the saga, the facts.
/// What it adds is in the hero alone, its first button always white with its
/// label and icon, the others round on glass: the day as a calendar leaf on glass in
/// its corner, to come or out within the year, how long is left tagged after the format,
/// and the saga page's row of actions — the white button that orders it from
/// its store, the "+" once it is out, which opens the suggestion's menu where
/// more than the pile is offered, and the bell that alerts on the day while
/// it is to come, which swings when tapped. A recording differs only
/// by what the hero already says of one: its "Audio" tag and who reads it.
/// Pure and previewable.
struct UnownedBookPage: View {
    /// The book as described, or as the look on the web knows it until then.
    let book: Book
    /// `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; nil for one announced with no date.
    let releaseDate: String?
    let isDescribing: Bool
    let store: UnownedBookStore?
    /// Whether the bell alerts on the day.
    let isAlerted: Bool
    /// Said on the detail line: once added, once out.
    var state: BookState? = nil
    /// Where the edition stands, as an outlined tag beside the format's:
    /// "Pas annoncé" while nothing is.
    var stateTag: String? = nil
    /// Whether it is out, when its store said so; nil reads it off the date.
    var isOut: Bool? = nil
    /// Nil where the reader has the book already: no "+". None either while
    /// the book is to come: only a book out goes on the pile.
    var isAdded: Bool? = nil
    /// Tiles heading the facts: the title in its own language.
    var leadingTiles: [FactTile] = []
    /// The saga's volumes, held or lacking; empty draws no row.
    var sagaName: String? = nil
    var sagaVolumes: [SeriesStripItem] = []
    /// The saga's catalogue is being built: covers wait in the row.
    var isCataloguingSaga = false
    /// The volume of the row the page is about, ringed: the reader's copy
    /// an edition is awaited of. Nil for this book itself, which takes the
    /// place of its number in the row.
    var currentVolumeId: String? = nil
    /// False when the page is pushed: Back closes it, not a Close button.
    var showsClose = true
    var onClose: () -> Void = {}
    /// What the "+" offers: one, it adds at once; more, it opens a menu.
    var additions: [UnownedBookAddition] = [.pile]
    /// The last value: « Ne pas partager » was ticked in the menu.
    var onAdd: (UnownedBookAddition, _ hidden: Bool) async -> Void = { _, _ in }
    /// Set where the book may be taken or wished for in any format: the
    /// menu then reads as every "+ Ajouter" does, « Livre » and « Livre
    /// audio » each with its own "À lire" / "Déjà lu" and wish, and the
    /// choice comes back with the format of its section.
    var onAddInFormat: ((UnownedBookAddition, BookFormat, _ hidden: Bool) async -> Void)? = nil
    /// Whether the book is on the wishlist, once it is out: "+ Ajouter" then
    /// offers it and says "Envie" once there. Nil draws the "+" alone (a book
    /// wished for already).
    var isWished: Bool? = nil
    var onToggleWish: () async -> Void = {}
    /// What the "+" made of the book, said in its capsule; a second tap
    /// undoes it.
    var taken: TakenState? = nil
    var onUndo: () async -> Void = {}
    /// Bumped by the caller on each refusal: the hero's buttons shake.
    var refusals = 0
    /// The edition the reader awaits, on the wish list already: its capsule
    /// ("Audio", "Traduction") stands where "+ Ajouter" would, "Liste
    /// d'envies" is said in the hero, and putting the book on the shelf goes to
    /// the "…". A tap on the capsule asks, then takes it off the list.
    var awaited: ReleaseFormat? = nil
    /// Whether the store is known: a recording awaited is said not to be on
    /// Audible only once the server answered.
    var storeAnswer: StoreAnswer = .answered
    /// The editions the "+" offers to await, after the wish list, as a
    /// suggestion's does; its capsule then says the one awaited.
    var awaitable: [ReleaseFormat] = []
    var onAwait: (ReleaseFormat) async -> Void = { _ in }
    /// Nil where the page alerts on nothing: no bell.
    var onToggleBell: (() -> Void)? = nil
    var onOpenSaga: () -> Void = {}
    var onOpenVolume: (Book) -> Void = { _ in }
    /// The page of a volume of the saga the reader lacks. Nil opens the saga.
    var onOpenLacking: (DiscoveredVolume) -> Void = { _ in }
    /// "Retirer de la liste", last in the "…", in red and asked first, as a
    /// book's "Supprimer" is: an edition awaited leaves the wish list. Given,
    /// the hero draws no bell: the wish is taken off here, not silenced.
    var onRemoveFromList: (() async -> Void)? = nil
    /// "Couverture" in the "…" of the bar: another cover picked for the book,
    /// for every reader. Nil draws no "Couverture"; the "…" stays for
    /// « Signaler une erreur ».
    var onChooseCover: (() -> Void)? = nil
    /// « Conseillé par » in the "…", and a tap on the bubble: who recommended
    /// a book on the wish list, and what they said of it. Nil where nothing
    /// keeps it.
    var onEditRecommendation: (() -> Void)? = nil
    /// Who recommended it — whom the reader named, else the friend the book
    /// was wished for or awaited at —, over their word on it under the facts,
    /// as a book's page draws it. Nothing is drawn without a name or a word.
    var recommendedBy: String? = nil
    /// What they said of it, as the reader wrote it.
    var recommendationComment: String? = nil
    /// Their face beside it, for a friend.
    var recommenderAvatar: AccountAvatar? = nil
    /// Their picture beside it, for an account that has one.
    var recommenderPortrait: URL? = nil
    /// Their page — the account that posted it, or the friend —, from their
    /// name, their face or their words. Nil leaves all three plain.
    var onOpenRecommender: (() -> Void)? = nil

    /// Bumped on each tap of the bell, which swings as a bell rings.
    @State private var rings = 0
    /// What the "+" says while its choice is on its way: drawn at once, as
    /// if the server had said yes, and dropped once it answered, the
    /// caller's own state then saying the same (or, refused, what was
    /// before, with a shake). `.some(nil)` is a choice taken back.
    @State private var shownTaken: TakenState??
    /// "Ajouté" drawn at once, the same way.
    @State private var shownAdded: Bool?
    /// A choice is on its way: a second tap does nothing until it settled.
    @State private var isSending = false
    /// « Ne pas partager », ticked in the "+" or over the "…"'s shelf rows.
    @State private var hidden = false

    /// The height of the hero's buttons, the saga page's.
    private static let buttonHeight: CGFloat = 50

    var body: some View {
        ScrollViewReader { proxy in
            page
                .onChange(of: [recommendedBy, recommendationComment]) { _, words in
                    if words.contains(where: { $0 != nil }) { reveal(proxy) }
                }
        }
    }

    /// Scrolls to the recommendation after its sheet has slid away, as a
    /// book's page does, so the reader sees what they wrote.
    private func reveal(_ proxy: ScrollViewProxy) {
        Task {
            try? await Task.sleep(for: .milliseconds(450))
            withAnimation(.smooth) { proxy.scrollTo(Self.recommendationAnchor, anchor: .center) }
        }
    }

    private static let recommendationAnchor = "unowned-recommendation"

    private var page: some View {
        ScrollView {
            VStack(spacing: 0) {
                hero
                VStack(alignment: .leading, spacing: 28) {
                    synopsis
                    saga
                    facts
                    recommendation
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
                    ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel, action: onClose)
                }
            }
            PutAwayToolbarItem()
            // Always there: « Signaler une erreur » holds for every book page.
            ToolbarItem(placement: .primaryAction) {
                UnownedBookActionsMenu(
                    onChooseCover: onChooseCover,
                    onRecommend: editRecommendation,
                    report: DataReportSubject(book: book, place: .discovery),
                    onRemoveFromList: onRemoveFromList
                ) {
                    shelfRows
                }
            }
        }
    }

    /// Who recommended it, as the page of a book in the library says it: a
    /// friend's bubble under "Commentaires". A tap edits it where the reader
    /// may, else opens the recommender's page, as their name does.
    @ViewBuilder private var recommendation: some View {
        if recommendedBy != nil || recommendationComment != nil {
            VStack(alignment: .leading, spacing: 12) {
                RowHeader(title: "Commentaires")
                MessageBubble(
                    text: recommendationComment ?? String(localized: "Je te le conseille."),
                    sender: recommendedBy ?? String(localized: "Conseillé"),
                    avatar: recommenderAvatar,
                    portraitURL: recommenderPortrait,
                    action: editRecommendation ?? onOpenRecommender,
                    onOpenSender: onOpenRecommender
                )
                    .accessibilityIdentifier("unowned-recommendation-comment")
            }
            .id(Self.recommendationAnchor)
            .transition(.opacity.combined(with: .move(edge: .bottom)))
        }
    }

    /// Not once the book went on the shelf from here: it took the
    /// recommendation with it, and is edited on its own page.
    private var editRecommendation: (() -> Void)? { isTaken ? nil : onEditRecommendation }

    // MARK: - Hero

    private var hero: some View {
        BookHero(
            book: book,
            state: state,
            stateTag: stateTag,
            publisherTag: publisherTag,
            storeTag: isUnsoldRecording && storeAnswer == .answered ? String(localized: "Pas sur Audible") : nil,
            showsLength: false,
            releaseDate: shownDay,
            countdown: isUpcoming ? releaseDate.flatMap { ReleaseDateText.countdown($0) } : nil
        ) {
            // No row at all when nothing is in it: the saga then comes right
            // under the hero.
            if lead != nil {
                heroButtons
                    .transition(.opacity.combined(with: .scale(scale: 0.9, anchor: .leading)))
            }
        }
        .animation(.smooth, value: lead)
        .animation(.smooth, value: publisherTag)
    }

    /// The day on the calendar leaf, to come or out within the year. The leaf
    /// holds no year: an older day stays in the facts.
    private var shownDay: String? {
        releaseDate.flatMap { isUpcoming || ReleaseDateText.isRecentDay($0) ? $0 : nil }
    }

    /// Who publishes it, tagged while it is news: announced, dated or not, and
    /// as long as its day is on the leaf. Nothing while no edition is
    /// announced: the publisher known would be the original's.
    var publisherTag: String? {
        stateTag == nil && (isUpcoming || shownDay != nil) ? book.publisher : nil
    }

    private var heroButtons: some View {
        // The capsule keeps its icon alone where the row has no room for its word.
        ViewThatFits(in: .horizontal) {
            heroRow(saysAwaitedByIcon: false)
            if awaited != nil { heroRow(saysAwaitedByIcon: true) }
        }
        .refusalShake(trigger: refusals)
    }

    private func heroRow(saysAwaitedByIcon: Bool) -> some View {
        HStack(spacing: 10) {
            // Not drawn empty: its spacing would push the capsule off the edge.
            if store != nil || isUnsoldRecording || addedAlone != nil || showsBell {
                GlassEffectContainer(spacing: 10) {
                    HStack(spacing: 10) {
                        if let store {
                            storeButton(store)
                        } else if isUnsoldRecording, let searchURL {
                            searchButton(searchURL)
                        }
                        if let isAdded = addedAlone { addButton(isAdded) }
                        if showsBell { bell }
                    }
                }
            }
            // Outside the glass container: a menu inside one loses the
            // taps that move over a neighbouring button.
            if let awaited {
                awaitedCapsule(awaited, byIcon: saysAwaitedByIcon)
            } else if offeredAddition != nil, let isWished {
                wishAndAdd(isWished: isWished)
            } else if let isAdded = offeredAddition, additions.count > 1 {
                addMenu(isAdded)
            }
        }
    }

    /// The "+" that adds at once, with no menu: whether it is added.
    private var addedAlone: Bool? {
        awaited == nil && additions.count == 1 && isWished == nil ? offeredAddition : nil
    }

    /// "+ Ajouter", as on a prize's page: its menu holds the pile, the books
    /// read and the wish list, and once a choice went through its capsule
    /// says it ("Envie", "À lire", "Lu"); a second tap undoes it. Beside a
    /// store, which keeps the white and the room, it is the round "+".
    private func wishAndAdd(isWished: Bool) -> some View {
        let done = shownTaken ?? (taken ?? (isWished ? .wished : nil))
        return AddMenuButton(
            size: .page,
            isRound: store != nil,
            done: done,
            onUndo: {
                // A choice taken back takes its tick with it.
                hidden = false
                if taken == nil, isWished {
                    send(taken: .some(nil)) { await onToggleWish() }
                } else {
                    send(taken: .some(nil)) { await onUndo() }
                }
            }
        ) {
            menuSections(wishes: true)
        }
        .discoveryTipTarget(
            done == nil && awaitable.contains(.audiobook) && book.format != .audiobook ? [.awaitAudioToAdd] : []
        )
    }

    /// The edition awaited, as the home's hero says it; what the "…" made of
    /// the book once it is on the shelf, which a tap undoes.
    private func awaitedCapsule(_ format: ReleaseFormat, byIcon: Bool) -> some View {
        AddMenuButton(
            size: .page,
            saysDoneByIcon: byIcon,
            done: (shownTaken ?? taken) ?? .awaited(format),
            onUndo: {
                hidden = false
                if isTaken {
                    send(taken: .some(nil)) { await onUndo() }
                } else {
                    removeFromList()
                }
            }
        ) { EmptyView() }
    }

    /// The page closes behind it: nothing to draw meanwhile. One at a time
    /// with what the "…" sends, or the book would be shelved and given up.
    private func removeFromList() {
        guard !isSending, let onRemoveFromList else { return }
        isSending = true
        Task {
            await onRemoveFromList()
            isSending = false
        }
    }

    /// On the shelf already, from this page.
    private var isTaken: Bool { (shownTaken ?? taken) != nil }

    /// Onto the shelf from the "…", for a book on the wish list, whose
    /// capsule holds the place of "+ Ajouter": bought elsewhere, or read. Not
    /// where the "+" takes every format: the wish made there may be in another.
    @ViewBuilder private var shelfRows: some View {
        if !isTaken, offeredAddition != nil, additions.contains(.pile), onAddInFormat == nil, awaited != nil || isWished == true {
            let isAudio = book.format == .audiobook
            Section { AddHiddenToggle(hidden: $hidden) }
            Section {
                Button(isAudio ? "À écouter" : "À lire", systemImage: isAudio ? "headphones" : "book") {
                    add(.pile)
                }
                .accessibilityIdentifier("unowned-shelve-pile")
                if additions.contains(.read) {
                    Button(isAudio ? "Déjà écouté" : "Déjà lu", systemImage: "checkmark") { add(.read) }
                        .accessibilityIdentifier("unowned-shelve-read")
                }
            }
        }
    }

    /// A recording awaited, out, with no store once the description, which may
    /// bring one, has settled: the web is searched instead.
    private var isUnsoldRecording: Bool {
        awaited == .audiobook && !isUpcoming && store == nil && storeAnswer != .waiting && !isTaken
    }

    /// The web searched for whoever sells the recording.
    private var searchURL: URL? {
        var components = URLComponents(string: "https://www.google.com/search")
        let words: [String] = [book.title, book.authors.first, String(localized: "livre audio")].compactMap(\.self)
        components?.queryItems = [URLQueryItem(name: "q", value: words.joined(separator: " "))]
        return components?.url
    }

    /// "Rechercher", white, where "Commander" would be.
    private func searchButton(_ url: URL) -> some View {
        Link(destination: url) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .accessibilityHidden(true)
                Text("Rechercher")
            }
            .font(.headline)
            .lineLimit(1)
            .fixedSize()
        }
        .buttonStyle(ActionButtonStyle(fill: .white, height: Self.buttonHeight, isRaised: true))
        .accessibilityHint(Text("Ouvre une recherche sur le web"))
        .accessibilityIdentifier("unowned-search")
    }

    /// The sections of the "+", as every "+ Ajouter" draws them: the
    /// book's own format to take or wish for, then each edition the server
    /// says may be awaited, in its format's section.
    private func menuSections(wishes: Bool) -> some View {
        let format: ReleaseFormat = book.format == .audiobook ? .audiobook : .book
        let everyFormat = onAddInFormat != nil
        return AddMenuSections(
            sections: AddMenuSection.of(
                // Every format the book exists in where the menu takes them
                // all: a drawn story has no recording.
                taken: additions.contains(.pile) ? (everyFormat ? book.format.takenAs : [book.format]) : [],
                // A format still to come is awaited, not wished for.
                wishable: wishes ? (everyFormat ? ReleaseFormat.allCases.filter { $0 == format || (!awaitable.contains($0) && !book.format.isDrawn) } : [format]) : [],
                awaitable: awaitable,
                takesEveryFormat: everyFormat,
                // The page of one recording wishes for that recording.
                language: format == .audiobook ? nil : book.language
            ),
            hidden: $hidden,
            identifier: { row, section in
                switch row {
                case .take: "unowned-add-pile"
                case .read, .reading: "unowned-add-read"
                case .wish: "unowned-add-wishlist"
                case .await: "unowned-await-\(section.format.rawValue)"
                }
            }
        ) { row, section in
            if let onAddInFormat {
                let taken = section.taken ?? section.format.bookFormat
                let isAudio = taken == .audiobook
                // Read now: the call leaves later, and a choice taken back unticks.
                let hidden = hidden
                switch row {
                case .take: send(taken: .toRead(isAudio: isAudio), added: true) { await onAddInFormat(.pile, taken, hidden) }
                case .read, .reading: send(taken: .read(isAudio: isAudio), added: true) { await onAddInFormat(.read, taken, hidden) }
                case .wish: send(taken: .wished) { await onAddInFormat(.wishlist, taken, false) }
                case .await: send(taken: .awaited(section.format)) { await onAwait(section.format) }
                }
                return
            }
            switch row {
            case .take: add(.pile)
            case .read, .reading: add(.read)
            case .wish:
                if isWished != nil {
                    send(taken: .wished) { await onToggleWish() }
                } else {
                    add(.wishlist)
                }
            case .await:
                send(taken: .awaited(section.format)) { await onAwait(section.format) }
            }
        }
    }

    /// The white button of the saga page's hero, at its content's width:
    /// "Précommander" while the book is to come, "Commander" once out, with
    /// its store's logo or, for any other seller, its name.
    private func storeButton(_ store: UnownedBookStore) -> some View {
        Link(destination: store.url) {
            StoreButtonLabel(seller: store.seller, isUpcoming: isUpcoming)
                .font(.headline)
        }
        .buttonStyle(ActionButtonStyle(fill: .white, height: Self.buttonHeight, isRaised: true))
        .accessibilityIdentifier("unowned-store")
    }

    /// The row's first button, white with its label and icon: the store,
    /// else the web search, else the edition awaited, on glass, else the "+",
    /// else the bell. Nil when the row is empty.
    private enum Lead { case store, search, awaited, add, bell }

    private var lead: Lead? {
        if store != nil { return .store }
        if isUnsoldRecording { return .search }
        if awaited != nil { return .awaited }
        if offeredAddition != nil { return .add }
        if showsBell { return .bell }
        return nil
    }

    /// Nothing left to alert on once it is out, and no bell on a wish: it is
    /// taken off the list from the "…".
    private var showsBell: Bool { isUpcoming && onRemoveFromList == nil && onToggleBell != nil }

    /// On the pile, round on glass beside the store, or first in the row
    /// with no store; a tick once there.
    private func addButton(_ isAdded: Bool) -> some View {
        HeroAddButton(
            title: isAdded ? "Ajouté" : "Ajouter",
            systemImage: isAdded ? "checkmark" : "plus",
            side: Self.buttonHeight,
            isPrimary: lead == .add,
            action: { send(added: true) { await onAdd(.pile, false) } }
        )
        .disabled(isAdded)
        .accessibilityIdentifier("unowned-add")
    }

    /// The suggestion's "+": on the pile, read already, or on the wishlist,
    /// round on glass beside the store; a tick once added.
    private func addMenu(_ isAdded: Bool) -> some View {
        Menu {
            menuSections(wishes: additions.contains(.wishlist))
        } label: {
            if lead == .add {
                HStack(spacing: 8) {
                    Image(systemName: isAdded ? "checkmark" : "plus")
                        .contentTransition(.symbolEffect(.replace))
                    Text(isAdded ? "Ajouté" : "Ajouter")
                }
                .font(.headline)
                .lineLimit(1)
                .fixedSize()
            } else {
                Image(systemName: isAdded ? "checkmark" : "plus")
                    .font(.title3.weight(.medium))
                    .contentTransition(.symbolEffect(.replace))
            }
        }
        .menuStyle(.button)
        .buttonStyle(lead == .add
            ? ActionButtonStyle(fill: .white, height: Self.buttonHeight, isRaised: true)
            : ActionButtonStyle(fill: .glass, shape: .circle, height: Self.buttonHeight))
        .disabled(isAdded)
        .allowsHitTesting(!isSending)
        .accessibilityLabel(Text(isAdded ? "Ajouté" : "Ajouter"))
        .accessibilityIdentifier("unowned-add")
    }

    private func add(_ addition: UnownedBookAddition) {
        let isAudio = book.format == .audiobook
        let hidden = hidden
        switch addition {
        case .pile: send(taken: .toRead(isAudio: isAudio), added: true) { await onAdd(addition, hidden) }
        case .read: send(taken: .read(isAudio: isAudio), added: true) { await onAdd(addition, hidden) }
        case .wishlist: send(taken: .wished) { await onAdd(addition, false) }
        }
    }

    /// A choice that needs nothing back from the server: the button says it
    /// at once, once the menu has folded (drawn while it folds, it went
    /// unseen), and the call goes out behind it without a ring. Refused,
    /// the caller's state never changed: the button goes back to it and
    /// shakes (`refusals`).
    private func send(
        taken: TakenState?? = nil,
        added: Bool? = nil,
        _ call: @escaping @MainActor () async -> Void
    ) {
        guard !isSending else { return }
        isSending = true
        Task {
            let sent = Task { await call() }
            try? await Task.sleep(for: .addMenuFold)
            withAnimation(.bouncy(duration: 0.35)) {
                shownTaken = taken
                shownAdded = added
            }
            await sent.value
            withAnimation(.bouncy(duration: 0.35)) {
                shownTaken = nil
                shownAdded = nil
            }
            isSending = false
        }
    }

    /// Alerts on the day, or falls silent: a tap swings it as a bell rings,
    /// then strikes it through or clears it. Alone in the row, with no store to buy from, it
    /// is the white button and says what it does: "Suivi", "Suivre".
    private var bell: some View {
        Button(action: ring) {
            if bellIsAlone {
                HStack(spacing: 8) {
                    bellSymbol
                    Text(isAlerted ? "Suivi" : "Suivre")
                }
                .font(.headline)
                .lineLimit(1)
                .fixedSize()
            } else {
                bellSymbol
                    .font(.title3.weight(.medium))
            }
        }
        // Alone, the white lead in words; round beside a store, the bell on
        // white while it alerts and slashed on glass once silent.
        .buttonStyle(bellIsAlone
            ? ActionButtonStyle(fill: .white, height: Self.buttonHeight, isRaised: true)
            : ActionButtonStyle(fill: isAlerted ? .white : .glass, shape: .circle, height: Self.buttonHeight))
        .animation(.snappy, value: isAlerted)
        .sensoryFeedback(trigger: isAlerted) { _, alerted in alerted ? .success : .impact(weight: .light) }
        .accessibilityLabel(Text(isAlerted ? "Ne plus être prévenu" : "Être prévenu de la sortie"))
        .accessibilityIdentifier(isAlerted ? "unowned-silence" : "unowned-alert")
    }

    private var bellSymbol: some View {
        Image(systemName: isAlerted ? "bell" : "bell.slash")
            .contentTransition(.symbolEffect(.replace.magic(fallback: .downUp)))
            .iconGesture(.swing, trigger: rings)
    }

    /// The bell is the row's only button: nothing to buy yet.
    private var bellIsAlone: Bool { lead == .bell }

    private func ring() {
        rings += 1
        onToggleBell?()
    }

    /// The "+", once the book is out, or while it is to come where the page
    /// asks for the wish list alone (its menu still takes every format when
    /// `onAddInFormat` is given): whether it is on the pile already.
    private var offeredAddition: Bool? {
        isUpcoming && additions != [.wishlist] ? nil : (shownAdded ?? isAdded)
    }

    /// To come, unless its store says it is out: an edition out may carry no
    /// date, or only its year.
    private var isUpcoming: Bool {
        if let isOut { return !isOut }
        return releaseDate.map { ReleaseDateText.isUpcoming($0) } ?? true
    }

    // MARK: - Blocks

    /// The summary once the model wrote it; nothing while it writes, the bar
    /// saying so.
    @ViewBuilder private var synopsis: some View {
        if !isDescribing, let synopsis = book.synopsis, !synopsis.isEmpty {
            BookSynopsisBlock(synopsis: synopsis)
        }
    }

    @ViewBuilder private var saga: some View {
        if let sagaName, !sagaVolumes.isEmpty || isCataloguingSaga {
            SeriesVolumesRow(
                name: sagaName,
                volumes: rowVolumes,
                currentId: currentVolumeId ?? book.id,
                onOpenSeries: onOpenSaga,
                onOpenVolume: onOpenVolume,
                onOpenLacking: onOpenLacking,
                isCataloguing: isCataloguingSaga
            )
        }
    }

    /// The row with this book drawn in its own place, its cover bright and
    /// ringed, rather than as the volume it lacks.
    private var rowVolumes: [SeriesStripItem] {
        guard currentVolumeId == nil, let number = book.series?.volume else { return sagaVolumes }
        return sagaVolumes.map { item in
            if case let .missing(_, itemNumber, _, _, _, _) = item, itemNumber == number { .owned(book) } else { item }
        }
    }

    /// What the book is, as a book's page tiles it, the day it is out in
    /// full rather than its year, and its store closing them.
    private var facts: some View {
        VStack(alignment: .leading, spacing: 12) {
            RowHeader(title: "Informations")
            FactGrid(groups: [FactGroup(tiles: leadingTiles + tiles)], links: [store?.factLink].compactMap(\.self))
        }
    }

    private var tiles: [FactTile] {
        book.readOnlyFactTiles.map { tile in
            guard tile.id == "firstPublishedIn", let releaseDate else { return tile }
            return FactTile(id: tile.id, title: tile.title, value: ReleaseDateText.full(releaseDate))
        }
    }
}

/// The hero's "+" when it holds one choice only: white and worded first in
/// the row, else round on glass. Its call needs nothing back, so it shows
/// no ring: the page says "Ajouté" at once (`send`).
private struct HeroAddButton: View {
    let title: LocalizedStringKey
    let systemImage: String
    let side: CGFloat
    /// First in the row: white, its label beside its icon.
    var isPrimary = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            if isPrimary {
                HStack(spacing: 8) {
                    Image(systemName: systemImage)
                        .contentTransition(.symbolEffect(.replace.magic(fallback: .downUp)))
                    Text(title)
                }
                .font(.headline)
                .lineLimit(1)
                .fixedSize()
            } else {
                Image(systemName: systemImage)
                    .font(.title3.weight(.medium))
                    .contentTransition(.symbolEffect(.replace.magic(fallback: .downUp)))
            }
        }
        .buttonStyle(isPrimary
            ? ActionButtonStyle(fill: .white, height: side, isRaised: true)
            : ActionButtonStyle(fill: .glass, shape: .circle, height: side))
        .accessibilityLabel(Text(title))
    }
}

#Preview("Volume announced") {
    NavigationStack {
        UnownedBookPage(
            book: DiscoveryVolume.preview.book(of: DiscoveryVolume.preview.volume.release.describedForPreview),
            releaseDate: Calendar.current.date(byAdding: .day, value: 79, to: .now)!
                .formatted(.iso8601.year().month().day()),
            isDescribing: false,
            store: UnownedBookStore(url: URL(string: "https://www.amazon.fr")!, seller: .amazon),
            isAlerted: true,
            isAdded: false,
            sagaName: "Dungeon Crawler Carl",
            sagaVolumes: [.missing(key: "dcc-8", number: 8, title: "Le Livre du Carnage", forthcoming: true, date: "2026-11-05")]
        ) {}
    }
}

#Preview("Recording awaited") {
    NavigationStack {
        UnownedBookPage(
            book: AwaitedEdition.preview.release.describedForPreview.book(id: "awaited-preview"),
            releaseDate: AwaitedEdition.preview.date,
            isDescribing: true,
            store: UnownedBookStore(url: URL(string: "https://www.audible.fr")!, seller: .audible),
            isAlerted: true,
            awaited: .audiobook,
            onRemoveFromList: {},
            onChooseCover: {}
        )
    }
}

#Preview("Sold by its publisher") {
    NavigationStack {
        UnownedBookPage(
            book: AwaitedEdition.preview.release.describedForPreview.book(id: "awaited-preview"),
            releaseDate: Calendar.current.date(byAdding: .day, value: 15, to: .now)!
                .formatted(.iso8601.year().month().day()),
            isDescribing: false,
            store: UnownedBookStore(url: URL(string: "https://www.lizzie.audio")!, seller: .named("Lizzie")),
            isAlerted: true,
            onToggleBell: {}
        )
    }
}
