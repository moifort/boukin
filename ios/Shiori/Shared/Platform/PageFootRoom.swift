import SwiftUI
import UIKit

extension View {
    /// Leaves room at the foot of every page of the navigation stack inside,
    /// pushed ones included, for what floats over them: a safe area padding set
    /// around a stack reaches none of its pages.
    func pageFootRoom(_ height: CGFloat) -> some View {
        background { PageFootRoom(height: height).allowsHitTesting(false).accessibilityHidden(true) }
    }
}

private struct PageFootRoom: UIViewControllerRepresentable {
    let height: CGFloat

    func makeUIViewController(context: Context) -> Controller { Controller() }

    func updateUIViewController(_ controller: Controller, context: Context) {
        controller.height = height
    }

    final class Controller: UIViewController {
        var height: CGFloat = 0 {
            didSet { if height != oldValue { apply() } }
        }

        override func didMove(toParent parent: UIViewController?) {
            super.didMove(toParent: parent)
            apply()
        }

        override func viewIsAppearing(_ animated: Bool) {
            super.viewIsAppearing(animated)
            apply()
        }

        /// The stack may join the tab after this view, or be built again.
        override func viewDidLayoutSubviews() {
            super.viewDidLayoutSubviews()
            apply()
            DispatchQueue.main.async { [weak self] in self?.apply() }
        }

        private func apply() {
            guard let parent else { return }
            for stack in Self.stacks(under: parent) where stack.additionalSafeAreaInsets.bottom != height {
                stack.additionalSafeAreaInsets.bottom = height
            }
        }

        /// The outermost ones: the room of a stack reaches all it holds. A sheet
        /// is presented, never a child, and keeps its own foot.
        private static func stacks(under controller: UIViewController) -> [UINavigationController] {
            controller.children.flatMap { child in
                if let stack = child as? UINavigationController { return [stack] }
                return stacks(under: child)
            }
        }
    }
}
