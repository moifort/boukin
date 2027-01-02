import SwiftUI

extension View {
    /// Shows a page's first-time bubble, over the page and its bar: the first
    /// of `tips` whose day it is (`DiscoveryTips`) and whose button
    /// (`discoveryTipTarget`) is on the page. One an opening, and one on the
    /// whole screen. Applied by a Screen outside its `.toolbar`, so the
    /// buttons in the bar hear of it too. Only the bubble takes a touch: the
    /// page under it stays usable. `clearBar` is how much of the page's bar
    /// shows nothing, its button in sight under it.
    func discoveryTips(_ tips: [DiscoveryTip], clearBar: CGFloat = 0) -> some View {
        modifier(DiscoveryTipHost(order: tips, clearBar: clearBar))
    }
}

private struct DiscoveryTipHost: ViewModifier {
    let order: [DiscoveryTip]
    let clearBar: CGFloat

    @Environment(\.discoveryTips) private var given
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @State private var anchor = DiscoveryTipAnchor()
    @State private var page = UUID()
    @State private var isOnScreen = false
    @State private var shown: DiscoveryTip?
    @State private var offersAlerts = false
    @State private var stage: DiscoveryTipLayer.Stage = .inButton
    @State private var chosen: DiscoveryTipBubble.Choice?
    @State private var halos = 0
    /// The bubble of this opening came and went.
    @State private var isOver = false
    /// iOS is asking for the alerts: a second tap waits.
    @State private var isAsking = false

    private var tips: DiscoveryTips { given ?? .shared }

    /// What the bubble waits on: its button on the page, and the screen free.
    private struct Turn: Equatable {
        let tip: DiscoveryTip?
        let isFree: Bool
    }

    private var turn: Turn {
        let isWaiting = isOnScreen && shown == nil && !isOver
        return Turn(
            tip: isWaiting ? order.first { anchor.watched.contains($0) && anchor.present.contains($0) } : nil,
            isFree: tips.holder == nil
        )
    }

    func body(content: Content) -> some View {
        content
            .environment(\.discoveryTipAnchor, anchor)
            .background { TipProbeView(probe: anchor.page) }
            .overlay {
                if let shown, tips.holder == page {
                    DiscoveryTipLayer(
                        tip: shown,
                        anchor: anchor,
                        clearBar: clearBar,
                        offersAlerts: offersAlerts,
                        stage: stage,
                        chosen: chosen,
                        halos: halos,
                        onMeasured: open,
                        onChoice: choose,
                        onEscape: { Task { await leave() } }
                    )
                    // Heard before the page under it, not after its last cover.
                    .accessibilitySortPriority(1)
                }
            }
            .sensoryFeedback(.success, trigger: chosen) { _, chosen in chosen != nil }
            .onAppear {
                isOnScreen = true
                watch()
                if shown != nil { _ = tips.take(for: page) }
            }
            .onDisappear {
                isOnScreen = false
                tips.release(page)
            }
            // A page completed after it opened may show more.
            .onChange(of: order) { watch() }
            // Left open overnight: another day, another bubble.
            .onChange(of: scenePhase) { _, phase in if phase == .active { watch() } }
            // Used already, its button is let go: the next one may come.
            .onChange(of: order.filter(tips.isUnderstood)) { watch() }
            .onChange(of: anchor.withdrawn) { _, tip in
                if let tip, tip == shown, chosen == nil { Task { await leave() } }
            }
            // Understood without its "Compris": the reader did what it shows.
            .onChange(of: shown.map(tips.isUnderstood)) { _, isUnderstood in
                if isUnderstood == true, chosen == nil { Task { await leave() } }
            }
            // Back on the page while the one that covered it still held the screen.
            .onChange(of: tips.holder) { _, holder in
                if holder == nil, isOnScreen, shown != nil { _ = tips.take(for: page) }
            }
            .task(id: turn) { await show(turn) }
    }

    private func watch() {
        guard shown == nil, !isOver else { return }
        anchor.watched = Set(order.filter(tips.isWanted))
    }

    private func show(_ turn: Turn) async {
        guard let tip = turn.tip, turn.isFree else { return }
        try? await Task.sleep(for: tips.delay)
        guard !Task.isCancelled else { return }
        // The reader did what it shows before it came, or another page's came
        // first today: its button is let go.
        guard tips.isWanted(tip) else { return watch() }
        let offers = tip.endsInAnAlert ? await tips.mayAskForAlerts() : false
        // Understood from another page meanwhile, or this one left: a page gone
        // would hold the screen for good.
        guard !Task.isCancelled, isOnScreen, tips.isWanted(tip), tips.take(for: page) else { return }
        tips.noteShown(tip)
        offersAlerts = offers
        anchor.watched = [tip]
        shown = tip
        AccessibilityNotification.Announcement(
            "\(String(localized: tip.title)) \(String(localized: tip.message))"
        ).post()
    }

