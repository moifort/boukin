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

    func body(content: Content) -> some View {
        content
            .scrollCallsBar(bar)
            .scrollBarGround(bar)
    }
}
