import SwiftUI

/// Puts the player's accessory in the tab view's bottom slot while a title is
/// playing or paused, and frees the slot otherwise.
struct PlayerAccessorySlot<Accessory: View>: ViewModifier {
    let player: AudiblePlayer
    let placement: PlayerPillPlacement
    @ViewBuilder let accessory: () -> Accessory

    func body(content: Content) -> some View {
        if #available(iOS 26.1, *) {
            content.tabViewBottomAccessory(isEnabled: player.title != nil) {
                slot
            }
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

    func isOverBar(of player: AudiblePlayer) -> Bool {
        player.title != nil && !isFolded
    }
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
