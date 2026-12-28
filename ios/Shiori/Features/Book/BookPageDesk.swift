import SwiftUI

/// A book page put away to walk through the app: whose it is, how far it was
/// read, and how to draw it again.
@MainActor
struct PutAwayPage: Identifiable {
    /// The same for one book on one kind of page, from whatever list it opened.
    let id: String
    let cover: Book
    let scroll: PageScroll
    /// When it last came to the front, which orders the floating covers.
    var frontedAt = Date.now
    /// The page as it was: its view model travels with it, so what was made of
    /// the book there is still said.
    let page: AnyView
}

/// The book pages put away as floating covers, and the one taken up again over
/// the app. Owned by the signed-in root, as the scans are.
@MainActor
@Observable
final class BookPageDesk {
    /// How many pages wait at once: the oldest leaves for a fourth.
    static let limit = 3

    private(set) var open: PutAwayPage?
    /// The pages put away, the latest first.
    private(set) var paused: [PutAwayPage] = []

    /// Puts a page away. From a page pushed inside the one taken up again, that
    /// one goes too, right behind: it would hide the covers. Says whether this
    /// closed the page over the app, and the page asking with it.
    @discardableResult
    func putAway(_ page: PutAwayPage) -> Bool {
        let covering = open
        open = nil
        if let covering, covering.id != page.id { front(covering) }
        front(page)
        return covering != nil
    }

    /// The page taken up again, pulled down or in the way of what comes next.
    func putAwayOpen() {
        guard let page = open else { return }
        open = nil
        front(page)
    }

    /// Takes a page up again where it was left.
    func resume(_ id: PutAwayPage.ID) {
        guard open == nil, let index = paused.firstIndex(where: { $0.id == id }) else { return }
        var page = paused.remove(at: index)
        page.scroll.restore()
        page.frontedAt = .now
        open = page
    }

    /// The page open as it now stands, its cover just picked: what pulling it
    /// down puts away.
    func update(_ page: PutAwayPage) {
        guard open?.id == page.id else { return }
        open = page
    }

    /// Whether the page is put away or taken up again.
    func holds(_ id: PutAwayPage.ID) -> Bool {
        open?.id == id || paused.contains { $0.id == id }
    }

    /// Closed for good.
    func close(_ id: PutAwayPage.ID) {
        if open?.id == id { open = nil }
    }

    func dismiss(_ id: PutAwayPage.ID) {
        withAnimation(.smooth) { paused.removeAll { $0.id == id } }
    }

    private func front(_ page: PutAwayPage) {
        var page = page
        page.frontedAt = .now
        paused = Array(([page] + paused.filter { $0.id != page.id }).prefix(Self.limit))
    }
}

extension EnvironmentValues {
    /// The id of the page taken up again, inside its cover: the list under it
    /// may show the same book.
    @Entry var takenUpPage: PutAwayPage.ID? = nil
}

extension View {
    /// Gives a book page its « Réduire la fiche »: `page` draws it again, over
    /// whatever the reader is on by then. Nothing without a `cover` yet, nor
    /// where no desk holds the pages, as in a preview.
    ///
    /// Applied right on the page and its bar, under the screens it pushes:
    /// those would otherwise take its button and its scroll for theirs.
    func putsAway(_ id: String, cover: Book?, page: @escaping @MainActor () -> some View) -> some View {
        modifier(PutsAway(id: "page-\(id)", cover: cover, page: { AnyView(page()) }))
    }
}

private struct PutsAway: ViewModifier {
    let id: String
    let cover: Book?
    let page: @MainActor () -> AnyView

    @State private var ownScroll = PageScroll()
    @Environment(BookPageDesk.self) private var desk: BookPageDesk?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.detailClosing) private var closing
    @Environment(\.takenUpPage) private var takenUp

    func body(content: Content) -> some View {
        content
            .environment(\.pageScroll, desk == nil ? nil : scroll)
            .environment(\.putAwayPage, action)
            .onChange(of: cover) {
                if isResumed, let current { desk?.update(current) }
            }
    }

    /// Whether this is the page taken up again, not one pushed inside it.
    private var isResumed: Bool { takenUp == id && closing.showsCloseButton && desk?.open?.id == id }

    private var scroll: PageScroll {
        if isResumed, let resumed = desk?.open { resumed.scroll } else { ownScroll }
    }

    private var current: PutAwayPage? {
        cover.map { PutAwayPage(id: id, cover: $0, scroll: scroll, page: page()) }
    }

    private var action: PutAwayAction? {
        guard let desk, cover != nil else { return nil }
        return PutAwayAction {
            // Drawn now, while the screen is still there to be read.
            guard let current else { return }
            if !desk.putAway(current) { closing.close(dismiss) }
        }
    }
}

#if DEBUG
extension BookPageDesk {
    /// `-showcase-put-away 1|2|3`: that many pages put away.
    static var showcase: BookPageDesk {
        let desk = BookPageDesk()
        let ids = ["dungeon-crawler-carl-1", "cantos-hyperion-3", "dungeon-crawler-carl-5"]
        for book in ids.suffix(UserDefaults.standard.integer(forKey: "showcase-put-away")).compactMap(Showcase.book(id:)) {
            desk.putAway(PutAwayPage(id: "page-book-\(book.id)", cover: book, scroll: PageScroll(), page: AnyView(BookScreen(book: book))))
        }
        return desk
    }
}
#endif
