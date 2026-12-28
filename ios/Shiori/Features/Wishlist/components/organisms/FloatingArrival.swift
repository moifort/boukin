import SwiftUI

/// The cover of a book being added, floating in the bottom trailing corner of
/// the whole app as a picture in picture does: under the ring while the server
/// looks it up, a tick once it is on the wishlist, "Réessayer" when it did not
/// go through. Several stack, the first in front. Swiped towards the edge, a
/// settled one leaves.
struct FloatingArrival: View {
    let arrivals: [WishlistArrival]
    let onTap: (WishlistArrival) -> Void
    let onDismiss: (WishlistArrival.ID) -> Void

    static let width: CGFloat = 88
    /// How many covers show behind one another at most.
    private static let stacked = 3

    var body: some View {
        let shown = Array(arrivals.prefix(Self.stacked))
        ZStack {
            ForEach(shown) { arrival in
                let depth = shown.firstIndex { $0.id == arrival.id } ?? 0
                ArrivalCover(
                    arrival: arrival,
                    onTap: { onTap(arrival) },
                    onDismiss: { onDismiss(arrival.id) }
                )
                .scaleEffect(1 - 0.06 * CGFloat(depth), anchor: .top)
                .offset(y: -9 * CGFloat(depth))
                .zIndex(-Double(depth))
                .allowsHitTesting(depth == 0)
                .accessibilityHidden(depth > 0)
                .transition(.move(edge: .trailing).combined(with: .opacity))
            }
        }
        .animation(.smooth, value: arrivals)
    }
}

private struct ArrivalCover: View {
    let arrival: WishlistArrival
    let onTap: () -> Void
    let onDismiss: () -> Void

    @State private var drag: CGFloat = 0
    /// Falls back on its own when the system cancels the drag, which never
    /// ends then: the cover goes back to its corner.
    @GestureState private var isDragging = false
    @State private var isLeaving = false

    var body: some View {
        Button(action: onTap) {
            PosterCover(
                book: arrival.edition.cover,
                label: PosterLabel(caption: caption, dimming: 0.4, captionLines: arrival.state.isAdded ? 2 : 1),
                width: FloatingArrival.width,
                showsEditionTags: false
            )
            .overlay { symbol.foregroundStyle(.white) }
            // Dark in both schemes: drawn over a cover.
            .environment(\.colorScheme, .dark)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .shadow(color: .black.opacity(0.45), radius: 12, y: 6)
        .offset(x: drag)
        .opacity(1 - min(max(drag, 0) / 160, 0.6))
        // Before the button: a swipe must not tap it on the way out.
        .highPriorityGesture(swipe)
        .onChange(of: isDragging) {
            if !isDragging, !isLeaving { withAnimation(.snappy) { drag = 0 } }
        }
        .sensoryFeedback(trigger: arrival.state) { _, state in
            switch state {
            case .added: .success
            case .failed: .error
            case .searching: nil
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(arrival.edition.cover.title), \(caption)"))
        .accessibilityAddTraits(arrival.isDismissable ? .isButton : .updatesFrequently)
        .accessibilityActions {
            if arrival.isDismissable { Button("Retirer", action: onDismiss) }
        }
        .accessibilityIdentifier("wishlist-arrival")
    }

    private var caption: String {
        switch arrival.state {
        case .searching: String(localized: "Recherche…")
        case .failed: String(localized: "Réessayer")
        case .added: String(localized: "Dans la liste d'envies")
        }
    }

    private var symbol: some View {
        ZStack {
            switch arrival.state {
            case .searching: WorkingRing().environment(\.workingRingSize, 30).transition(Self.swap)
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
                drag = arrival.isDismissable && moved > 0 ? moved : moved / 6
            }
            .onEnded { value in
                let isSideways = abs(value.translation.width) > abs(value.translation.height)
                let reach = max(value.translation.width, value.predictedEndTranslation.width)
                guard arrival.isDismissable, isSideways, reach > 60 else { return }
                isLeaving = true
                onDismiss()
            }
    }
}

#if DEBUG
extension WishlistArrival {
    static func preview(_ state: State = .searching) -> WishlistArrival {
        var draft = BookDraft(title: Book.preview.title, authors: Book.preview.authors)
        draft.coverURL = Book.preview.coverURL
        return WishlistArrival(draft: draft, format: .audiobook, state: state)
    }
}

#Preview {
    HStack(spacing: 24) {
        FloatingArrival(arrivals: [.preview()], onTap: { _ in }, onDismiss: { _ in })
        FloatingArrival(arrivals: [.preview(.added(.preview))], onTap: { _ in }, onDismiss: { _ in })
        FloatingArrival(arrivals: [.preview(.failed), .preview(), .preview()], onTap: { _ in }, onDismiss: { _ in })
    }
    .padding()
}
#endif
