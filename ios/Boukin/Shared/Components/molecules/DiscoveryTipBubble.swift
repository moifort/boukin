import SwiftUI

/// Where a bubble stands around the button it points at: under it, above when
/// the screen ends too soon, never closer than 8 pt to a side.
struct DiscoveryTipPlacement: Equatable {
    /// From the button to the arrow's tip.
    static let gap: CGFloat = 4
    static let margin: CGFloat = 8
    static let maxWidth: CGFloat = 312

    let width: CGFloat
    let origin: CGPoint
    /// The arrow's tip, from the bubble's leading edge.
    let arrowX: CGFloat
    let isAbove: Bool
    /// It fits on neither side of the button, in very large text or a low
    /// window: it lies over the page whole, its buttons in reach, no arrow.
    let isAdrift: Bool
    /// The button is in sight: scrolled under a bar, it takes its bubble away.
    let isTargetVisible: Bool

    /// - Parameters:
    ///   - target: the button, in the container's coordinates.
    ///   - height: the bubble's own, its arrow included.
    ///   - clearBar: how much of the bar at the top is clear, the button in
    ///     sight through it.
    init(
        target: CGRect, height: CGFloat, container: CGSize, insets: EdgeInsets, isInBar: Bool,
        clearBar: CGFloat = 0
    ) {
        width = max(0, min(Self.maxWidth, container.width - 2 * Self.margin))
        let x = max(Self.margin, min(container.width - width - Self.margin, target.midX - width / 2))
        arrowX = max(DiscoveryTipShape.radius + 8, min(width - DiscoveryTipShape.radius - 8, target.midX - x))
        let floor = container.height - insets.bottom - Self.margin
        let below = target.maxY + Self.gap
        let above = target.minY - Self.gap - height
        let fitsBelow = below + height <= floor
        isAbove = !fitsBelow && above >= insets.top
        isAdrift = !fitsBelow && !isAbove
        origin = CGPoint(x: x, y: isAdrift ? max(insets.top, floor - height) : isAbove ? above : below)
        isTargetVisible = isInBar
            || (target.midY > insets.top - clearBar && target.midY < container.height - insets.bottom)
    }
}

/// The bubble's outline: a rounded rectangle and its arrow, one shape, so the
/// blur runs through both. The arrow takes the first or last 11 pt of the
/// bounds: the blur is drawn inside them.
struct DiscoveryTipShape: Shape {
    static let radius: CGFloat = 24
    static let arrowHeight: CGFloat = 11

    /// Nil draws none: the bubble points at nothing.
    let arrowX: CGFloat?
    let isAbove: Bool

    func path(in bounds: CGRect) -> Path {
        var rect = bounds
        rect.size.height -= Self.arrowHeight
        if !isAbove { rect.origin.y += Self.arrowHeight }
        let radius = min(Self.radius, rect.height / 2)
        let base = isAbove ? rect.maxY : rect.minY
        // Into the rectangle by a point, so the two outlines meet.
        let inside: CGFloat = isAbove ? -1 : 1
        let tip = base + (isAbove ? Self.arrowHeight : -Self.arrowHeight)
        let body = Path(roundedRect: rect, cornerRadius: radius, style: .continuous)
        guard let arrowX else { return body }
        let x = rect.minX + arrowX
        var arrow = Path()
        arrow.move(to: CGPoint(x: x - 13, y: base + inside))
        arrow.addLine(to: CGPoint(x: x - 13, y: base))
        arrow.addCurve(
            to: CGPoint(x: x, y: tip),
            control1: CGPoint(x: x - 7, y: base), control2: CGPoint(x: x - 4, y: tip)
        )
        arrow.addCurve(
            to: CGPoint(x: x + 13, y: base),
            control1: CGPoint(x: x + 4, y: tip), control2: CGPoint(x: x + 7, y: base)
        )
        arrow.addLine(to: CGPoint(x: x + 13, y: base + inside))
        arrow.closeSubpath()
        return body.union(arrow)
    }
}

/// The blurred bubble that shows a feature the first time its button is seen:
/// what it does in a line, and "Compris", which contracts into a circle and
/// ticks itself. Where the feature ends in a notification, "Activer les
/// alertes" leads and "Compris" stands beside it, under it in large text.
struct DiscoveryTipBubble: View {
    enum Choice { case understood, alerts }

