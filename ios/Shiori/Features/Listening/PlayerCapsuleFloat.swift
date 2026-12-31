import SwiftUI

/// Floats the player's capsule at the foot of a tab's pages, where an iPad has
/// no bar to hold the phone's pill. Laid over the tab's own content rather
/// than over the tabs, in the middle of what the sidebar leaves of it.
struct PlayerCapsuleFloat: ViewModifier {
    @Environment(AudiblePlayer.self) private var player: AudiblePlayer?
    @Environment(\.playerPillPlacement) private var placement
    @Environment(\.playerBookRoute) private var route
    @Environment(\.hostTab) private var hostTab
    @Environment(\.activeTab) private var activeTab
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var isTyping = false
    /// Where the page starts in the window.
    @State private var pageEdge: CGFloat = 0

    /// Kept free on both sides for the large plus in the corner, where it is.
    private var sideMargin: CGFloat {
        TabSelection.addFloats(in: sizeClass) ? FloatingAddButton.side + FloatingAddButton.margin + 12 : 16
    }
    /// Its middle level with the plus's.
    private static let footMargin = FloatingAddButton.footMargin + (FloatingAddButton.side - PlayerCapsule.height) / 2

    /// What the sidebar covers of the page.
    private var covered: CGFloat { max(0, (placement?.sidebarEdge ?? 0) - pageEdge) }

    private var isShown: Bool {
        PlayerPillPlacement.floats(in: sizeClass) && player?.title != nil && !isTyping
    }

    func body(content: Content) -> some View {
        content
            // Its own room where the large plus leaves none.
            .transformEnvironment(\.pageFootRoom) { room in
                if isShown, room == 0 { room = PlayerCapsule.height + 16 }
            }
            .overlay(alignment: .bottom) {
                ZStack {
                    if isShown, let placement {
                        PlayerCapsuleScreen(onOpen: { placement.isPlayerOpen = true }) { bookID in
                            guard let hostTab else { return }
                            route?.open(bookID, on: hostTab)
                        }
                        .glassEffect(.regular.interactive(), in: .capsule)
                        .frame(maxWidth: PlayerCapsule.maxWidth)
                        // Under the player while it is open, so the sheet
                        // lands on it when it shrinks back.
                        .opacity(placement.isPlayerOpen ? 0 : 1)
                        .allowsHitTesting(!placement.isPlayerOpen)
                        .modifier(FrameReport(placement: placement, isActive: hostTab == activeTab))
                        .padding(.trailing, sideMargin)
                        .padding(.leading, covered > 0 ? covered + 16 : sideMargin)
                        .padding(.bottom, Self.footMargin)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                    }
                }
                .frame(maxWidth: .infinity)
                .onGeometryChange(for: CGFloat.self) { $0.frame(in: .global).minX } action: { pageEdge = $0 }
                .onChange(of: pageEdge) { reportPageEdge() }
                .onChange(of: activeTab, initial: true) { reportPageEdge() }
                .animation(.smooth, value: isShown)
                .animation(.smooth, value: covered)
                .ignoresSafeArea(.keyboard)
            }
            .onReceive(TypingNotice.publisher) { if UIDevice.current.userInterfaceIdiom == .pad { isTyping = $0 } }
    }

    /// Every tab opened knows where its page starts: only the one in front says it.
    private func reportPageEdge() {
        guard hostTab == activeTab, let placement, placement.pageEdge != pageEdge else { return }
        placement.pageEdge = pageEdge
    }
}

/// Every tab opened floats its own capsule: only the one in front says where
/// the player grows from.
private struct FrameReport: ViewModifier {
    let placement: PlayerPillPlacement
    let isActive: Bool
    @State private var frame: CGRect = .zero

    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: {
                frame = $0
                if isActive { placement.frame = $0 }
            }
            .onChange(of: isActive) { if isActive, !frame.isEmpty { placement.frame = frame } }
    }
}

/// The capsule on the app's one `AudiblePlayer`.
struct PlayerCapsuleScreen: View {
    @Environment(AudiblePlayer.self) private var player
    let onOpen: () -> Void
    let onOpenBook: (String) -> Void

    var body: some View {
        if let item = PlayerAccessory.Item(player: player) {
            PlayerCapsule(
                item: item,
                onOpen: onOpen,
                onTogglePlay: { player.togglePlayPause() },
                onSkipBack: { player.skip(by: -AudiblePlayer.skipInterval) },
                onSkipForward: { player.skip(by: AudiblePlayer.skipInterval) },
                onOpenBook: { if let bookID = player.title?.bookID { onOpenBook(bookID) } }
            )
            .equatable()
        }
    }
}
