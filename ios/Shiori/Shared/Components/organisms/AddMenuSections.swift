import SwiftUI

/// What one format's section of a "+ Ajouter" offers: taking the book in that
/// format (on the pile or among the books read) and wishing for it. Every add
/// menu of the app draws its sections from these (validated on the board on
/// 2026-12-09, the wish standing for the await on 2026-12-11): « Livre »,
/// then « Livre audio », each with its own wish.
struct AddMenuSection: Identifiable, Equatable {
    let format: ReleaseFormat
    /// The format the book is taken in from here — a manga stays a manga in
    /// « Livre » — offering "À lire" / "À écouter" and "Déjà lu" /
    /// "Déjà écouté". Nil when it may not be taken.
    var taken: BookFormat? = nil
    /// The edition exists: "Ajouter aux envies" puts it on the wish list.
    var wishes = false
    /// The edition is still to come: "Ajouter aux envies" awaits it, which
    /// shows it among the wishes and says when it is out.
    var awaits = false

    var id: ReleaseFormat { format }

    /// What "Ajouter aux envies" does here: a wish for an edition that
    /// exists, an await for one to come. Nil when the section offers neither.
    var wishRow: AddMenuRow? {
        if wishes { return .wish }
        if awaits { return .await }
        return nil
    }

    /// The sections a book's menu holds, the book first: a format appears
    /// once it has something to offer. A wish needs the edition to exist, an
    /// await an edition still to come; both read "Ajouter aux envies".
    /// `takesEveryFormat`: where the menu takes the book in any format, each
    /// section offers its own "À lire" / "Déjà lu" or "À écouter" /
    /// "Déjà écouté", the edition out or not (the user's word of 2026-12-11).
    /// `language`: the book's. A recording joins the wish list in the app's
    /// language, always: a wish would keep the facts of the book shown, so
    /// the recording of a book in another language is awaited instead,
    /// whatever the caller offers — out already, it is there at once. Nil
    /// where the server settled it, or for a page about one recording.
    static func of(
        taken: [BookFormat],
        wishable: [ReleaseFormat],
        awaitable: [ReleaseFormat],
        takesEveryFormat: Bool = false,
        language: BookLanguage? = nil,
        app: BookLanguage? = BookLanguage.app
    ) -> [AddMenuSection] {
        let isForeign = language.map { $0 != app } ?? false
        // The server awaits no recording of a drawn story.
        let isDrawn = taken.contains(where: \.isDrawn)
        return ReleaseFormat.allCases.compactMap { format in
            var section = AddMenuSection(
                format: format,
                taken: taken.first { ($0 == .audiobook) == (format == .audiobook) },
                wishes: wishable.contains(format),
                awaits: awaitable.contains(format)
            )
            if isForeign, format == .audiobook, section.wishes {
                section.wishes = false
                section.awaits = !isDrawn
            }
            guard section.taken != nil || section.wishes || section.awaits else { return nil }
            if takesEveryFormat, section.taken == nil { section.taken = format.bookFormat }
            return section
        }
    }
}

/// A row of a "+ Ajouter" section.
enum AddMenuRow: Hashable {
    case take
    /// "En cours": the scan only, the book in hand.
    case reading
    case read
    case wish
    /// "Ajouter aux envies" for an edition still to come: it is awaited.
    case await
}

extension ReleaseFormat {
    /// The book's format this edition stands for.
    var bookFormat: BookFormat { self == .audiobook ? .audiobook : .book }
}

/// The sections of a "+ Ajouter": « Livre » and « Livre audio », each holding
/// what the reader may do with the book in that format. One view for every
/// add menu — a discovery, a prize, a friend's book, a book's page, a scan —
/// so they all read the same. A row says nothing of the format: its
/// section's title does.
///
/// « Ne pas partager » heads them wherever the book may be taken
/// (`AddHiddenToggle`): whoever opens the menu holds the tick, outside it,
/// and sends it with the choice.
struct AddMenuSections: View {
    let sections: [AddMenuSection]
    /// "En cours" in the book's section: the scan, whose book is in hand.
    var offersReading = false
    /// The formats already on the wish list: their row is ticked and idle.
    var wished: Set<ReleaseFormat> = []
    /// The formats on the wish list already, from somewhere else: their row
    /// says so and stays live, a second wish bringing the book to the top.
    var wanted: Set<ReleaseFormat> = []
    /// « Ne pas partager », ticked. Friends see the wishes, so a wish cannot
    /// keep that promise: its row is idle meanwhile.
    @Binding var hidden: Bool
    /// Each row's accessibility identifier, as each screen named it.
    let identifier: (AddMenuRow, AddMenuSection) -> String
    let onChoose: (AddMenuRow, AddMenuSection) -> Void
    /// The reader knows the story and keeps no book of it. Given, "Déjà lu"
    /// asks first whether the book goes to the library (`asksHowKnown`), and
    /// « À l'écran » closes the menu. Nil for a book in hand, the scan's.
    var onKnown: ((KnownAs) -> Void)? = nil

