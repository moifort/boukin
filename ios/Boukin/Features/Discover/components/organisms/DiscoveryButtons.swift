import SwiftUI

/// What a discovery's buttons decide on: a suggestion, an award winner.
protocol Discovery: Identifiable, Sendable where ID == String {
    /// The format it is listed in.
    var format: ReleaseFormat { get }
    /// The formats its edition may be awaited in.
    var awaitableFormats: [ReleaseFormat] { get }
    /// The formats it may be taken in.
    var takenFormats: [BookFormat] { get }
    /// The formats it may be wished for in: the book, and its recording once
    /// the server knows it exists.
    var wishableFormats: [ReleaseFormat] { get }
    /// The edition the reader awaits already in `format`, when they do.
    var awaitedEditionId: String? { get }
}

extension Discovery {
    /// What the server says the reader made of it already: an edition awaited.
    var serverMark: DiscoveryMark? { awaitedEditionId == nil ? nil : .awaited(format) }

    /// The formats it may be taken in: the book and its recording, whatever
    /// the format it is listed in.
    var takenFormats: [BookFormat] { [.book, .audiobook] }
}

extension Suggestion {
    /// The book, and its recording once the server found it.
    var wishableFormats: [ReleaseFormat] { wishable ?? [.book] }

    /// A drawn story is taken as what it is, a manga as a manga, and has no
    /// recording to take.
    var takenFormats: [BookFormat] { (drawnFormat ?? .book).takenAs }
}

extension AwardWinner {
    var wishableFormats: [ReleaseFormat] { wishable ?? [.book] }
}

extension Suggestion: Discovery {}

extension BookDraft {
    /// The draft with what its page showed once described: the summary, the
    /// genre, the saga, and — for the format the page described — the ISBN,
    /// pages and publisher. What the draft says already stands. Without it a
    /// suggestion or a prize taken from its page landed with its title and
    /// cover alone, the description just read thrown away (2026-12-03).
    func filled(from shown: Book) -> BookDraft {
        var draft = self
        draft.genre = genre ?? shown.genre
        if subgenres.isEmpty { draft.subgenres = shown.subgenres }
        draft.synopsis = synopsis ?? shown.synopsis
        draft.firstPublishedIn = firstPublishedIn ?? shown.firstPublishedIn
        draft.series = series ?? shown.series
        // The edition's facts are the described format's: a printed book's
        // ISBN and pages are no recording's.
        guard format == shown.format else { return draft }
        draft.isbn13 = isbn13 ?? shown.isbn13
        draft.pageCount = pageCount ?? shown.pageCount
        draft.publisher = publisher ?? shown.publisher
        return draft
    }

    /// The book as it goes onto the shelf in the format chosen: a recording
    /// holds no medium, a printed book the paper one unless it says another.
    /// `hidden`: « Ne pas partager » was ticked in the menu it was taken from.
    func taken(as format: BookFormat, _ status: ReadingStatus, hidden: Bool) -> BookDraft {
        var draft = self
        draft.hidden = hidden
        draft.format = format
        if format == .audiobook {
            draft.media = []
        } else if draft.media.isEmpty {
            draft.media = [.print]
        }
        draft.status = status
        return draft
    }

    /// The draft moved to the other side of paper and recording: an
    /// edition's ISBN, pages and publisher belong to the format described,
    /// so they go; a manga stays a manga in « Livre ».
    func carried(to format: BookFormat) -> BookDraft {
        guard (format == .audiobook) != (self.format == .audiobook) else { return self }
        var draft = self
        draft.format = format
        draft.media = format == .audiobook ? [] : [.print]
        draft.isbn13 = nil
        draft.pageCount = nil
        draft.publisher = nil
        return draft
    }

    /// The book as it goes onto the wish list from a format's section: the
    /// recording, or the book whatever the draft was listed in. A manga
    /// wished from « Livre » stays a manga.
    func wished(as format: ReleaseFormat) -> BookDraft {
        var draft = self
        switch format {
        case .audiobook:
            draft.format = .audiobook
            draft.media = []
        case .book where draft.format == .audiobook:
            draft.format = .book
            draft.media = [.print]
        case .book:
            break
        }
        return draft
    }
}

