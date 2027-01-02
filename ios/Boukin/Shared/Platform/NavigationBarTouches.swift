import SwiftUI

/// Lets the page's touches through its navigation bar while the bar shows
/// nothing. A clear bar still takes every tap on its whole width and scrolls
/// the page to its top with it: a button the page draws under it is never
/// reached, and SwiftUI has no word for that.
///
/// Only for the first page of a stack, whose bar holds no Back button, and
/// never in a split view, whose bar holds the system's sidebar button. The bar
/// is shared by every page of the stack: it takes its touches again before
/// another one comes over this one.
struct NavigationBarTouches: UIViewControllerRepresentable {
    let passThrough: Bool

    func makeUIViewController(context: Context) -> Controller { Controller() }

    func updateUIViewController(_ controller: Controller, context: Context) {
        controller.passThrough = passThrough
    }

    /// Taken out of a page that stays, it hears of no disappearance.
    static func dismantleUIViewController(_ controller: Controller, coordinator: ()) {
        controller.giveBack()
    }

    final class Controller: UIViewController {
        var passThrough = false {
            didSet { if passThrough != oldValue { apply() } }
        }
        private var isOnScreen = false
        /// The bar this page holds without its touches: once the page left the
        /// stack, nothing else leads back to it.
        private weak var held: UINavigationBar?
        private var watch: NSKeyValueObservation?

        override func viewDidLoad() {
            super.viewDidLoad()
            view.isUserInteractionEnabled = false
            view.backgroundColor = .clear
        }

        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            isOnScreen = true
            apply()
        }

        override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            isOnScreen = false
            apply()
        }

        private func apply() {
            giveBack()
            guard isOnScreen, passThrough,
                  let stack = navigationController, stack.viewControllers.count == 1,
                  splitViewController == nil
            else { return }
            let bar = stack.navigationBar
            held = bar
            bar.isUserInteractionEnabled = false
            // The stack gives the bar its touches again as each transition
            // ends, some time after this page appeared: taken back at once.
            watch = bar.observe(\.isUserInteractionEnabled) { bar, _ in
                MainActor.assumeIsolated {
                    if bar.isUserInteractionEnabled { bar.isUserInteractionEnabled = false }
                }
            }
        }

        /// Only a bar this page holds: the stack takes the touches of its bar
        /// away for its own transitions.
        func giveBack() {
            guard watch != nil else { return }
            // First, or it would undo the touches given back.
            watch = nil
            held?.isUserInteractionEnabled = true
            held = nil
        }
    }
}
