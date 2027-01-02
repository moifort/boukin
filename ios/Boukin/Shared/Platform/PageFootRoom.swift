import SwiftUI
import UIKit

extension EnvironmentValues {
    /// The room every page of a tab leaves at its foot for what floats over it:
    /// an iPad's large plus and player. Set once by `TabPage`.
    @Entry var pageFootRoom: CGFloat = 0
}

extension View {
    /// Has the navigation stack this page is in leave `pageFootRoom` at the foot
    /// of every page: a safe area padding set around a stack reaches none of its
    /// pages. Set on the root and on every page a stack may open on, since a
    /// root covered from the start never comes on screen.
    func leavesPageFootRoom() -> some View {
        modifier(LeavesPageFootRoom())
    }
}

private struct LeavesPageFootRoom: ViewModifier {
    @Environment(\.pageFootRoom) private var height

    func body(content: Content) -> some View {
        // Never switches while the app runs: nothing floats over a phone's pages.
        if UIDevice.current.userInterfaceIdiom == .pad {
            content.background { PageFootRoom(height: height).allowsHitTesting(false).accessibilityHidden(true) }
        } else {
            content
        }
    }
}

/// A plain view inside the stack, never a controller beside it: with one more
/// controller in the tab, the tab chosen again no longer finds the stack to take
/// back to its root.
private struct PageFootRoom: UIViewRepresentable {
    let height: CGFloat

    func makeUIView(context: Context) -> Probe { Probe() }

    func updateUIView(_ probe: Probe, context: Context) { probe.height = height }

    final class Probe: UIView {
        var height: CGFloat = 0 {
            didSet { apply() }
        }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            apply()
        }

        private func apply() {
            let responders = sequence(first: self as UIResponder, next: \.next)
            let page = responders.first { $0 is UIViewController } as? UIViewController
            guard let stack = page?.navigationController, stack.additionalSafeAreaInsets.bottom != height else { return }
            stack.additionalSafeAreaInsets.bottom = height
        }
    }
}
