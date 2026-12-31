import SwiftUI

/// Unfolds the large title of a page that takes one while it is on screen, as
/// an iPad turned upright or its sidebar closed brings it: the system leaves it
/// folded under the bar until the page is pulled down, and the page has no name
/// meanwhile. A page scrolled further down keeps it folded.
struct LargeTitleUnfold: UIViewControllerRepresentable {
    let hasLargeTitle: Bool
    /// Read as the title unfolds, never in a body: a scroll would rebuild it.
    let bar: ScrollBarState

    func makeUIViewController(context: Context) -> Controller {
        let controller = Controller(bar: bar)
        controller.hasLargeTitle = hasLargeTitle
        return controller
    }

    func updateUIViewController(_ controller: Controller, context: Context) {
        controller.take(hasLargeTitle)
    }

    final class Controller: UIViewController {
        fileprivate var hasLargeTitle = false
        private let bar: ScrollBarState
        /// Further than a large title is high.
        private static let pull: CGFloat = 80
        /// A title came that is still folded: under another page, it waits for
        /// this one to be back.
        private var isFolded = false
        private var unfolding: Task<Void, Never>?

        init(bar: ScrollBarState) {
            self.bar = bar
            super.init(nibName: nil, bundle: nil)
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

        override func viewDidLoad() {
            super.viewDidLoad()
            view.isUserInteractionEnabled = false
            view.backgroundColor = .clear
        }

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            if isFolded { unfoldSoon() }
        }

        func take(_ takesTitle: Bool) {
            guard takesTitle != hasLargeTitle else { return }
            hasLargeTitle = takesTitle
            isFolded = takesTitle
            unfolding?.cancel()
            if takesTitle { unfoldSoon() }
        }

        /// The bar takes the title in the layout that follows a turn, or the
        /// return to the page.
        private func unfoldSoon() {
            unfolding?.cancel()
            unfolding = Task { [weak self] in
                try? await Task.sleep(for: .milliseconds(60))
                if !Task.isCancelled { self?.unfold() }
            }
        }

        private func unfold() {
            guard let stack = navigationController, let page = stack.topViewController?.view,
                  view.isDescendant(of: page), let scroll = Self.pageScroll(in: page)
            else { return }
            isFolded = false
            guard !bar.isOffTop, !scroll.isTracking, !scroll.isDecelerating else { return }
            let folded = stack.navigationBar.frame.height
            UIView.animate(withDuration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.3) {
                stack.navigationBar.sizeToFit()
                stack.view.layoutIfNeeded()
                // A bar back from another page does not grow by itself: the
                // page pulled down a little brings its title, as a finger does.
                if stack.navigationBar.frame.height <= folded {
                    scroll.contentOffset.y -= Self.pull
                    stack.view.layoutIfNeeded()
                }
                scroll.contentOffset.y = -scroll.adjustedContentInset.top
            }
        }

        /// The one that fills the page, not a rail in it.
        static func pageScroll(in view: UIView) -> UIScrollView? {
            if let scroll = view as? UIScrollView, let window = view.window,
               scroll.bounds.height > window.bounds.height / 2 {
                return scroll
            }
            for child in view.subviews {
                if let found = pageScroll(in: child) { return found }
            }
            return nil
        }
    }
}
