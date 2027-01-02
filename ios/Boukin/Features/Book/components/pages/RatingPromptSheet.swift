import SwiftUI

/// The prompt behind "Noter ce livre" and "Noter cette série". For a book it
/// says up front that a rating marks the book read, because the server does
/// exactly that and a reader rating a book on their pile would otherwise see it
/// jump shelves with no warning. A saga's rating touches none of its volumes, so
/// its prompt has nothing to warn about.
///
/// Something already rated opens on its stars, and the prompt then corrects the
/// rating rather than gives one: the warning has nothing left to warn about.
///
/// A tap on a star, or a finger lifted after sliding along the row, is the
/// answer: there is nothing else to fill in, so a separate confirm button
/// would only be a second tap for the same decision.
/// Where the caller can take a rating back, it goes as on Vinarium: a tap on
/// the star already given, a slide past the first star, or its own button.
struct RatingPromptSheet: View {
    #if DEBUG
    @Environment(\.showcaseDemoOn) private var showcaseDemoOn
    #endif
    enum Subject { case book, series }

    var subject: Subject = .book
    let current: Double?
    var onRemove: (() -> Void)? = nil
    let onRate: (Double) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var rating: Double
    /// The sheet grows with the reader's text size, so nothing in it is cut.
    @ScaledMetric(relativeTo: .body) private var scale: CGFloat = 1

    init(
        subject: Subject = .book,
        current: Double? = nil,
        onRemove: (() -> Void)? = nil,
        onRate: @escaping (Double) -> Void
    ) {
        self.subject = subject
        self.current = current
        self.onRemove = onRemove
        self.onRate = onRate
        _rating = State(initialValue: current ?? 0)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                if current == nil, subject == .book {
                    Text("Noter un livre le marque comme lu.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                InteractiveStarRating(rating: $rating, allowsUnset: current != nil && onRemove != nil)
                    .accessibilityIdentifier("rating-prompt-stars")
                if current != nil, let onRemove {
                    Button("Retirer la note", role: .destructive, action: onRemove)
                        .font(.subheadline)
                        .accessibilityIdentifier("rating-prompt-remove")
                }
            }
            .padding()
            .frame(maxHeight: .infinity, alignment: .top)
            .fittedToContent()
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: "Annuler", systemImage: "xmark", role: .cancel) { dismiss() }
                }
            }
            .onChange(of: rating) { _, stars in
                if stars == 0, let onRemove { return onRemove() }
                guard stars > 0, stars != current else { return }
                #if DEBUG
                // The demo lets the stars be seen before the sheet goes.
                if showcaseDemoOn {
                    Task {
                        try? await Task.sleep(for: .seconds(0.8))
                        onRate(stars)
                    }
                    return
                }
                #endif
                onRate(stars)
            }
            #if DEBUG
            .onShowcaseDemo("rate") { step in
                withAnimation(.snappy) { rating = step.value ?? 5 }
            }
            #endif
        }
        .phoneDetents([.height((current != nil && onRemove != nil ? 240 : 200) * scale)])
        .groupedSheet()
    }

    private var title: LocalizedStringKey {
        switch (subject, current) {
        case (.book, nil): "Noter ce livre"
        case (.series, nil): "Noter cette série"
        case (_, .some): "Modifier la note"
        }
    }
}

#Preview {
    Color.clear.sheet(isPresented: .constant(true)) {
        RatingPromptSheet(onRate: { _ in })
    }
}