/// What the reader decides about a discovery from its "+ Ajouter" and its
/// closed eye: one action at a time, which the same button takes back.
enum DiscoveryChoice: Equatable {
    /// On the pile, in the format chosen; `hidden` once « Ne pas partager »
    /// was ticked in the menu.
    case add(BookFormat, hidden: Bool)
    /// Among the books read, in the format chosen.
    case alreadyRead(BookFormat, hidden: Bool)
    /// The story known already, with no book of it kept.
    case known(KnownAs)
    /// The capsule of a story known pressed: it may be offered again.
    case undoKnown
    /// Onto the reader's wishlist, in the format chosen.
    case wish(ReleaseFormat)
    /// The "Envie" capsule pressed: off the wishlist.
    case unwish
    /// The "Lu" capsule pressed: the book leaves the shelf.
    case undoAlreadyRead
    /// The "À lire" capsule pressed: the book leaves the pile.
    case undoAdd
    case await(ReleaseFormat)
    /// An edition awaited given up, from its capsule.
    case unawait(ReleaseFormat)
    case notInterested
    /// The eye pressed again, or the greyed "Ajouter": the book interests the
    /// reader after all.
    case reconsider
}

/// What a discovery's buttons say of the reader's choice.
enum DiscoveryMark: Equatable {
    case added(BookFormat)
    case read(BookFormat)
    case wished
    case awaited(ReleaseFormat)
    case known(WayKnown)
    /// Turned down from the eye: the book goes black and white.
    case notInterested

    /// Said in the "+ Ajouter"'s capsule.
    var taken: TakenState? {
        switch self {
        case let .added(format): .toRead(isAudio: format == .audiobook)
        case let .read(format): .read(isAudio: format == .audiobook)
        case .wished: .wished
        case let .awaited(format): .awaited(format)
        case let .known(how): .known(how)
        case .notInterested: nil
        }
    }

    /// What a tap on the capsule sends: the choice taken back.
    var undo: DiscoveryChoice? {
        switch self {
        case .added: .undoAdd
        case .read: .undoAlreadyRead
        case .wished: .unwish
        case let .awaited(format): .unawait(format)
        case .known: .undoKnown
        case .notInterested: nil
        }
    }
}

/// The two buttons of a discovery that ask the server.
enum DiscoveryButton {
    case add
    case eye
}

/// What the reader decided about each discovery, held apart from the views so
/// the home's hero and the page it opens say the same thing.
@MainActor
@Observable
final class DiscoveryChoices {
    /// The choices made here; a nil value is one taken back, over what the
    /// server listed.
    private var marks: [String: DiscoveryMark?] = [:]
    /// The discoveries whose choice is on its way: the eye waits.
    private(set) var sending: Set<String> = []
    /// Bumped each time the server refused a choice: the buttons shake.
    private(set) var refusals: [String: Int] = [:]
    private let writes = WriteQueue()

    /// What the reader made of the discovery: here, else as the server listed it.
    func mark<Item: Discovery>(of item: Item) -> DiscoveryMark? {
        if let local = marks[item.id] { return local }
        return item.serverMark
    }

    /// The book taken from here: it leaves the hero once out of sight, unlike
    /// an edition the server already said awaited.
    func isTakenHere<Item: Discovery>(_ item: Item) -> Bool { marks[item.id]??.taken != nil }

    /// A book offered anew after it had left: what was made of it then no
    /// longer stands.
    func forgetTaken(_ id: String) {
        if marks[id]??.taken != nil, !sending.contains(id) { marks[id] = nil }
    }

    /// Turned down here: drawn black and white.
    func isTurnedDown<Item: Discovery>(_ item: Item) -> Bool { mark(of: item) == .notInterested }

