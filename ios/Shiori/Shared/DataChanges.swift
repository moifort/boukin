import SwiftUI

extension Notification.Name {
    /// Something in the library changed on the server: a book added, corrected,
    /// rated, removed, a saga hearted, an import landed. Posted after every
    /// mutation that came back, so a list left open on another tab redraws
    /// itself before the reader gets back to it, and the dashboard's figures
    /// move with the edit that moved them.
    ///
    /// One name for everything on purpose: the lists are cheap to refetch and
    /// the alternative — naming what changed and having every screen decide
    /// whether it cares — is where stale rows come from.
    ///
    /// The one refinement: a write to a single book or a single saga carries
    /// a `DataChange` as the notice's object, so a list that knows what it
    /// has open can patch that one row instead of reloading. A notice with no
    /// object may have changed anything.
    static let shioriDataDidChange = Notification.Name("ShioriDataDidChange")

    /// The first lookup of an author, a narrator or an influencer found their
    /// face: no mutation says so, and the list their page was opened from
    /// still draws their initials.
    static let shioriPortraitFound = Notification.Name("ShioriPortraitFound")
}

extension NotificationCenter {
    /// Says a first lookup found a face, when it found one.
    func announcePortrait(_ url: URL?) {
        guard url != nil else { return }
        post(name: .shioriPortraitFound, object: nil)
    }
}

extension View {
    /// Reads the screen again on a change notice with no object: the return
    /// to the front posts one, as an import does, and either may have moved
    /// what the screen shows. A page left open — a book, a saga, an author —
    /// then shows what the Kindle sync or the release watch wrote meanwhile.
    /// The reload keeps what is drawn until the answer comes, and defers until
    /// the screen's tab is on screen so hidden tabs do not refetch in the dark.
    func reloadsOnWideChange(_ reload: @escaping @MainActor () async -> Void) -> some View {
        reloadsOnNotice(.shioriDataDidChange, wideOnly: true, reload)
    }

    /// Reads the screen again whenever `.shioriDataDidChange` fires, immediately
    /// if its tab is visible and lazily the moment the reader switches back to
    /// it otherwise.
    func reloadsOnDataChange(_ reload: @escaping @MainActor () async -> Void) -> some View {
        reloadsOnNotice(.shioriDataDidChange, wideOnly: false, reload)
    }

    /// Reads the screen again on any change notification, deferring while the
    /// enclosing tab is off screen.
    func reloadsOnNotice(
        _ name: Notification.Name,
        wideOnly: Bool = false,
        _ reload: @escaping @MainActor () async -> Void
    ) -> some View {
        modifier(ReloadOnNotice(name: name, wideOnly: wideOnly, reload: reload))
    }
}

/// Defers reloads for hidden tabs so a single edit or foreground return does
/// not fire parallel GraphQL requests, snapshot writes and cover prefetches
/// for every tab the reader is not looking at.
private struct ReloadOnNotice: ViewModifier {
    let name: Notification.Name
    let wideOnly: Bool
    let reload: @MainActor () async -> Void

    @Environment(\.hostTab) private var hostTab
    @Environment(\.activeTab) private var activeTab
    @State private var hasPendingReload = false

    private var isTabVisible: Bool {
        hostTab == nil || activeTab == nil || hostTab == activeTab
    }

    func body(content: Content) -> some View {
        content
            .onReceive(NotificationCenter.default.publisher(for: name)) { notice in
                if wideOnly, notice.object != nil { return }
                if isTabVisible {
                    Task { await reload() }
                } else {
                    hasPendingReload = true
                }
            }
            .onChange(of: isTabVisible) { _, visible in
                guard visible, hasPendingReload else { return }
                hasPendingReload = false
                Task { await reload() }
            }
    }
}

/// What a single write changed, when it changed one thing.
enum DataChange: Hashable, Sendable {
    /// One book: its fields, its status, its saga — or the book is gone.
    case book(id: String)
    /// One saga, in every edition: the reader's rating, heart, count of
    /// volumes, whether they follow it, its catalogue — or the saga is gone.
    case series(id: String)
}
