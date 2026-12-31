import SwiftUI

extension View {
    /// Draws the whole window in that appearance, or in the phone's own when
    /// unspecified, fading from one to the other.
    ///
    /// On the window rather than through `preferredColorScheme`: a sheet already
    /// open, as the settings are, keeps its old scheme when that one goes back to nil.
    func windowAppearance(_ style: UIUserInterfaceStyle) -> some View {
        background(WindowAppearance(style: style).accessibilityHidden(true))
    }
}

private struct WindowAppearance: UIViewRepresentable {
    let style: UIUserInterfaceStyle

    func makeUIView(context: Context) -> WindowAppearanceView {
        let view = WindowAppearanceView()
        view.isUserInteractionEnabled = false
        view.style = style
        return view
    }

    func updateUIView(_ view: WindowAppearanceView, context: Context) {
        guard view.style != style else { return }
        view.style = style
        // Once SwiftUI is done updating: the window's new traits start another update.
        Task { view.fadeToStyle() }
    }
}

private final class WindowAppearanceView: UIView {
    var style: UIUserInterfaceStyle = .unspecified

    /// Before the first frame, so the app never opens in the other appearance.
    override func didMoveToWindow() {
        super.didMoveToWindow()
        window?.overrideUserInterfaceStyle = style
    }

    func fadeToStyle() {
        guard let window, window.overrideUserInterfaceStyle != style else { return }
        UIView.transition(
            with: window, duration: 0.3, options: [.transitionCrossDissolve, .allowUserInteraction]
        ) {
            window.overrideUserInterfaceStyle = self.style
        }
    }
}
