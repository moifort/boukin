import SwiftUI

extension View {
    /// The bar of a page that opens on a hero naming it: the bar draws no
    /// name, its buttons stay, and its ground is the one of every bar that
    /// scrolls away (`scrollBarGround`). Clear over the top of the page and
    /// while the reader scrolls down; a soft blur in dark once they scroll
    /// back up; in light a hard edge as soon as the page is off its top.
    ///
    /// Applied to the page's vertical scroll view, which it watches. A page
    /// whose name shows in the bar takes `scrollAwayBar` instead.
    func heroBarEdge() -> some View {
        modifier(HeroBarEdge())
    }
}

private struct HeroBarEdge: ViewModifier {
    @State private var bar = ScrollBarState()
    @Environment(\.pageScroll) private var scroll

    func body(content: Content) -> some View {
        Group {
            if let scroll { content.modifier(KeepsScroll(scroll: scroll)) } else { content }
        }
        .scrollCallsBar(bar)
        .scrollBarGround(bar)
    }
}

/// How far a page is scrolled, kept outside it: a page put away and taken up
/// again opens where it was left. Written on every frame of a scroll, so never
/// observed.
@MainActor
final class PageScroll {
    fileprivate(set) var offset: CGFloat = 0
    /// Where a page taken up again goes back to, until it is there or the
    /// reader scrolls it: what it still loads leaves it too short at first.
    fileprivate(set) var target: CGFloat?

    init(offset: CGFloat = 0) { self.offset = offset }

    func restore() { target = offset > 0 ? offset : nil }
}

extension EnvironmentValues {
    /// Set by the screen of a page that may be put away.
    @Entry var pageScroll: PageScroll? = nil
}

private struct KeepsScroll: ViewModifier {
    let scroll: PageScroll
    @State private var position: ScrollPosition

    init(scroll: PageScroll) {
        self.scroll = scroll
        _position = State(initialValue: scroll.target.map { ScrollPosition(y: $0) } ?? ScrollPosition())
    }

    func body(content: Content) -> some View {
        content
            .scrollPosition($position)
            .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.y + $0.contentInsets.top } action: { _, offset in
                if scroll.target == nil { scroll.offset = max(offset, 0) }
            }
            .onScrollGeometryChange(for: CGFloat.self) { geometry in
                geometry.contentSize.height + geometry.contentInsets.top + geometry.contentInsets.bottom
                    - geometry.containerSize.height
            } action: { _, reach in
                guard let target = scroll.target else { return }
                position.scrollTo(y: min(target, max(reach, 0)))
                if reach >= target { scroll.target = nil }
            }
            // Scrolled by the reader, or by a tap on the clock.
            .onScrollPhaseChange { _, phase in
                if phase != .idle { scroll.target = nil }
            }
            // A page may never be as long as it was: without the tab bar it
            // ends higher. It then stays where it is.
            .task {
                try? await Task.sleep(for: .seconds(3))
                scroll.target = nil
            }
    }
}
