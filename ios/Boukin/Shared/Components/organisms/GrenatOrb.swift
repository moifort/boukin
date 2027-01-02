import SwiftUI

/// Vinarium's garnet orb. Only the visible sphere participates in layout,
/// leaving the halo free to fade over the scan or the search sheet.
struct GrenatOrb: View {
    var size: CGFloat = 200

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @State private var visible = false

    var body: some View {
        Group {
            if GrenatOrbMetalView.isSupported {
                GrenatOrbMetalView(
                    isActive: visible && scenePhase == .active,
                    reduceMotion: reduceMotion
                )
                .frame(width: size * 1.76, height: size * 1.76)
            } else {
                ProgressView().controlSize(.large)
            }
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .onAppear { visible = true }
        .onDisappear { visible = false }
    }
}

#Preview("Scan") {
    GrenatOrb()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.black)
}

#Preview("Search") {
    GrenatOrb(size: 128)
        .padding(56)
        .background(.thinMaterial)
}
