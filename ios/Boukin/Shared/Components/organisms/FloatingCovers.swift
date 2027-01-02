import SwiftUI

/// Covers floating in the bottom trailing corner of the whole app as a picture
/// in picture does: a review put away, a book being looked up, one just added.
/// Several stack, the first in front; on an iPad they stand in a row from the
/// corner, larger, each within reach and with its own cross. Swiped towards
/// the edge, one leaves.
struct FloatingCovers: View {
    struct Item: Identifiable, Equatable {
        /// What the cover says over the book.
        enum Mark {
            /// The cover alone, over its line.
            case none
            /// Under the ring: the server works.
            case working
            /// It did not go through: a tap sends it again.
            case failed
            case added
        }

        let id: String
        let cover: Book
        let caption: String
        var mark: Mark = .none
        /// Off, the line is only said by VoiceOver: a page put away is its
        /// cover alone, as a video in picture in picture.
        var showsCaption = true
        /// Whether a swipe takes it away.
        var isDismissable = true
        /// Asked by the cross before the cover goes, when what it holds is lost.
        var closingQuestion: String?
    }

    let items: [Item]
    /// How many covers a row holds at most: the next one takes the place left.
    var lined = 3
    /// Where a full screen grown out of a cover, and shrunk back into it,
    /// finds that cover by its id.
    var zoom: Namespace.ID?
    let onTap: (Item.ID) -> Void
    let onDismiss: (Item.ID) -> Void

    /// How many covers show behind one another at most.
    private static let stacked = 3
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        if TabSelection.standAtTop(in: sizeClass) { row } else { stack }
    }

    private var row: some View {
        HStack(alignment: .bottom, spacing: 14) {
            ForEach(items.prefix(lined).reversed()) { item in
                FloatingCover(
                    item: item, width: 132, showsClose: true, zoom: zoom,
                    onTap: { onTap(item.id) }, onDismiss: { onDismiss(item.id) }
                )
                .transition(.move(edge: .trailing).combined(with: .opacity))
            }
        }
        .animation(.smooth, value: items)
        .animation(.smooth, value: lined)
    }

    private var stack: some View {
        let shown = Array(items.prefix(Self.stacked))
        return ZStack {
            ForEach(shown) { item in
                let depth = shown.firstIndex { $0.id == item.id } ?? 0
                FloatingCover(item: item, zoom: zoom, onTap: { onTap(item.id) }, onDismiss: { onDismiss(item.id) })
                    .scaleEffect(1 - 0.06 * CGFloat(depth), anchor: .top)
                    .offset(y: -9 * CGFloat(depth))
                    .zIndex(-Double(depth))
                    .allowsHitTesting(depth == 0)
                    .accessibilityHidden(depth > 0)
                    .transition(.move(edge: .trailing).combined(with: .opacity))
            }
        }
        .animation(.smooth, value: items)
    }
}

private struct FloatingCover: View {
    let item: FloatingCovers.Item
    var width: CGFloat = 88
    var showsClose = false
    let zoom: Namespace.ID?
    let onTap: () -> Void
    let onDismiss: () -> Void

    @State private var drag: CGFloat = 0
    /// Falls back on its own when the system cancels the drag, which never
    /// ends then: the cover goes back to its corner.
    @GestureState private var isDragging = false
    @State private var isLeaving = false
    @State private var asksToClose = false