    /// Once the bubble knows its height, and so the side of the button it is on.
    private func open() {
        guard stage == .inButton else { return }
        withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .bouncy(duration: 0.42, extraBounce: 0.08)) {
            stage = .open
        }
    }

    private func choose(_ choice: DiscoveryTipBubble.Choice) {
        guard let tip = shown, chosen == nil, stage == .open, !isAsking else { return }
        switch choice {
        case .understood:
            Task { await close(tip, through: .understood) }
        case .alerts:
            isAsking = true
            Task {
                defer { isAsking = false }
                // Refused, the bubble leaves for this opening: what it shows
                // was not said to be understood.
                if await tips.askForAlerts() {
                    await close(tip, through: .alerts)
                } else {
                    await leave()
                }
            }
        }
    }

    /// The button ticks itself, the bubble goes back into the button it
    /// showed, which answers.
    private func close(_ tip: DiscoveryTip, through choice: DiscoveryTipBubble.Choice) async {
        guard chosen == nil else { return }
        tips.understand(tip)
        withAnimation(reduceMotion ? .easeOut(duration: 0.15) : .snappy(duration: 0.32)) { chosen = choice }
        try? await Task.sleep(for: .milliseconds(560))
        await leave()
        if !reduceMotion {
            anchor.answered += 1
            halos += 1
            try? await Task.sleep(for: .milliseconds(640))
        }
        end()
    }

    private func leave() async {
        guard stage != .backInButton else { return }
        withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .easeIn(duration: 0.34)) { stage = .backInButton }
        try? await Task.sleep(for: .milliseconds(reduceMotion ? 200 : 330))
        if chosen == nil { end() }
    }

    private func end() {
        isOver = true
        shown = nil
        anchor.watched = []
        tips.release(page)
    }
}

/// The bubble over the page, following its button. The only view that reads
/// where the button is: a scroll draws this alone again.
private struct DiscoveryTipLayer: View {
    enum Stage { case inButton, open, backInButton }

    let tip: DiscoveryTip
    let anchor: DiscoveryTipAnchor
    let clearBar: CGFloat
    let offersAlerts: Bool
    let stage: Stage
    let chosen: DiscoveryTipBubble.Choice?
    let halos: Int
    let onMeasured: () -> Void
    let onChoice: (DiscoveryTipBubble.Choice) -> Void
    let onEscape: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var height: CGFloat = 0

    var body: some View {
        GeometryReader { proxy in
            // The whole screen, from the part its bars leave: read here, where
            // the bars still count.
            let insets = proxy.safeAreaInsets
            let safe = proxy.frame(in: .global)
            let container = CGSize(
                width: safe.width + insets.leading + insets.trailing,
                height: safe.height + insets.top + insets.bottom
            )
            if let frame = anchor.frames[tip] {
                let target = frame.offsetBy(dx: insets.leading - safe.minX, dy: insets.top - safe.minY)
                let place = DiscoveryTipPlacement(
                    target: target,
                    height: height,
                    container: container,
                    insets: insets,
                    isInBar: tip.isInBar,
                    clearBar: clearBar
                )
                ZStack(alignment: .topLeading) {
                    if halos > 0 {
                        TipHalo(radius: tip == .longPress ? 4 : nil)
                            .frame(width: target.width, height: target.height)
                            .offset(x: target.minX, y: target.minY)
                    }
                    bubble(place)
                }
                .offset(x: -insets.leading, y: -insets.top)
            }
        }
    }

    private func bubble(_ place: DiscoveryTipPlacement) -> some View {
        let isShown = stage == .open && place.isTargetVisible
        return DiscoveryTipBubble(
            tip: tip,
            arrowX: place.isAdrift ? nil : place.arrowX,
            isAbove: place.isAbove,
            offersAlerts: offersAlerts,
            chosen: chosen,
            onChoice: onChoice
        )
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .frame(width: place.width)
        .onGeometryChange(for: CGFloat.self, of: \.size.height) { measured in
            height = measured
            // At the next turn: placed first, then opened.
            if measured > 0 { Task { onMeasured() } }
        }
        // Out of the arrow's tip, and back into it.
        .scaleEffect(
            reduceMotion || isShown ? 1 : (stage == .backInButton ? 0.04 : 0.6),
            anchor: UnitPoint(x: place.arrowX / max(place.width, 1), y: place.isAbove ? 1 : 0)
        )
        .opacity(isShown ? 1 : 0)
        .animation(.easeOut(duration: 0.2), value: place.isTargetVisible)
        .offset(x: place.origin.x, y: place.origin.y)
        .allowsHitTesting(isShown)
        .accessibilityHidden(!isShown)
        .accessibilityAction(.escape, onEscape)
    }
}

/// The ring that leaves the button as its bubble went back into it.
private struct TipHalo: View {
    /// The corners of what it leaves; nil for a round button or a capsule.
    let radius: CGFloat?

    @State private var isOut = false

    var body: some View {
        RoundedRectangle(cornerRadius: radius ?? 100, style: .circular)
            .stroke(Color.primary, lineWidth: 2.5)
            .padding(isOut ? -15 : 0)
            .opacity(isOut ? 0 : 0.75)
            .onAppear { withAnimation(.easeOut(duration: 0.62)) { isOut = true } }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

#Preview {
    NavigationStack {
        Text(verbatim: "Robin Hobb")
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.purple.gradient)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button("Préféré", systemImage: "heart") {}
                        .discoveryTipTarget([.author], barButton: ["Préféré"])
                }
            }
            .discoveryTips([.author])
    }
    .environment(\.discoveryTips, DiscoveryTips(defaults: nil))
}
