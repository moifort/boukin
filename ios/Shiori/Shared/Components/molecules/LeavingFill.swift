import SwiftUI

/// The white that says how long is left to take a choice back, laid over the
/// glass button that said it, the ink inverted where it passes. It fills the
/// button from its leading edge, « Masqué » as much as the choice made of
/// "+ Ajouter". Once it is full, what the button belongs to leaves.
///
/// The reader who goes on to something else has made up their mind: a tap
/// anywhere but on the button, the next card, the app left, and the choice
/// stands at once. The page scrolled up or down says nothing: out of sight the
/// white waits, and starts over when they come back. Under VoiceOver or Switch
/// Control nothing moves and nothing leaves by itself: a few seconds are too
/// short to come back to the button, and `standsWhole` says how it looks
/// meanwhile.
struct LeavingFill<Label: View>: View {
    let isOn: Bool
    /// Where nothing counts down, the white stands whole: a toggle that is on
    /// is white, a choice made stays on glass.
    var standsWhole = false
    /// How far past its trailing edge the button still answers a touch.
    var trailingRoom: CGFloat = 0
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
    /// Settled before its time, a second white runs over the first: already on
    /// its way to the end, that one cannot be sent there faster.
    @State private var isWhole = false
    /// The choice stands where nothing leaves with it: the white stays whole.
    @State private var isSettled = false
    @State private var count = LeavingCount()
    @State private var latest = Latest()

    var body: some View {
        // What a wait ends with is the last one drawn, not the one it began
        // under: the line may have changed meanwhile.
        let _ = latest.onHidden = hiding.onHidden
        label
            .foregroundStyle(Color(.systemBackground))
            .background(Color.primary)
            .mask {
                ZStack {
                    Rectangle().scaleEffect(x: standsWhole && isUntimed ? 1 : elapsed, anchor: .leading)
                    Rectangle().scaleEffect(x: isWhole ? 1 : 0, anchor: .leading)
                }
            }
            .opacity(isOn ? 1 : 0)
            .clipShape(.capsule)
            .background {
                if isOn {
                    TouchesElsewhere(
                        isOn: !isUntimed && !isSettled, trailingRoom: trailingRoom,
                        onPlaced: { latest.place = $0 }, onTap: tapped
                    )
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
            .onScrollVisibilityChange(threshold: 0.5) { isInSight = $0 }
            .onChange(of: isOn, initial: true) { was, on in
                if !on {
                    count.takeBack()
                    isSettled = false
                } else if was, !hiding.leavesOnNextAction {
                    // A book's page opened on a choice already made: nothing
                    // is left to count.
                    stand()
                } else if !isUntimed {
                    // From the tap, not from the white: pressed half under the
                    // tab bar it waits, and the next action settles it still.
                    count.start()
                }
            }
            .onChange(of: isWatched, initial: true) { _, watched in
                count.isWatched = watched
                if !watched { wentAway() }
            }
            .onChange(of: scenePhase) { _, phase in
                if phase == .background, count.settle() {
                    // At once: nothing waits once the app is suspended.
                    if hiding.leavesOnNextAction { depart() } else { stand() }
                }
            }
            .task(id: runs) { await run() }
    }

    private var isUntimed: Bool { isVoiceOverOn || isSwitchControlOn }

    private var isWatched: Bool { hiding.isShown && isInSight }

    /// Only under the reader's eyes: the page shown, the app in front.
    private var runs: Bool {
        isOn && isWatched && scenePhase == .active && !isUntimed && !isSettled
    }

    /// Taken back, or the page left, the task is cancelled.
    private func run() async {
        // Started, or held: taken back, the white fades out as it stands.
        if runs || count.isOpen {
            elapsed = 0
            isWhole = false
        }
        guard runs else { return }
        count.start()
        do {
            try await Task.sleep(for: .seconds(Self.widening))
            withAnimation(.linear(duration: Self.delay - Self.widening)) { elapsed = 1 }
            try await Task.sleep(for: .seconds(Self.delay - Self.widening))
        } catch { return }
        if count.settle() { depart() }
    }

    /// A tap of the window. Elsewhere, it settles the choice — once what it
    /// was for is done: the button it pressed has answered, and a second tap
    /// that reached the button has taken the choice back.
    private func tapped(isOnButton: Bool) {
        guard !isOnButton else { return }
        Task {
            try? await Task.sleep(for: .milliseconds(80))
            if count.settle() { leave() }
        }
    }

    /// Out of sight: the next card or a page over this one settles the
    /// choice, but not the page scrolled past it, which would close up over
    /// what the reader is reading.
    private func wentAway() {
        guard !hiding.leavesOnNextAction || !hiding.isShown || latest.place?.isAwaySideways == true,
              count.settle() else { return }
        leave(unlessBack: true)
    }

    /// What the button belongs to leaves, the white whole; a book's own page
    /// stays, for the reader is at something on it.
    private func leave(unlessBack: Bool = false) {
        guard hiding.leavesOnNextAction else { return stand(animated: true) }
        withAnimation(.snappy) { isWhole = true }
        guard unlessBack else { return depart() }
        // Read now: a lazy row lets go of the card it scrolled away.
        let scrolls = latest.place?.scrolls ?? []
        Task {
            try? await scrolls.comeToRest()
            // Swiped back before the row came to rest: the white starts
            // over there.
            if !count.isWatched { depart() }
        }
    }

    private func depart() {
        if count.depart() { latest.onHidden() }
    }

    private func stand(animated: Bool = false) {
        count.takeBack()
        isSettled = true
        withAnimation(animated ? .snappy : nil) { isWhole = true }
    }
}

/// Where the button stands and what leaves with it, held for the tasks that
/// outlive a pass of the body.
@MainActor
private final class Latest {
    weak var place: TouchesElsewhere.Place?
    var onHidden: () -> Void = {}
}

/// Whether a choice may still be taken back. It is settled once, by the time
/// that ran out or by what the reader went on to, whichever comes first, and
/// what it belongs to leaves once, unless the choice was taken back or its
/// count started over in between.
@MainActor
final class LeavingCount {
    private enum Stage { case idle, open, leaving }
    private var stage = Stage.idle
    /// Under the reader's eyes, as last seen.
    var isWatched = true

    var isOpen: Bool { stage == .open }

    func start() { stage = .open }
    func takeBack() { stage = .idle }

    /// Says whether the choice was still open, and closes it.
    func settle() -> Bool {
        guard stage == .open else { return false }
        stage = .leaving
        return true
    }

    /// Says whether what was settled may leave now: true once.
    func depart() -> Bool {
        guard stage == .leaving else { return false }
        stage = .idle
        return true
    }
}

#Preview {
    let label = Text(verbatim: "Masqué").font(.headline).padding(.horizontal, 16).frame(minHeight: 50)
    label
        .background { Color.clear.glassEffect(.regular, in: .capsule) }
        .overlay { LeavingFill(isOn: true, hiding: .init {}) { label } }
        .padding()
        .background(.indigo)
        .preferredColorScheme(.dark)
}
