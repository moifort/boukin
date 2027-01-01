import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// Hears of every tap of the window, whatever takes it — a button, a tab, a
/// menu's row, a sheet's cross —, and says whether it fell on the view it
/// lies behind. It takes nothing: every touch goes where it went without it.
/// SwiftUI has no word for a tap somewhere else.
struct TouchesElsewhere: UIViewRepresentable {
    let isOn: Bool
    /// How far past its trailing edge the view still answers a touch.
    var trailingRoom: CGFloat = 0
    /// Handed the view it stands behind, which knows what scrolls around it.
    let onPlaced: (Place) -> Void
    /// A tap ended: on the view itself, or elsewhere.
    let onTap: (_ isOnView: Bool) -> Void

    func makeUIView(context: Context) -> Place {
        let place = Place()
        onPlaced(place)
        return place
    }

    func updateUIView(_ place: Place, context: Context) {
        place.onTap = onTap
        place.trailingRoom = trailingRoom
        place.isOn = isOn
    }

    static func dismantleUIView(_ place: Place, coordinator: ()) { place.isOn = false }

    final class Place: UIView {
        var onTap: (Bool) -> Void = { _ in }
        var trailingRoom: CGFloat = 0
        /// A finger that comes down just beside a button still presses it.
        private static let tolerance: CGFloat = 6
        var isOn = false {
            didSet { if isOn != oldValue { listen() } }
        }
        private let taps = PassiveTap()

        override init(frame: CGRect) {
            super.init(frame: frame)
            isUserInteractionEnabled = false
            backgroundColor = .clear
            taps.onTap = { [weak self] start in
                guard let self else { return }
                onTap(isReached(from: convert(start, from: nil)))
            }
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            listen()
        }

        private func listen() {
            taps.view?.removeGestureRecognizer(taps)
            if isOn { window?.addGestureRecognizer(taps) }
        }

        func isReached(from point: CGPoint) -> Bool {
            let around = -Self.tolerance
            return bounds
                .inset(by: UIEdgeInsets(top: around, left: around, bottom: around, right: around - trailingRoom))
                .contains(point)
        }

        /// What scrolls around it, the nearest first.
        var scrolls: [UIScrollView] {
            sequence(first: self as UIView, next: \.superview).compactMap { $0 as? UIScrollView }
        }

        /// Out of sight because its row was scrolled sideways, rather than
        /// the page up or down.
        var isAwaySideways: Bool {
            guard bounds.width > 0, bounds.height > 0 else { return false }
            var across: CGFloat = 0, along: CGFloat = 0
            for scroll in scrolls {
                let frame = convert(bounds, to: scroll), seen = scroll.bounds
                let width = min(frame.maxX, seen.maxX) - max(frame.minX, seen.minX)
                let height = min(frame.maxY, seen.maxY) - max(frame.minY, seen.minY)
                across = max(across, 1 - max(width, 0) / frame.width)
                along = max(along, 1 - max(height, 0) / frame.height)
            }
            return across > along
        }
    }
}

extension [UIScrollView] {
    /// Waits for them all to come to rest: a page taken out from under a
    /// moving finger makes the others jump.
    @MainActor
    func comeToRest() async throws {
        while contains(where: { $0.isTracking || $0.isDragging || $0.isDecelerating || $0.isScrollAnimating }) {
            try await Task.sleep(for: .milliseconds(50))
        }
    }
}

/// A tap as the window sees it, never recognised: it neither holds a touch
/// back nor keeps another gesture from starting.
private final class PassiveTap: UIGestureRecognizer {
    /// Where the finger came down, in the window.
    var onTap: (CGPoint) -> Void = { _ in }
    private var start: CGPoint?
    /// Past this the finger scrolls.
    private static let slop: CGFloat = 10

    init() {
        super.init(target: nil, action: nil)
        cancelsTouchesInView = false
        delaysTouchesBegan = false
        delaysTouchesEnded = false
    }

    override func canPrevent(_ other: UIGestureRecognizer) -> Bool { false }
    override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        // Two fingers, together or one after the other, are no tap.
        guard start == nil, touches.count == 1 else { return state = .failed }
        start = touches.first?.location(in: nil)
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
        guard let start, let now = touches.first?.location(in: nil) else { return }
        if hypot(now.x - start.x, now.y - start.y) > Self.slop { state = .failed }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
        if let start { onTap(start) }
        state = .failed
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { state = .failed }

    override func reset() {
        super.reset()
        start = nil
    }
}