    let tip: DiscoveryTip
    /// The arrow's tip, from the leading edge, and the side it is on.
    let arrowX: CGFloat?
    let isAbove: Bool
    let offersAlerts: Bool
    /// The button pressed: it ticks itself while the bubble closes.
    let chosen: Choice?
    let onChoice: (Choice) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: tip.symbol)
                    .font(.title3.weight(.medium))
                    // Wider than its column in large text, never over the words.
                    .frame(minWidth: 26)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(tip.title).font(.subheadline.weight(.semibold))
                    Text(tip.message).font(.subheadline).opacity(0.82)
                }
                .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 4)
            .accessibilityElement(children: .combine)
            buttons
        }
        .padding(.top, 15)
        .padding([.horizontal, .bottom], 12)
        .foregroundStyle(.primary)
        .padding(isAbove ? .bottom : .top, DiscoveryTipShape.arrowHeight)
        // A plain blur, flat on the page: glass would draw a rim and a shadow.
        .background { DiscoveryTipShape(arrowX: arrowX, isAbove: isAbove).fill(.regularMaterial) }
        // A tap beside the buttons stays on the bubble, off the cover under it.
        .contentShape(DiscoveryTipShape(arrowX: arrowX, isAbove: isAbove))
        .onTapGesture {}
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("discovery-tip")
    }

    @ViewBuilder private var buttons: some View {
        if offersAlerts {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) {
                    understood(leads: false, spans: false)
                    alerts
                }
                VStack(spacing: 8) {
                    alerts
                    understood(leads: false, spans: true)
                }
            }
        } else {
            understood(leads: true, spans: true)
        }
    }

    private func understood(leads: Bool, spans: Bool) -> some View {
        Button { onChoice(.understood) } label: { Text("Compris") }
            .buttonStyle(TipButtonStyle(leads: leads, spans: spans, stage: stage(of: .understood)))
            .accessibilityIdentifier("discovery-tip-understood")
    }

    private var alerts: some View {
        Button { onChoice(.alerts) } label: { Text("Activer les alertes") }
            .buttonStyle(TipButtonStyle(leads: true, spans: true, stage: stage(of: .alerts)))
            .accessibilityIdentifier("discovery-tip-alerts")
    }

    private func stage(of choice: Choice) -> TipButtonStyle.Stage {
        guard let chosen else { return .idle }
        return chosen == choice ? .ticked : .gone
    }
}

/// A button lying on the bubble's blur: its own fill, no glass.
/// Pressed, it contracts into a circle in its place and draws its tick.
private struct TipButtonStyle: ButtonStyle {
    enum Stage { case idle, ticked, gone }

    /// The solid one; the other is a veil on the blur.
    let leads: Bool
    let spans: Bool
    let stage: Stage

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static let side: CGFloat = 40

    private var isTicked: Bool { stage == .ticked }
    /// Contracted into a circle; under "Reduce Motion" the tick only fades in.
    private var isRound: Bool { isTicked && !reduceMotion }
    private var isSolid: Bool { leads || isTicked }

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.semibold))
            .multilineTextAlignment(.center)
            .scaleEffect(isRound ? 0.7 : 1)
            .opacity(isTicked ? 0 : 1)
            .padding(.horizontal, 16)
            .padding(.vertical, 6)
            .frame(maxWidth: spans ? .infinity : nil, minHeight: Self.side)
            .background {
                Capsule()
                    .fill(Color.primary.opacity(isSolid ? 1 : 0.14))
                    .frame(maxWidth: isRound ? Self.side : .infinity, maxHeight: isRound ? Self.side : .infinity)
            }
            .overlay {
                TickShape()
                    .trim(from: 0, to: isTicked || reduceMotion ? 1 : 0)
                    .stroke(style: StrokeStyle(lineWidth: 2.6, lineCap: .round, lineJoin: .round))
                    .frame(width: 22, height: 22)
                    .opacity(isTicked ? 1 : 0)
                    .animation(isRound ? .easeOut(duration: 0.24).delay(0.17) : nil, value: isTicked)
            }
            .foregroundStyle(isSolid ? Color(.systemBackground) : Color.primary)
            .contentShape(.capsule)
            .opacity(stage == .gone ? 0 : 1)
            .allowsHitTesting(stage == .idle)
            .pressEffect(isPressed: configuration.isPressed, depth: 0.96)
    }
}

private struct TickShape: Shape {
    func path(in rect: CGRect) -> Path {
        let at = { (x: CGFloat, y: CGFloat) in
            CGPoint(x: rect.minX + rect.width * x / 24, y: rect.minY + rect.height * y / 24)
        }
        var path = Path()
        path.move(to: at(5.5, 12.8))
        path.addLine(to: at(9.8, 17))
        path.addLine(to: at(18.5, 7.6))
        return path
    }
}

#Preview("Bulles") {
    ScrollView {
        VStack(spacing: 34) {
            ForEach(DiscoveryTip.allCases, id: \.self) { tip in
                DiscoveryTipBubble(
                    tip: tip, arrowX: 230, isAbove: false, offersAlerts: tip.endsInAnAlert, chosen: nil
                ) { _ in }
            }
            DiscoveryTipBubble(tip: .series, arrowX: 156, isAbove: true, offersAlerts: false, chosen: nil) { _ in }
        }
        .frame(width: 312)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 30)
    }
    .background(LinearGradient(colors: [.orange, .purple, .blue], startPoint: .top, endPoint: .bottom))
}

#Preview("Compris") {
    @Previewable @State var chosen: DiscoveryTipBubble.Choice?
    DiscoveryTipBubble(tip: .series, arrowX: 230, isAbove: false, offersAlerts: true, chosen: chosen) { choice in
        withAnimation(.snappy) { chosen = choice }
    }
    .frame(width: 312)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(.purple)
}

#Preview("Grand texte") {
    DiscoveryTipBubble(tip: .awaitAudio, arrowX: 230, isAbove: false, offersAlerts: true, chosen: nil) { _ in }
        .frame(width: 312)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.purple)
        .dynamicTypeSize(.accessibility2)
}
