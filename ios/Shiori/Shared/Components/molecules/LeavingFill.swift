import SwiftUI

/// The white that says how long is left to take a choice back, laid over the
/// glass button that said it, the ink inverted where it passes: « Masqué »
/// drains towards the leading edge, the choice made of "+ Ajouter" fills from
/// it. Once the time is up, what the button belongs to leaves.
///
/// It only moves under the reader's eyes, and starts over when they come
/// back. Under VoiceOver or Switch Control nothing moves and nothing leaves by
/// itself: a few seconds are too short to come back to the button.
struct LeavingFill<Label: View>: View {
    enum Direction {
        /// Whole, then gone: a book turned down.
        case drains
        /// Nothing, then whole: a book taken.
        case fills
    }

    let isOn: Bool
    let direction: Direction
    let hiding: ActionToggle.Hiding
    /// The button's own label, drawn again in the inverted ink.
    @ViewBuilder let label: Label

    /// The time to take the choice back, and the part of it the button takes
    /// to widen, before the fill moves.
    private static var delay: TimeInterval { 5 }
    private static var widening: TimeInterval { 0.3 }

    @Environment(\.accessibilityVoiceOverEnabled) private var isVoiceOverOn
    @Environment(\.accessibilitySwitchControlEnabled) private var isSwitchControlOn
    @Environment(\.scenePhase) private var scenePhase
    /// Scrolled out of sight, the fill waits.
    @State private var isInSight = true
    /// How much of the time has gone.
    @State private var elapsed: CGFloat = 0

    var body: some View {
        label
            .foregroundStyle(Color(.systemBackground))
            .background(Color.primary)
            .mask { Rectangle().scaleEffect(x: direction == .drains ? 1 - elapsed : elapsed, anchor: .leading) }
            .opacity(isOn ? 1 : 0)
            .clipShape(.capsule)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
            .onScrollVisibilityChange(threshold: 0.5) { isInSight = $0 }
            .task(id: runs) { await run() }
    }

    /// Only under the reader's eyes: the page shown, the app in front.
    private var runs: Bool {
        isOn && hiding.isShown && isInSight && scenePhase == .active && !isVoiceOverOn && !isSwitchControlOn
    }

    /// Taken back, or the page left, the task is cancelled: nothing leaves.
    private func run() async {
        // Taken back, the white fades out as it stands.
        if isOn { elapsed = 0 }
        guard runs else { return }
        do {
            try await Task.sleep(for: .seconds(Self.widening))
            withAnimation(.linear(duration: Self.delay - Self.widening)) { elapsed = 1 }
            try await Task.sleep(for: .seconds(Self.delay - Self.widening))
        } catch { return }
        hiding.onHidden()
    }
}

#Preview {
    VStack(spacing: 20) {
        ForEach([true, false], id: \.self) { drains in
            let label = Text(verbatim: "Masqué").font(.headline).padding(.horizontal, 16).frame(minHeight: 50)
            label
                .background { Color.clear.glassEffect(.regular, in: .capsule) }
                .overlay { LeavingFill(isOn: true, direction: drains ? .drains : .fills, hiding: .init {}) { label } }
        }
    }
    .padding()
    .background(.indigo)
    .preferredColorScheme(.dark)
}