    /// Sets the mark a choice leaves at once, as if the server had taken it,
    /// and sends it behind: nothing here needs the server's answer, so no
    /// button turns. From the "+", the mark waits for the menu to fold back
    /// into the button (drawn while it folds, it went unseen). Refused, the
    /// mark goes back to what it was and the buttons shake.
    /// A choice taken back while it is still on its way, or made over it, is
    /// said at once and sent after it.
    /// Answers the call on its way, nil when the eye found one already.
    @discardableResult
    func choose<Item: Discovery>(
        _ choice: DiscoveryChoice,
        for item: Item,
        from button: DiscoveryButton,
        leaving mark: DiscoveryMark?,
        ask: @escaping (Item, DiscoveryChoice) async -> Bool
    ) -> Task<Void, Never>? {
        let id = item.id
        guard button == .add || !sending.contains(id) else { return nil }
        let before = marks[id]
        sending.insert(id)
        let sent = writes.send(id, undoes: button == .add && mark == nil) { await ask(item, choice) }
        let waitsForMenu = button == .add && mark != nil
        if !waitsForMenu { withAnimation(.snappy) { marks[id] = .some(mark) } }
        return Task {
            if waitsForMenu {
                try? await Task.sleep(for: .addMenuFold)
                withAnimation(.snappy) { marks[id] = .some(mark) }
            }
            let isRefused = await writes.isRefused(sent, id)
            withAnimation(.snappy) {
                if !writes.isBusy(id) { sending.remove(id) }
                if isRefused {
                    marks[id] = before
                    // The eye shakes by itself.
                    if button == .add { refusals[id, default: 0] += 1 }
                }
            }
        }
    }
}

/// A discovery's buttons, side by side in whatever row holds them: on its
/// page the white "+ Ajouter" and the closed eye; on the home's hero, which
/// leads with "Découvrir", "+ Ajouter" on glass and the eye — the round "+"
/// where the row has no room for the word. The "+" opens every way
/// to take the book — on the pile or read, in print or as a recording, on the
/// wish list, an edition awaited — and says the one chosen. The eye turns the
/// book down in one tap, black and white: the "+" leaves the row, the eye
/// widens into « Masqué », and a second tap takes it back. No GlassEffectContainer around them: a menu
/// opened from inside one loses a moving tap on a row over a neighbouring
/// button.
struct DiscoveryButtons<Item: Discovery>: View {
    let item: Item
    let choices: DiscoveryChoices
    /// Asks the server, and says whether it took the choice: the buttons
    /// change only then.
    let onChoice: (Item, DiscoveryChoice) async -> Bool
    var look: Look = .round
    /// Turned down and not taken back in time: the book leaves the hero's
    /// line, or its page closes.
    let hiding: ActionToggle.Hiding

    /// How the "+" is drawn.
    enum Look {
        /// The round "+": on the hero, where the row has no room for words;
        /// as `hero` otherwise.
        case round
        /// "+ Ajouter" white, as the page's call to action: on the page,
        /// where nothing else leads.
        case full
        /// The home's hero beside the white "Découvrir": "+ Ajouter" on
        /// glass; an edition awaited already says so by its icon alone, round;
        /// a choice made here in words, the eye gone; turned down, it
        /// leaves, the eye alone bringing the book back.
        case hero
    }

    /// « Ne pas partager », ticked in the menu.
    @State private var hidden = false

    private var mark: DiscoveryMark? { choices.mark(of: item) }
    private var isSending: Bool { choices.sending.contains(item.id) }
    private var isTurnedDown: Bool { mark == .notInterested }
    private var isTakenHere: Bool { choices.isTakenHere(item) }
    /// A choice made here gives the eye's room to its word, where the row
    /// holds it. Its page keeps both.
    private var saysDoneByIcon: Bool {
        guard look != .full else { return false }
        return isTakenHere ? !hiding.showsWord : true
    }

    var body: some View {
        if !isTurnedDown { addButton }
        if look == .full || !isTakenHere { eye }
    }

    private var eye: some View {
        // Offered while nothing else was chosen: a book taken is not turned
        // down.
        NotInterestedToggle(
            isOn: isTurnedDown,
            size: .page,
            hiding: hiding
        ) { turnDown in
            // Waited for: refused, the eye shakes.
            await choices.choose(
                turnDown ? .notInterested : .reconsider, for: item, from: .eye,
                leaving: turnDown ? .notInterested : nil, ask: onChoice
            )?.value
        }
        .disabled(mark != nil && !isTurnedDown)
        // Waits while a choice is on its way, without greying.
        .allowsHitTesting(!isSending)
        .opacity(mark != nil && !isTurnedDown ? 0.45 : 1)
        .transition(.addMenuLeaving)
    }

