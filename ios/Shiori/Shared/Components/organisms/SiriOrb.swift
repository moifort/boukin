import SwiftUI

/// The indeterminate wait for a cover, a shelf or a title. Vinarium's
/// SiriLoader motion and vector layers (Amos Gyamfi's ListeningSiriAnimation,
/// GetStream/purposeful-ios-animations), tinted and added as light.
struct SiriOrb: View {
    /// The layout footprint. The luminous centre takes roughly two thirds of it.
    var size: CGFloat = 248

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.colorScheme) private var colorScheme
    @State private var start = Date.now

    /// A 640 pt stage, including the transparent margins of the shadow.
    private var stageSize: CGFloat { size * 360 / 248 }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: reduceMotion || scenePhase != .active)) { context in
            let t = reduceMotion ? 0.5 : phase(at: context.date)
            let artwork = stage(phase: t)
            artwork
                .mask {
                    // In light mode only the luminous parts should cover the
                    // sheet. In dark mode keep the weaker colours as well.
                    artwork
                        .brightness(colorScheme == .dark ? 0.5 : 0)
                        .luminanceToAlpha()
                        .mask { fadeToRound }
                }
        }
        .frame(width: size, height: size)
        .blendMode(colorScheme == .dark ? .screen : .normal)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private var fadeToRound: some View {
        RadialGradient(
            stops: [
                .init(color: .black, location: 0.38),
                .init(color: .clear, location: 0.61),
            ],
            center: .center,
            startRadius: 0,
            endRadius: stageSize / 2
        )
    }

    /// The midpoint also serves as the still pose. A cosine brings the
    /// layers to rest at both ends of a continuous 24-second round trip.
    private func phase(at date: Date) -> Double {
        let cycle = date.timeIntervalSince(start) / 24 + 0.25
        return (1 - cos(2 * .pi * cycle)) / 2
    }

    private func mix(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }

    private func layer(
        _ name: String, _ tint: Color, opacity: Double = 1, spin: (Double, Double), phase t: Double
    ) -> some View {
        Image("Siri/\(name)")
            .opacity(opacity)
            .saturation(0.35)
            .colorMultiply(tint)
            .saturation(1.8)
            .rotationEffect(.degrees(mix(spin.0, spin.1, t)))
            .hueRotation(.degrees(mix(-8, 8, t)))
    }

    /// Confine the additive blend to the local black stage before keying
    /// out its background, so the surrounding sheet never affects the hues.
    private func stage(phase t: Double) -> some View {
        ZStack {
            Image("Siri/shadow").opacity(0.25)
            Image("Siri/icon-bg").opacity(0.08)
            layer("pink-top", Color(red: 1, green: 0.18, blue: 0.30), opacity: 0.88, spin: (320, -360), phase: t)
            layer("pink-left", Color(red: 1, green: 0.10, blue: 0.36), spin: (-360, 180), phase: t)
            layer("blue-middle", Color(red: 0.11, green: 0.43, blue: 1), opacity: 0.72, spin: (-360, 420), phase: t)
                .rotation3DEffect(.degrees(75), axis: (x: mix(1, 5, t), y: 0, z: 0))
            layer("blue-right", Color(red: 0.16, green: 0.41, blue: 1), opacity: 0.9, spin: (-360, 420), phase: t)
                .rotation3DEffect(.degrees(75), axis: (x: 1, y: 0, z: mix(-5, 15, t)))
            layer("intersect", Color(red: 1, green: 0.14, blue: 0.29), opacity: 0.57, spin: (30, -420), phase: t)
                .rotation3DEffect(.degrees(15), axis: (x: 1, y: 1, z: 1), perspective: mix(5, -5, t))
            layer("green-right", Color(red: 0.06, green: 0.94, blue: 0.73), opacity: 0.7, spin: (-180, 480), phase: t)
                .rotation3DEffect(.degrees(15), axis: (x: 1, y: mix(-1, 1, t), z: 0), perspective: mix(-1, 1, t))
            layer("green-left", Color(red: 0.14, green: 0.87, blue: 0.94), opacity: 0.48, spin: (240, -480), phase: t)
                .rotation3DEffect(.degrees(75), axis: (x: 1, y: mix(-5, 15, t), z: 0))
            layer("bottom-pink", Color(red: 1, green: 0.27, blue: 0.38), spin: (400, -360), phase: t)
                .opacity(0.25)
                .blendMode(.multiply)
                .rotation3DEffect(.degrees(75), axis: (x: 5, y: mix(1, -45, t), z: 0))
            Image("Siri/highlight")
                .opacity(0.36)
                .scaleEffect(0.64)
                .rotationEffect(.degrees(mix(360, 250, t)))
                .hueRotation(.degrees(mix(-8, 8, t)))
        }
        .blendMode(.plusLighter)
        .scaleEffect(stageSize / 640)
        .frame(width: stageSize, height: stageSize)
        .background(.black)
        .compositingGroup()
    }
}

#Preview("Dark") {
    SiriOrb().frame(maxWidth: .infinity, maxHeight: .infinity).background(.black).preferredColorScheme(.dark)
}

#Preview("Light sheet") {
    SiriOrb(size: 166).preferredColorScheme(.light)
}
