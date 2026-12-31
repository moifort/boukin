import SwiftUI

/// The large plus of an iPad's corner and the panel it opens up into: one piece
/// of glass, whose corner stays where the button was while it grows up and
/// across, and which folds back into the button. Never a system sheet, which
/// lands in the middle of the page, away from the button that opened it.
///
/// As tall as what it holds, up to the page's height, past which it scrolls;
/// over the keyboard while something is typed in it. A tap beside it closes it.
struct AddPanel<Content: View>: View {
    let isOpen: Bool
    let onAdd: () -> Void
    let onClose: () -> Void
    /// The panel is back in its button: what it chose may be presented.
    let onClosed: () -> Void
    @ViewBuilder let content: () -> Content

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// The content is laid out, from the tap until the panel is back in its button.
    @State private var isMounted = false
    /// The glass stands at the panel's size rather than at the button's.
    @State private var isGrown = false
    @State private var contentHeight: CGFloat = 0
    /// Counts the openings and the folds: only the last one ends the panel.
    @State private var turn = 0

    /// The button's own, so that the corner it grows from never changes shape.
    private static var radius: CGFloat { FloatingAddButton.side / 2 }
    private static var maxWidth: CGFloat { 480 }
    private static var opening: Animation { .spring(duration: 0.45, bounce: 0.18) }
    private static var closing: Animation { .spring(duration: 0.36, bounce: 0) }

    var body: some View {
        GeometryReader { page in
            let width = max(0, min(Self.maxWidth, page.size.width - 2 * FloatingAddButton.margin))
            let height = max(0, min(contentHeight, page.size.height - 2 * FloatingAddButton.footMargin))
            ZStack(alignment: .bottomTrailing) {
                if isMounted {
                    Color.black.opacity(isGrown ? 0.3 : 0)
                        .ignoresSafeArea()
                        .contentShape(.rect)
                        .onTapGesture(perform: onClose)
                        .accessibilityHidden(true)
                }
                glass(width: width, height: height)
                    .padding(.trailing, FloatingAddButton.margin)
                    .padding(.bottom, FloatingAddButton.footMargin)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        }
        // The button stays in its corner under a page's keyboard; the panel
        // stands over its own, and folds down into that corner.
        .ignoresSafeArea(isGrown ? [] : .keyboard)
        .onChange(of: isOpen, initial: true) { _, opens in
            if opens {
                // Grows once the content is laid out and its height known.
                if isMounted { grow() } else { isMounted = true }
            } else if isMounted {
                foldBack()
            }
        }
    }

    private func glass(width: CGFloat, height: CGFloat) -> some View {
        ZStack(alignment: .bottomTrailing) {
            if isMounted {
                ScrollView {
                    content()
                        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured in
                            withAnimation(isGrown && !reduceMotion ? .smooth : nil) { contentHeight = measured }
                            if isOpen, !isGrown, measured > 0 { grow() }
                        }
                }
                .scrollBounceBehavior(.basedOnSize)
                // Folding, it takes no more taps and gives the keyboard back.
                .disabled(!isOpen)
                .frame(width: width, height: height)
                .scaleEffect(isGrown ? 1 : 0.6, anchor: .bottomTrailing)
                .opacity(isGrown ? 1 : 0)
            }
            FloatingAddButton(action: onAdd)
                .rotationEffect(.degrees(isGrown ? 45 : 0))
                .opacity(isGrown ? 0 : 1)
                .allowsHitTesting(!isMounted)
                .accessibilityHidden(isMounted)
        }
        .frame(
            width: isGrown ? width : FloatingAddButton.side,
            height: isGrown ? height : FloatingAddButton.side,
            alignment: .bottomTrailing
        )
        .background(Color(.systemGroupedBackground.raised).opacity(isGrown ? 1 : 0))
        .clipShape(.rect(cornerRadius: Self.radius))
        .glassEffect(.regular.interactive(!isMounted), in: .rect(cornerRadius: Self.radius))
        .hoverEffect(.lift, isEnabled: !isMounted)
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(isMounted ? .isModal : [])
        .accessibilityAction(.escape) { if isMounted { onClose() } }
    }

    private func grow() {
        turn += 1
        withAnimation(reduceMotion ? nil : Self.opening) { isGrown = true }
    }

    private func foldBack() {
        turn += 1
        let fold = turn
        guard !reduceMotion else {
            isGrown = false
            return finish(fold)
        }
        withAnimation(Self.closing, completionCriteria: .logicallyComplete) {
            isGrown = false
        } completion: {
            finish(fold)
        }
    }

    /// Unless the panel was opened again meanwhile.
    private func finish(_ fold: Int) {
        guard fold == turn else { return }
        isMounted = false
        contentHeight = 0
        onClosed()
    }
}

#Preview("Le panneau et son bouton") {
    @Previewable @State var isOpen = false
    AddPanel(isOpen: isOpen, onAdd: { isOpen = true }, onClose: { isOpen = false }, onClosed: {}) {
        VStack(alignment: .leading, spacing: 20) {
            Text("Ajouter un livre").font(.title3.weight(.semibold))
            RoundedRectangle(cornerRadius: 16).fill(.quaternary).frame(height: 116)
        }
        .padding(20)
    }
    .background(Color(.systemGroupedBackground))
}
