import SwiftUI

/// The first buttons of a friend's book hero, where the reader's own book has
/// its next step: "+ Ajouter", onto the pile, or among the books read, in print or as a
/// recording, or onto the wish list — a reader who never listens takes a friend's recording as a
/// book, and a printed book is offered heard once Audible confirms it sells
/// it. Its edition in the app's language, translated or recorded, may be
/// awaited from here too, one action at a time. Once the reader holds the book
/// it says so, "✓ Ajouté" on glass, and still opens what is left to await.
struct FriendBookAddMenu: View {
    /// The formats the reader may take the book in.
    let formats: [BookFormat]
    /// The reader holds the book already, or just took it.
    let owned: Bool
    /// The editions the reader may await.
    let awaitable: [ReleaseFormat]
    /// The last value: « Ne pas partager » was ticked in the menu.
    let onAdd: (CopiedStatus, BookFormat, _ hidden: Bool) async -> Void
    /// On the reader's wishlist already, from this menu.
    var wished = false
    /// The book's language: its recording is wished for in the app's.
    var language: BookLanguage? = nil
    let onAwait: (ReleaseFormat) -> Void
    var onWish: (ReleaseFormat) async -> Void = { _ in }
    /// What may be awaited and what is: an edition awaited is the action the
    /// "+ Ajouter" says.
    var watch: EditionWatch? = nil
    /// The capsule of an edition awaited pressed: it is given up.
    var onStopAwaiting: (ReleaseFormat) -> Void = { _ in }
    /// The story told known from this menu, with no book of it kept.
    var known: WayKnown? = nil
    var onKnown: (KnownAs) async -> Void = { _ in }
    /// Its capsule pressed: the story may be offered again.
    var onForgetKnown: () async -> Void = {}

    /// « Ne pas partager », ticked in the menu.
    @State private var hidden = false

    var body: some View {
        if owned {
            heldMenu
        } else {
            // The one button every book page shares: "+ Ajouter", whose menu
            // holds the wish list and the editions to await, and which says
            // the one action chosen; a second tap takes it back.
            AddMenuButton(
                size: .page,
                done: done,
                isDisabled: formats.isEmpty && awaitable.isEmpty,
                onUndo: undo
            ) {
                BookAddMenuItems(
                    formats: formats,
                    owned: false,
                    awaitable: awaitable,
                    hidden: $hidden,
                    onAdd: onAdd,
                    onAwait: onAwait,
                    onWish: onWish,
                    language: language,
                    onKnown: { known in Task { await onKnown(known) } }
                )
            }
            .accessibilityIdentifier("friend-book-add-menu")
            .discoveryTipTarget(
                done == nil && awaitable.contains(.audiobook) && !formats.contains(.audiobook) ? [.awaitAudioToAdd] : []
            )
            .discoveryTipUsed(.awaitAudioToAdd, when: done == .awaited(.audiobook))
        }
    }

    /// What the reader made of the book from here: on the wish list, or an
    /// edition awaited.
    private var done: TakenState? {
        if let known { return .known(known) }
        if wished { return .wished }
        if let format = watch?.offered.first(where: { watch?.awaited.contains($0) == true }) {
            return .awaited(format)
        }
        return nil
    }

    private func undo() {
        if known != nil {
            Task { await onForgetKnown() }
        } else if wished {
            Task { await onWish(.book) }
        } else if case let .awaited(format) = done {
            onStopAwaiting(format)
        }
    }

    /// The book held: "✓ Ajouté" on glass, as Actualité's cards say it,
    /// which still opens the editions left to await, and takes no tap once
    /// none is.
    @ViewBuilder
    private var heldMenu: some View {
        if awaitable.isEmpty {
            OwnedCapsule(size: .page)
        } else {
            OwnedCapsule(size: .page) {
                BookAddMenuItems(
                    formats: formats,
                    owned: owned,
                    awaitable: awaitable,
                    hidden: $hidden,
                    onAdd: onAdd,
                    wished: wished,
                    onAwait: onAwait,
                    onWish: onWish
                )
            }
            .accessibilityIdentifier("friend-book-add-menu")
        }
    }
}

/// What a book the reader does not hold may become, a section per format —
/// « Livre », then « Livre audio » — as every "+ Ajouter" draws it
/// (`AddMenuSections`): onto the pile or among the books read, onto the wish
/// list, its edition awaited. A book the reader holds keeps only the editions
/// to await, with no sections, each saying its format. The friend's book
/// hero, a recommendation and Actualités' large cards open these same items.
struct BookAddMenuItems: View {
    let formats: [BookFormat]
    let owned: Bool
    let awaitable: [ReleaseFormat]
    /// « Ne pas partager », held by whoever opens the menu.
    @Binding var hidden: Bool
    /// The last value: « Ne pas partager » was ticked.
    let onAdd: (CopiedStatus, BookFormat, _ hidden: Bool) async -> Void
    var wished = false
    let onAwait: (ReleaseFormat) -> Void
    var onWish: (ReleaseFormat) async -> Void = { _ in }
    /// The formats it may be wished for in; by default those it may be taken
    /// in. Empty where the wish list is a button of its own.
    var wishable: [ReleaseFormat]? = nil
    /// The book's language: see `AddMenuSection.of`.
    var language: BookLanguage? = nil
    /// See `AddMenuSections.onKnown`.
    var onKnown: ((KnownAs) -> Void)? = nil

    var body: some View {
        if owned {
            ForEach(awaitable) { format in
                Button(format.awaitLabel, systemImage: "binoculars") { onAwait(format) }
                    .accessibilityIdentifier("friend-book-await-\(format.rawValue)")
            }
        } else {
            AddMenuSections(
                sections: AddMenuSection.of(
                    taken: formats,
                    wishable: wishable ?? formats.map { $0 == .audiobook ? .audiobook : .book },
                    awaitable: awaitable,
                    takesEveryFormat: !formats.isEmpty,
                    language: language
                ),
                wished: wished ? Set(ReleaseFormat.allCases) : [],
                hidden: $hidden,
                identifier: Self.identifier,
                onChoose: { row, section in
                    let taken = section.taken ?? section.format.bookFormat
                    let hidden = hidden
                    switch row {
                    case .take: Task { await onAdd(.toRead, taken, hidden) }
                    case .read, .reading: Task { await onAdd(.read, taken, hidden) }
                    case .wish: Task { await onWish(section.format) }
                    case .await: onAwait(section.format)
                    }
                },
                onKnown: onKnown
            )
        }
    }

    static func identifier(_ row: AddMenuRow, _ section: AddMenuSection) -> String {
        let taken = (section.taken ?? section.format.bookFormat).rawValue
        return switch row {
        case .take: "friend-book-add-pile-\(taken)"
        case .read, .reading: "friend-book-add-read-\(taken)"
        case .wish: section.format == .book ? "friend-book-wish" : "friend-book-wish-\(section.format.rawValue)"
        case .await: "friend-book-await-\(section.format.rawValue)"
        }
    }
}

#Preview {
    VStack(spacing: 20) {
        FriendBookAddMenu(
            formats: [.book, .audiobook], owned: false, awaitable: [.audiobook],
            onAdd: { _, _, _ in }, onAwait: { _ in }
        )
        FriendBookAddMenu(formats: [.book], owned: true, awaitable: [], onAdd: { _, _, _ in }, onAwait: { _ in })
    }
    .padding()
    .background(.black)
}
