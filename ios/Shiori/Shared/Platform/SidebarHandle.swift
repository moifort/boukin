import SwiftUI
import UIKit

/// A hold on the iPad's sidebar it is drawn in, for what SwiftUI offers no way
/// to do: close it once one of the app's own rows has been chosen, as the system
/// does for its tabs, take the plate off the tab in front while one of those
/// rows is the page open, and colour that plate.
@MainActor
final class SidebarHandle {
    fileprivate weak var view: UIView?

    /// Closes the sidebar, for one that covers the page: beside it, it stays, as
    /// the system's own does.
    func close() {
        guard let view else { return }
        var responder: UIResponder? = view
        while let next = responder, !(next is UITabBarController) { responder = next.next }
        guard let sidebar = (responder as? UITabBarController)?.sidebar else { return }
        UIView.animate(springDuration: 0.35) { sidebar.isHidden = true }
    }
}

extension UIColor {
    /// The plate of the sidebar's selected row, under white words: grey in the
    /// dark, where the app's own tint is white. Given to the sidebar's list
    /// alone: as the tint of the tabs, it reached the bars and the dialogs of
    /// every page, whose buttons looked turned off.
    static let sidebarPlate = UIColor { UIColor(white: $0.userInterfaceStyle == .dark ? 0.45 : 0, alpha: 1) }
}

extension View {
    /// Tells the handle which sidebar this view stands in. `holdsSelection` says
    /// one of the app's own rows is the page open: the system's rows show none.
    func reaches(_ handle: SidebarHandle, holdsSelection: Bool = false) -> some View {
        background { SidebarProbe(handle: handle, holdsSelection: holdsSelection) }
    }
}

private struct SidebarProbe: UIViewRepresentable {
    let handle: SidebarHandle
    let holdsSelection: Bool

    func makeUIView(context: Context) -> SidebarSelection {
        let view = SidebarSelection()
        view.isUserInteractionEnabled = false
        handle.view = view
        return view
    }

    func updateUIView(_ view: SidebarSelection, context: Context) {
        handle.view = view
        view.holdsSelection = holdsSelection
    }
}

/// Takes the selection off the system's rows while the app's own hold it, and
/// gives it back after. The system selects its row again whenever it likes, the
/// same list opened twice included: the row is watched rather than told once.
/// Colours the system's plate too. Without a list to be found, both rows show as
/// selected, on a white plate in the dark.
private final class SidebarSelection: UIView {
    var holdsSelection = false {
        didSet { apply() }
    }
    private var taken: IndexPath?
    private var watches: [NSKeyValueObservation] = []

    private var list: UICollectionView? {
        var view: UIView? = superview
        while let next = view, !(next is UICollectionView) { view = next.superview }
        return view as? UICollectionView
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        apply()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        apply()
    }

    private func apply() {
        guard window != nil, let list else { return }
        if list.tintColor != .sidebarPlate { list.tintColor = .sidebarPlate }
        if holdsSelection {
            // Every row: a list opened from another tab has the system select the
            // library's, after the row it leaves.
            watches = list.visibleCells.map { row in
                row.observe(\.isSelected, options: .new) { [weak self] _, change in
                    guard change.newValue == true else { return }
                    // Once the system is done selecting it.
                    DispatchQueue.main.async { self?.apply() }
                }
            }
            guard let path = list.indexPathsForSelectedItems?.first else { return }
            taken = path
            list.deselectItem(at: path, animated: false)
        } else {
            watches = []
            guard let path = taken else { return }
            taken = nil
            guard list.indexPathsForSelectedItems?.isEmpty != false, path.section < list.numberOfSections,
                  path.item < list.numberOfItems(inSection: path.section) else { return }
            list.selectItem(at: path, animated: false, scrollPosition: [])
        }
    }
}
