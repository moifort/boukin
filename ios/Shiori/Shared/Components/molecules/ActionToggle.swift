import SwiftUI

/// A round button that stands for a state the reader turns on and off: the
/// alerts of a series, a book turned down. Its symbol is the action and never
/// changes — the bell follows, the slashed eye says « Pas intéressé » — and
/// only its fill tells the state: glass off, white on. VoiceOver says what a
/// tap does.
///
/// The tap answers at once, before the server: the caller turns the state
/// over as soon as asked (optimistically), the fill turns over while the
/// symbol makes its gesture, and the phone taps back, firmer on than off. Should the
/// state fall back once the call settled, the server refused: the button
/// shakes with an error tap.
struct ActionToggle: View {
    let isOn: Bool
    /// The action, drawn in both states.
    let symbol: String
    /// Read by VoiceOver: what a tap does in each state.
    let turnOnLabel: LocalizedStringKey
    let turnOffLabel: LocalizedStringKey
    var size: CGFloat = 50
    /// What the symbol does once turned over, as it says it: a bell swings,
    /// an eye blinks. Nil bounces.
    var gesture: IconGesture? = nil
    /// Asked before turning the state off, in a dialog hung on the button,
    /// as "Supprimer" asks: the state only turns over once confirmed. Nil
    /// turns it off at once. Turning it on never asks.
    var turnOffConfirmation: LocalizedStringKey? = nil
    /// Set where turning it on takes away what the button belongs to: a page
    /// of the home's hero, a large card, a book's page. Nil keeps the round
    /// button.
    var hiding: Hiding? = nil
    let onToggle: (Bool) async -> Void

    /// The state as last drawn, read once the call settled: the struct's
    /// own `isOn` is the one from the tap.
    @State private var latest: Bool?
    @State private var refusals = 0
    @State private var turns = 0
    @State private var confirmsTurnOff = false

    /// The button once on, where it hides what it belongs to: it widens into
    /// « Masqué », whose white fill drains to say how long is left to take it
    /// back.
    struct Hiding {
        /// False where the row has no room for the word: the fill drains on
        /// the round button.
        var showsWord = true
        /// Whether what it belongs to is on screen: the fill only drains
        /// under the reader's eyes, and starts over when they come back.
        var isShown = true
        /// The time is up and the state still on: what it belongs to leaves.
        let onHidden: () -> Void
    }

    private var isShownOn: Bool { isOn }

    var body: some View {
        Button {
            if isShownOn, turnOffConfirmation != nil {
                confirmsTurnOff = true
            } else {
                turnOver()
            }
        } label: {
            if let hiding {
                HidingLabel(isOn: isShownOn, size: size, hiding: hiding) { icon }
            } else {
                icon
            }
        }
        .buttonStyle(style)
        .animation(.snappy, value: isShownOn)
        .onChange(of: isOn, initial: true) { _, on in latest = on }
        .refusalShake(trigger: refusals)
        .sensoryFeedback(trigger: isOn) { _, on in on ? .success : .impact(weight: .light) }
        .accessibilityLabel(Text(isShownOn ? turnOffLabel : turnOnLabel))
        .accessibilityAddTraits(isShownOn ? .isSelected : [])
        // Attached to the button: the dialog rises from the one that asked.
        .confirmationDialog(
            turnOffConfirmation ?? "",
            isPresented: $confirmsTurnOff,
            titleVisibility: .visible
        ) {
            Button(turnOffLabel, role: .destructive) { turnOver() }
            Button("Annuler", role: .cancel) {}
        }
    }

    private var icon: some View {
        Image(systemName: symbol)
            .font(size >= 44 ? .title3.weight(.medium) : .subheadline.weight(.semibold))
            .modifier(TurnEffect(gesture: gesture, turns: turns))
    }

    /// Where it hides, the label draws both fills itself: the white drains
    /// over the glass, and white held inside a glass comes out grey.
    private var style: ActionButtonStyle {
        hiding == nil
            ? ActionButtonStyle(fill: isShownOn ? .white : .glass, shape: .circle, height: size)
            : ActionButtonStyle(fill: .own, height: size, isBare: true)
    }

    private func turnOver() {
        let wanted = !isShownOn
        turns += 1
        let turn = turns
        Task {
            await onToggle(wanted)
            // The caller turned the state over at once; back where it
            // was once the call settled, the server said no. A frame's
            // wait lets the view take the settled state in first.
            try? await Task.sleep(for: .milliseconds(50))
            // Turned over again since, the state is that tap's to judge.
            if turn == turns, (latest ?? isOn) != wanted { refusals += 1 }
        }
    }
}

