import SwiftUI

extension View {
    /// The bar the home draws, on a page that scrolls: the page's name on the
    /// left, the page's buttons on the right, each on its own glass, all sent
    /// away together while the reader scrolls down and called back by
    /// scrolling up, as Safari brings its bar back. The bar has no ground of
    /// its own: the page runs under it. Applied over the page, whose scroll
    /// view it watches.
    ///
    /// The page keeps its own `navigationTitle`, for VoiceOver and the Back
    /// button; the bar draws the name itself and none in its middle.
    ///
    /// `subtitle`, the list a page belongs to, sits under the name in grey,
    /// as the board draws it. Never `navigationSubtitle` beside this bar: the
    /// system sets it beside the name rather than under it.
    ///
    /// An iPad holds its tabs in the bar, which leaves the name no room: there
    /// it is a large title under the bar, which rolls away with the page. A
    /// tab's own page draws none, its tab above already says it. The
    /// bar draws none in its place: a name that does not fit takes a row of its
    /// own, blank until the page scrolls. While its sidebar stands beside the
    /// page, the tabs are there and the bar is free: it holds the name as a
    /// phone's does, on a tab's own page too.
    ///
    /// A name that opens the bar starts where the page's section titles do,
    /// further in than the bar's own margin; after a Back button, it follows it.
    ///
    /// `onClose`, on a page closed by a button rather than by Back, draws that
    /// button before the name and keeps it: added by the page itself, the
    /// system sets it after the name.
    func scrollAwayBar(_ title: String, subtitle: String? = nil, onClose: (() -> Void)? = nil) -> some View {
        modifier(ScrollAwayBar(title: title, subtitle: subtitle, onClose: onClose, trailing: EmptyView()))
    }

    /// The same bar with the page's buttons on the right, the avatar last: a
    /// tab's own page. Such a page adds no item of its own to the bar, so that
    /// the bar sent away holds nothing and leaves its touches to the page.
    func scrollAwayBar<Trailing: View>(
        _ title: String,
        subtitle: String? = nil,
        @ViewBuilder trailing: () -> Trailing
    ) -> some View {
        modifier(ScrollAwayBar(title: title, subtitle: subtitle, onClose: nil, trailing: trailing()))
    }
}

private struct ScrollAwayBar<Trailing: View>: ViewModifier {
    let title: String
    let subtitle: String?
    let onClose: (() -> Void)?
    let trailing: Trailing

    @State private var bar = ScrollBarState()
    @Environment(\.standsWithoutBack) private var standsWithoutBack
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.playerPillPlacement) private var placement

    /// What the bar's margin (10 pt on an iPad, 16 on a phone) lacks to the 20
    /// of the rails and section titles: nothing for a name after a button.
    /// Never worked out from where the name stands: the inset moves it, the
    /// bar animates the move, and the two chase each other without end.
    private var nameInset: CGFloat {
        guard isTabRoot || standsWithoutBack else { return 0 }
        return TabSelection.standAtTop(in: sizeClass) ? 10 : 4
    }

    private var hasTabsInBar: Bool { TabSelection.fillBar(in: sizeClass, placement) }

    /// A tab's own page, the one that brings its buttons.
    private var isTabRoot: Bool { Trailing.self != EmptyView.self }

    func body(content: Content) -> some View {
        content
            .scrollCallsBar(bar)
            .navigationBarTitleDisplayMode(hasTabsInBar && !isTabRoot ? .large : .inline)
            // The bar stays clear over the top of the page, as the TV app's
            // does. Called back further down, its name would sit on a rail's
            // title: the page then blurs under it, never darkened.
            .scrollBarGround(bar, leavesWhole: isTabRoot)
            .blankBarTitle()
            .background { LargeTitleUnfold(hasLargeTitle: hasTabsInBar && !isTabRoot, bar: bar) }
            .toolbar {
                if let onClose {
                    ToolbarItem(placement: .topBarLeading) {
                        ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel, action: onClose)
                    }
                }
                if hasTabsInBar {
                    if !isTabRoot {
                        ToolbarItem(placement: .largeTitle) {
                            lines(name: .largeTitle, subtitle: .body)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.vertical, 8)
                        }
                    }
                } else {
                    ToolbarItem(placement: .topBarLeading) {
                        ScrollBarItem(bar: bar) {
                            lines(name: .title2, subtitle: .footnote)
                                .fixedSize()
                                .padding(.leading, nameInset)
                        }
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
                if isTabRoot {
                    ToolbarItem(placement: .topBarTrailing) {
                        ScrollBarItem(bar: bar) {
                            HStack(spacing: 10) { trailing }
                        }
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
            }
    }

    /// The page's name and, in grey under it, the list it belongs to.
    private func lines(name: Font, subtitle grey: Font) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(verbatim: title)
                .font(name.weight(.bold))
                .accessibilityHidden(true)
            if let subtitle {
                Text(verbatim: subtitle)
                    .font(grey.weight(.medium))
                    .foregroundStyle(.secondary)
                    .transition(.opacity)
            }
        }
        .animation(.smooth, value: subtitle)
    }
}

