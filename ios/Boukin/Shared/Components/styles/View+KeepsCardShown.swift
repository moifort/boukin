import SwiftUI

extension View {
    /// Holds a sideways row of cards on the one the reader swiped to when a
    /// card before it leaves: the row closes up out of sight, instead of
    /// sliding the next card under their eyes. On the row's scroll view, its
    /// cards in a `scrollTargetLayout`.
    func keepsCardShown<ID: Hashable & Sendable>(of cards: [ID]) -> some View {
        modifier(KeepsCardShown(cards: cards))
    }
}

private struct KeepsCardShown<ID: Hashable & Sendable>: ViewModifier {
    let cards: [ID]

    @State private var shown: ID?
    @State private var drawn = Drawn()

    /// The row as last laid out, and where it is held while it changes: read
    /// before the new cards are laid out, which moves both the card shown and
    /// the row's end.
    @MainActor
    private final class Drawn {
        var cards: [ID]?
        var isAtEnd = false
        var held: (card: ID, anchor: UnitPoint)?

        func hold(_ shown: ID?, in new: [ID]) {
            guard held == nil, let cards, let shown, let last = new.last,
                  CardRow.isShifted(shown: shown, from: cards, to: new) else { return }
            // At the row's end the last card stands against the trailing
            // edge, short of the leading one.
            held = isAtEnd ? (last, .trailing) : (shown, .leading)
        }
    }

    func body(content: Content) -> some View {
        let _ = drawn.hold(shown, in: cards)
        let isHeld = drawn.held != nil
        ScrollViewReader { row in
            content
                .scrollPosition(id: $shown)
                .onScrollGeometryChange(for: Bool.self) { scroll in
                    let end = scroll.contentSize.width + scroll.contentInsets.trailing - scroll.containerSize.width
                    return scroll.contentOffset.x >= end - 1
                } action: { _, isAtEnd in drawn.isAtEnd = isAtEnd }
                .transaction(value: cards) { if isHeld { $0.animation = nil } }
                .onChange(of: cards, initial: true) {
                    drawn.cards = cards
                    guard let held = drawn.held else { return }
                    drawn.held = nil
                    row.scrollTo(held.card, anchor: held.anchor)
                }
        }
    }
}

enum CardRow {
    /// Whether the card shown no longer stands at the same place in the row:
    /// one before it left, or came.
    static func isShifted<ID: Equatable>(shown: ID?, from old: [ID], to new: [ID]) -> Bool {
        guard let shown, let before = old.firstIndex(of: shown), let after = new.firstIndex(of: shown) else {
            return false
        }
        return before != after
    }
}

#Preview {
    @Previewable @State var cards = Array(1 ... 4)
    VStack {
        ScrollView(.horizontal) {
            LazyHStack(spacing: 12) {
                ForEach(cards, id: \.self) { card in
                    Text(verbatim: "\(card)")
                        .font(.largeTitle)
                        .frame(width: 300, height: 160)
                        .background(.indigo, in: .rect(cornerRadius: 20))
                }
            }
            .scrollTargetLayout()
        }
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .scrollTargetBehavior(.viewAligned)
        .keepsCardShown(of: cards)
        .frame(height: 160)
        Button { withAnimation(.smooth) { _ = cards.removeFirst() } } label: { Text(verbatim: "1 →") }
            .disabled(cards.count < 2)
    }
}
