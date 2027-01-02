import SwiftUI

/// Puts the player's accessory in the tab view's bottom slot while a title is
/// playing or paused, and frees the slot otherwise: nothing plays, or the title
/// floats in its own capsule (`PlayerCapsuleFloat`).
struct PlayerAccessorySlot<Accessory: View>: ViewModifier {
    let player: AudiblePlayer
    let placement: PlayerPillPlacement
    @ViewBuilder let accessory: () -> Accessory
    @Environment(\.horizontalSizeClass) private var sizeClass

    func body(content: Content) -> some View {
        if #available(iOS 26.1, *) {
            content.tabViewBottomAccessory(isEnabled: player.title != nil && !PlayerPillPlacement.floats(in: sizeClass)) {
                slot
            }
        } else if UIDevice.current.userInterfaceIdiom == .pad {
            // The capsule floats there whatever the window's width.
            content
        } else {
            // iOS 26.0 cannot free the slot: an empty capsule waits there
            // until something plays.
            content.tabViewBottomAccessory { slot }
        }
    }

    private var slot: some View {
        accessory()
            .environment(player)
            .modifier(PlacementReport(placement: placement))
    }
}

/// Where the player's pill sits: on the tab bar, or in its row once the bar
/// has folded. An object of its own, read only by what floats over the bar, so
/// a fold in the middle of a scroll does not redraw every tab.
@MainActor @Observable
final class PlayerPillPlacement {
    fileprivate(set) var isFolded = false
    /// Where it sits in the window: the player grows out of it and goes back
    /// into it.
    var frame: CGRect = .zero
    /// Where an iPad's sidebar ends over the page, 0 while it is closed.
    var sidebarEdge: CGFloat = 0
    /// Where the page in front starts in the window: past 0 once the sidebar
    /// pushes it aside, still 0 under a sidebar that covers it. The system alone
    /// decides which, from the window's width.
    var pageEdge: CGFloat = 0
    /// Whether the sidebar stands beside the page rather than over it.
    var isSidebarBeside: Bool { sidebarEdge > 0 && pageEdge > 0 }
    /// Whether the window is wider than tall.
    var isWindowWide = false
    /// Whether the player is open over it.
    var isPlayerOpen = false

    /// Whether the title floats in a capsule of its own at the page's foot, on
    /// an iPad's whole screen, rather than in the system's slot over the bar.
    /// iOS 26.0 cannot free that slot, so an iPad there never uses it.
    static func floats(in sizeClass: UserInterfaceSizeClass?) -> Bool {
        guard UIDevice.current.userInterfaceIdiom == .pad else { return false }
        if #available(iOS 26.1, *) { return TabSelection.standAtTop(in: sizeClass) }
        return true
    }

    func isOverBar(of player: AudiblePlayer) -> Bool {
        player.title != nil && !isFolded
    }
}

extension EnvironmentValues {
    /// Set once for the whole app by `ContentView`; nil in previews.
    @Entry var playerPillPlacement: PlayerPillPlacement?
}

/// The system says the placement to the accessory alone: handed on from there.
private struct PlacementReport: ViewModifier {
    let placement: PlayerPillPlacement
    @Environment(\.tabViewBottomAccessoryPlacement) private var current

    func body(content: Content) -> some View {
        content.onChange(of: current, initial: true) { _, current in
            placement.isFolded = current == .inline
        }
    }
}