extension View {
    /// Sends the bar away while the reader scrolls down and calls it back when
    /// they scroll up: the one reading of the scroll every such bar shares.
    func scrollCallsBar(_ bar: ScrollBarState) -> some View {
        onScrollGeometryChange(for: CGFloat.self) { geometry in
            // Held at the page's end: the bounce off it is not a scroll back
            // up, and must not call the bar.
            let end = max(geometry.contentSize.height - geometry.containerSize.height, 0)
            return min(geometry.contentOffset.y + geometry.contentInsets.top, end)
        } action: { old, offset in
            bar.leaveTop(offset > 6)
            // At the very top, or bouncing above it, the bar shows.
            if offset <= 6 {
                bar.call(true)
            } else if offset > old + 4 {
                bar.call(false)
            } else if offset < old - 4 {
                bar.call(true)
            }
        }
    }

    /// The page blurred under a bar that scrolls away, only while the bar is
    /// called back over the page: at the top the bar stays clear. `always`
    /// keeps the blur wherever the page is, for a page without a hero.
    /// `leavesWhole` says every item of the bar is a `ScrollBarItem`: sent
    /// away, the bar then lets the finger reach the page under it. `isEmpty`
    /// says the bar holds nothing at all, called or not.
    /// Read in a modifier of its own, so a call of the bar rebuilds only it.
    func scrollBarGround(_ bar: ScrollBarState, always: Bool = false, leavesWhole: Bool = false, isEmpty: Bool = false) -> some View {
        modifier(ScrollBarGround(bar: bar, always: always, leavesWhole: leavesWhole, isEmpty: isEmpty))
    }
}

private struct ScrollBarGround: ViewModifier {
    let bar: ScrollBarState
    let always: Bool
    let leavesWhole: Bool
    let isEmpty: Bool
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.playerPillPlacement) private var placement

    func body(content: Content) -> some View {
        // In light, a page off its top always fades into a hard edge, bar
        // called or sent away: text running under the time is two lines over
        // each other on a pale ground. At the top nothing runs under the
        // time, and a hard edge would only veil the page's first line. In
        // dark the covers run up under the clock, and the soft edge shows
        // only under a called bar. An iPad's bar holds its tabs, on glass that
        // reads over any page: no edge there, which drew a milky band behind.
        // Nor under a bar that holds nothing.
        let light = colorScheme == .light
        let isBare = isEmpty || TabSelection.fillBar(in: sizeClass, placement)
        content
            .scrollEdgeEffectStyle(light ? .hard : .soft, for: .top)
            .scrollEdgeEffectHidden(isBare || (light ? !bar.isOffTop : !always && !bar.coversPage), for: .top)
            .background { NavigationBarTouches(passThrough: isEmpty || (leavesWhole && !bar.isCalled)) }
    }
}

/// Whether a bar that scrolls away is called. Held in a class, and read only by the items that fade: on the
/// page's own state, each call rebuilt the page and every item of the bar,
/// a burst of late frames on each change of direction.
@MainActor
@Observable
final class ScrollBarState {
    private(set) var isCalled: Bool
    /// The page has scrolled off its top, so the bar, when called, sits on it.
    private(set) var isOffTop = false

    init(isCalled: Bool = true) {
        self.isCalled = isCalled
    }

    /// The bar shows over the page rather than over its top: it needs a ground.
    var coversPage: Bool { isCalled && isOffTop }

    func call(_ called: Bool) {
        guard called != isCalled else { return }
        withAnimation(.smooth(duration: 0.25)) { isCalled = called }
    }

    func leaveTop(_ offTop: Bool) {
        guard offTop != isOffTop else { return }
        withAnimation(.smooth(duration: 0.25)) { isOffTop = offTop }
    }
}

/// An item of a bar that scrolls away. The item stays in the bar and only
/// fades: taking it out and back made the system lay the bar out again in the
/// middle of the scroll. Hide the item's shared glass, which would not fade
/// with it, and give it its own, as `ScrollBarButton` does.
struct ScrollBarItem<Content: View>: View {
    let bar: ScrollBarState
    @ViewBuilder let content: () -> Content

    var body: some View {
        content()
            .opacity(bar.isCalled ? 1 : 0)
            .allowsHitTesting(bar.isCalled)
            .accessibilityHidden(!bar.isCalled)
    }
}

/// A round bar button carrying its own glass, at the avatar's size.
struct ScrollBarButton: View {
    let title: LocalizedStringKey
    let systemImage: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.body.weight(.medium))
                .frame(width: 44, height: 44)
                .glassEffect(.regular.interactive(), in: .circle)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }
}

#Preview("Barre qui s'efface") {
    NavigationStack {
        ScrollView {
            VStack(spacing: 12) {
                ForEach(0..<30) { index in
                    RoundedRectangle(cornerRadius: 12)
                        .fill(.white.opacity(0.08))
                        .frame(height: 60)
                        .overlay { Text(verbatim: "\(index + 1)") }
                }
            }
            .padding(20)
        }
        .navigationTitle("Découvrir")
        .scrollAwayBar("Découvrir") {
            ScrollBarButton(title: "Rechercher", systemImage: "magnifyingglass") {}
        }
    }
    .preferredColorScheme(.dark)
}