/// The label of a button that hides: the icon alone on glass while off; on,
/// « Masqué » beside it over a white fill that drains towards the leading edge
/// while the choice can be taken back, the ink inverted as it passes. Under
/// VoiceOver or Switch Control nothing drains and nothing leaves by itself:
/// a few seconds are too short to come back to the button.
private struct HidingLabel<Icon: View>: View {
    let isOn: Bool
    let size: CGFloat
    let hiding: ActionToggle.Hiding
    @ViewBuilder let icon: Icon

    /// The time to take the choice back, and the part of it the button takes
    /// to widen, before the fill moves.
    private static var delay: TimeInterval { 5 }
    private static var widening: TimeInterval { 0.3 }

    @Environment(\.accessibilityVoiceOverEnabled) private var isVoiceOverOn
    @Environment(\.accessibilitySwitchControlEnabled) private var isSwitchControlOn
    @Environment(\.scenePhase) private var scenePhase
    /// Scrolled out of sight, the fill waits.
    @State private var isInSight = true
    /// How much of the white is left.
    @State private var remaining: CGFloat = 1

    var body: some View {
        label
            .background { Color.clear.glassEffect(.regular, in: .capsule) }
            .overlay {
                label
                    .foregroundStyle(Color(.systemBackground))
                    .background(Color.primary)
                    .mask { Rectangle().scaleEffect(x: remaining, anchor: .leading) }
                    .opacity(isOn ? 1 : 0)
                    .clipShape(.capsule)
                    .accessibilityHidden(true)
            }
            // "+ Ajouter" gone, the button stands further left than the eye
            // pressed: a second tap on the same spot still takes it back.
            .contentShape(TrailingRoom(width: isOn && hiding.showsWord ? size * 1.2 : 0))
            .onScrollVisibilityChange(threshold: 0.5) { isInSight = $0 }
            .task(id: drains) { await drain() }
    }

    /// Only under the reader's eyes: the page shown, the app in front.
    private var drains: Bool {
        isOn && hiding.isShown && isInSight && scenePhase == .active && !isVoiceOverOn && !isSwitchControlOn
    }

    /// On a card, beside its small "+ Ajouter": the same type and margins.
    private var isSmall: Bool { size < 44 }

    private var label: some View {
        HStack(spacing: isSmall ? 5 : 8) {
            icon
            if isOn, hiding.showsWord {
                Text("Masqué")
                    .font(isSmall ? .caption.weight(.semibold) : .headline)
                    .transition(.opacity)
            }
        }
        .lineLimit(1)
        .fixedSize()
        .padding(.horizontal, isOn && hiding.showsWord ? (isSmall ? 10 : 16) : 0)
        .frame(minWidth: size, minHeight: size)
    }

    /// Taken back, or the page left, the task is cancelled: nothing leaves.
    private func drain() async {
        // Taken back, the white fades out as it stands.
        if isOn { remaining = 1 }
        guard drains else { return }
        do {
            try await Task.sleep(for: .seconds(Self.widening))
            withAnimation(.linear(duration: Self.delay - Self.widening)) { remaining = 0 }
            try await Task.sleep(for: .seconds(Self.delay - Self.widening))
        } catch { return }
        hiding.onHidden()
    }
}

/// The button's bounds, wider on the trailing side.
private struct TrailingRoom: Shape {
    let width: CGFloat

    func path(in rect: CGRect) -> Path {
        Path(CGRect(x: rect.minX, y: rect.minY, width: rect.width + width, height: rect.height))
    }
}

/// The symbol's move once turned over: its own gesture, else a bounce.
private struct TurnEffect: ViewModifier {
    let gesture: IconGesture?
    let turns: Int

    func body(content: Content) -> some View {
        if let gesture {
            content.iconGesture(gesture, trigger: turns)
        } else {
            content.symbolEffect(.bounce, options: .nonRepeating, value: turns)
        }
    }
}

#Preview("Masqué") {
    @Previewable @State var on = false
    ActionToggle(
        isOn: on, symbol: "eye.slash", turnOnLabel: "Ne plus afficher", turnOffLabel: "Afficher à nouveau",
        gesture: .blink, hiding: .init { on = false }
    ) { on = $0 }
        .padding()
        .background(.indigo)
}

#Preview {
    @Previewable @State var on = false
    HStack(spacing: 16) {
        ActionToggle(isOn: on, symbol: "bell", turnOnLabel: "Suivre", turnOffLabel: "Ne plus suivre", gesture: .swing, turnOffConfirmation: "Ne plus suivre la série ?") {
            on = $0
        }
        ActionToggle(isOn: true, symbol: "eye.slash", turnOnLabel: "Pas intéressé", turnOffLabel: "Ça m'intéresse finalement") { _ in }
        ActionToggle(isOn: false, symbol: "eye.slash", turnOnLabel: "Pas intéressé", turnOffLabel: "Ça m'intéresse finalement") { _ in }
    }
    .padding()
    .background(.indigo)
}