    @Environment(\.howKnownAsk) private var howKnown

    var body: some View {
        if takesTheBook {
            Section { AddHiddenToggle(hidden: $hidden) }
        }
        ForEach(sections) { section in
            Section(section.format.bookFormat.label) {
                rows(section)
            }
        }
        if takesTheBook, let onKnown {
            Section("À l'écran") {
                Button("Déjà vu", systemImage: "tv") {
                    howKnown?.ask(HowKnownQuestion(kind: .seen, onKnown: onKnown))
                }
                .accessibilityIdentifier("add-seen")
            }
        }
    }

    /// Nothing to keep from friends where the book cannot be taken: no tick
    /// is drawn, and none left over idles the wishes.
    private var takesTheBook: Bool { sections.contains { $0.taken != nil } }

    @ViewBuilder
    private func rows(_ section: AddMenuSection) -> some View {
        let allowsWishes = !(hidden && takesTheBook)
        let format = section.format
        let isAudio = format == .audiobook
        if section.taken != nil {
            row(.take, section, isAudio ? String(localized: "À écouter") : String(localized: "À lire"), isAudio ? "headphones" : "book")
            if offersReading, !isAudio {
                row(.reading, section, String(localized: "En cours"), ReadingStatus.reading.symbol)
            }
            row(.read, section, isAudio ? String(localized: "Déjà écouté") : String(localized: "Déjà lu"), "checkmark")
        }
        if let wishRow = section.wishRow {
            let isWished = section.wishes && wished.contains(format)
            if !isWished, wanted.contains(format) {
                Button { onChoose(wishRow, section) } label: {
                    Text("Ajouter aux envies")
                    Text("Déjà dans vos envies")
                    Image(systemName: "bookmark.fill")
                }
                .accessibilityIdentifier(identifier(wishRow, section))
                .disabled(!allowsWishes)
            } else {
                row(wishRow, section, String(localized: "Ajouter aux envies"), isWished ? "checkmark" : "bookmark")
                    .disabled(isWished || !allowsWishes)
            }
        }
    }

    private func row(_ kind: AddMenuRow, _ section: AddMenuSection, _ title: String, _ symbol: String) -> some View {
        Button(title, systemImage: symbol) { choose(kind, section) }
            .accessibilityIdentifier(identifier(kind, section))
    }

    private func choose(_ kind: AddMenuRow, _ section: AddMenuSection) {
        guard kind == .read, let onKnown, let howKnown else { return onChoose(kind, section) }
        howKnown.ask(HowKnownQuestion(
            kind: .read(isAudio: section.format == .audiobook),
            onAdd: { onChoose(kind, section) },
            onKnown: onKnown
        ))
    }
}

#Preview("Menu « + Ajouter », audio déjà dans les envies") {
    Menu("Ajouter") {
        AddMenuSections(
            sections: AddMenuSection.of(taken: [.book], wishable: [.book, .audiobook], awaitable: [], takesEveryFormat: true),
            offersReading: true,
            wanted: [.audiobook],
            hidden: .constant(false),
            identifier: { _, _ in "" },
            onChoose: { _, _ in }
        )
    }
    .padding()
}

#Preview("Menu « + Ajouter », sans partage") {
    Menu("Ajouter") {
        AddMenuSections(
            sections: AddMenuSection.of(taken: [.book], wishable: [.book], awaitable: [.audiobook], takesEveryFormat: true),
            hidden: .constant(true),
            identifier: { _, _ in "" },
            onChoose: { _, _ in }
        )
    }
    .padding()
}