    private var addButton: some View {
        AddMenuButton(
            size: .page,
            isRound: look == .round,
            isGlass: look == .hero,
            saysDoneByIcon: saysDoneByIcon,
            done: mark?.taken,
            refusals: choices.refusals[item.id] ?? 0,
            onUndo: {
                // A choice taken back takes its tick with it.
                hidden = false
                if let undo = mark?.undo { choose(undo, from: .add, leaving: nil) }
            }
        ) {
            DiscoveryAddActions(item: item, hidden: $hidden) { choose($0, from: .add, leaving: $1) }
        }
        .accessibilityIdentifier("discovery-menu")
        .discoveryTipTarget(look == .full && mark == nil && awaitsRecording ? [.awaitAudioToAdd] : [])
        .discoveryTipUsed(.awaitAudioToAdd, when: mark?.taken == .awaited(.audiobook))
        .transition(.addMenuLeaving)
    }

    /// The menu offers the recording as one still to come.
    private var awaitsRecording: Bool {
        item.awaitableFormats.contains(.audiobook) && !item.wishableFormats.contains(.audiobook)
    }

    private func choose(_ choice: DiscoveryChoice, from button: DiscoveryButton, leaving mark: DiscoveryMark?) {
        choices.choose(choice, for: item, from: button, leaving: mark, ask: onChoice)
    }
}

/// What a discovery's "+ Ajouter" offers, on its page and on the home's hero
/// — the menu a friend's book and a large card offer too: a section per
/// format, « Livre » then « Livre audio », each with the pile, the books
/// read, the wish list and the edition to await, as `AddMenuSections` draws
/// them. Each choice names the mark it leaves on the button.
struct DiscoveryAddActions<Item: Discovery>: View {
    let item: Item
    /// « Ne pas partager », held by whoever opens the menu.
    @Binding var hidden: Bool
    let onChoose: (DiscoveryChoice, DiscoveryMark) -> Void

    var body: some View {
        AddMenuSections(
            sections: AddMenuSection.of(
                taken: item.takenFormats,
                wishable: item.wishableFormats,
                awaitable: item.awaitableFormats,
                takesEveryFormat: true
            ),
            hidden: $hidden,
            identifier: Self.identifier,
            onChoose: { row, section in
                let format = section.format, taken = section.taken ?? format.bookFormat
                switch row {
                case .take: onChoose(.add(taken, hidden: hidden), .added(taken))
                case .read, .reading: onChoose(.alreadyRead(taken, hidden: hidden), .read(taken))
                case .wish: onChoose(.wish(format), .wished)
                case .await: onChoose(.await(format), .awaited(format))
                }
            },
            onKnown: { onChoose(.known($0), .known($0.how)) }
        )
    }

    /// The rows' identifiers: the book's wish keeps the one it had alone.
    static func identifier(_ row: AddMenuRow, _ section: AddMenuSection) -> String {
        let format = section.format
        return switch row {
        case .take: "suggestion-add-\(format.bookFormat.rawValue)"
        case .read, .reading: "suggestion-read-\(format.bookFormat.rawValue)"
        case .wish: format == .book ? "suggestion-wish" : "suggestion-wish-\(format.rawValue)"
        case .await: "suggestion-await-\(format.rawValue)"
        }
    }
}

#Preview("Boutons d'une découverte") {
    VStack(alignment: .leading, spacing: 24) {
        // The home's hero: "+ Ajouter" on glass and the eye.
        HStack(spacing: 10) {
            DiscoveryButtons(item: Suggestion.preview, choices: DiscoveryChoices(), onChoice: { _, _ in true }, look: .hero, hiding: .init {})
        }
        // The hero without room: the round "+" and the eye.
        HStack(spacing: 10) {
            DiscoveryButtons(item: Suggestion.preview, choices: DiscoveryChoices(), onChoice: { _, _ in true }, hiding: .init {})
        }
        // The page: "+ Ajouter" in full, then the eye.
        HStack(spacing: 10) {
            DiscoveryButtons(item: Suggestion.preview, choices: DiscoveryChoices(), onChoice: { _, _ in true }, look: .full, hiding: .init {})
        }
    }
    .padding()
    .background(.black)
    .preferredColorScheme(.dark)
}
