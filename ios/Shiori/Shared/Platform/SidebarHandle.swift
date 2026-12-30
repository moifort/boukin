import SwiftUI
import UIKit

/// A hold on the iPad's sidebar it is drawn in, to close it once one of the
/// app's own rows has been chosen, as the system does for its tabs: SwiftUI
/// offers no way to.
@MainActor
final class SidebarHandle {
    fileprivate weak var view: UIView?

    /// Closes the sidebar where it covers the page; beside a page, held wide,
    /// it stays, as the system's own does.
    func closeOverPage() {
        guard let view, let window = view.window, window.bounds.width < window.bounds.height else { return }
        var responder: UIResponder? = view
        while let next = responder, !(next is UITabBarController) { responder = next.next }
        guard let sidebar = (responder as? UITabBarController)?.sidebar else { return }
        UIView.animate(springDuration: 0.35) { sidebar.isHidden = true }
    }
}

extension View {
    /// Tells the handle which sidebar this view stands in.
    func reaches(_ handle: SidebarHandle) -> some View {
        background { SidebarProbe(handle: handle) }
    }
}

private struct SidebarProbe: UIViewRepresentable {
    let handle: SidebarHandle

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        handle.view = view
        return view
    }

    func updateUIView(_ view: UIView, context: Context) { handle.view = view }
}