    var body: some View {
        Button(action: onTap) {
            PosterCover(
                book: item.cover,
                label: PosterLabel(
                    caption: item.showsCaption ? item.caption : "",
                    dimming: item.mark == .none ? 0.12 : 0.4,
                    captionLines: item.mark == .added ? 2 : 1
                ),
                width: width,
                showsEditionTags: false
            )
            .overlay { symbol.foregroundStyle(.white) }
            // Dark in both schemes: drawn over a cover.
            .environment(\.colorScheme, .dark)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        // Beside the button, not in it, and within what a page shrinks into.
        .overlay(alignment: .topLeading) {
            if showsClose, item.isDismissable { close.transition(Self.swap) }
        }
        .modifier(ZoomSource(id: item.id, namespace: zoom))
        .shadow(color: .black.opacity(0.45), radius: 12, y: 6)
        .offset(x: drag)
        .opacity(1 - min(max(drag, 0) / 160, 0.6))
        // Before the button: a swipe must not tap it on the way out.
        .highPriorityGesture(swipe)
        .onChange(of: isDragging) {
            if !isDragging, !isLeaving { withAnimation(.snappy) { drag = 0 } }
        }
        .sensoryFeedback(trigger: item.mark) { _, mark in
            switch mark {
            case .added: .success
            case .failed: .error
            case .working, .none: nil
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(item.cover.title), \(item.caption)"))
        .accessibilityAddTraits(item.mark == .working ? .updatesFrequently : .isButton)
        .accessibilityAction { onTap() }
        .accessibilityActions {
            if item.isDismissable { Button("Retirer", action: tapClose) }
        }
        .accessibilityIdentifier("floating-cover")
    }

    /// In the corner where the system closes a picture in picture. VoiceOver has
    /// it as an action of the cover.
    private var close: some View {
        Button(action: tapClose) {
            Image(systemName: "xmark")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(.white)
                .frame(width: 26, height: 26)
                .glassEffect(.regular, in: .circle)
                .padding(6)
                .frame(width: 44, height: 44, alignment: .topLeading)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        // Dark in both schemes: drawn over a cover.
        .environment(\.colorScheme, .dark)
        .confirmationDialog(
            Text(verbatim: item.closingQuestion ?? ""), isPresented: $asksToClose, titleVisibility: .visible
        ) {
            Button("Supprimer", role: .destructive, action: onDismiss)
        }
    }

    /// A swipe is meant, and goes at once; a cross is touched by mistake.
    private func tapClose() {
        if showsClose, item.closingQuestion != nil { asksToClose = true } else { onDismiss() }
    }

    private var symbol: some View {
        ZStack {
            switch item.mark {
            case .none: EmptyView()
            case .working: WorkingRing().environment(\.workingRingSize, 30).transition(Self.swap)
            case .failed: Image(systemName: "arrow.clockwise").transition(Self.swap)
            case .added: Image(systemName: "checkmark").transition(Self.swap)
            }
        }
        .font(.system(size: 26, weight: .semibold))
    }

    private static var swap: AnyTransition { .opacity.combined(with: .scale(scale: 0.6)) }

    /// Towards the edge it hangs on; the other way, and while the request is
    /// out, it only gives a little under the thumb.
    private var swipe: some Gesture {
        DragGesture(minimumDistance: 12)
            .updating($isDragging) { _, dragging, _ in dragging = true }
            .onChanged { value in
                let moved = value.translation.width
                drag = item.isDismissable && moved > 0 ? moved : moved / 6
            }
            .onEnded { value in
                let isSideways = abs(value.translation.width) > abs(value.translation.height)
                let reach = max(value.translation.width, value.predictedEndTranslation.width)
                guard item.isDismissable, isSideways, reach > 60 else { return }
                isLeaving = true
                onDismiss()
            }
    }
}

private struct ZoomSource: ViewModifier {
    let id: String
    let namespace: Namespace.ID?

    func body(content: Content) -> some View {
        if let namespace {
            content.matchedTransitionSource(id: id, in: namespace) {
                $0.clipShape(.rect(cornerRadius: PosterCover.cornerRadius, style: .continuous))
            }
        } else {
            content
        }
    }
}

#if DEBUG
#Preview {
    let item = { (id: String, caption: String, mark: FloatingCovers.Item.Mark) in
        FloatingCovers.Item(id: id, cover: .preview, caption: caption, mark: mark)
    }
    HStack(spacing: 24) {
        FloatingCovers(items: [item("a", "À vérifier", .none)], onTap: { _ in }, onDismiss: { _ in })
        FloatingCovers(
            items: [.init(id: "f", cover: .preview, caption: "Voir la fiche", showsCaption: false)],
            onTap: { _ in }, onDismiss: { _ in }
        )
        FloatingCovers(items: [item("b", "Dans la bibliothèque", .added)], onTap: { _ in }, onDismiss: { _ in })
        FloatingCovers(
            items: [item("c", "Réessayer", .failed), item("d", "Recherche…", .working), item("e", "À vérifier", .none)],
            onTap: { _ in }, onDismiss: { _ in }
        )
    }
    .padding()
}
#endif
