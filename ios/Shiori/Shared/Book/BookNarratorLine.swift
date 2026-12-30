import SwiftUI

/// Who reads a recording, and the way to their page, as `BookAuthorLine` leads
/// to the author's: one narrator opens at once, several offer the choice, each
/// by name. Draws nothing for a book nobody reads aloud.
struct BookNarratorLine: View {
    let book: Book
    /// Opens a narrator's page. Nil, or a book that came without its
    /// narrators' keys, draws the line alone.
    var onOpen: ((NarratorDestination) -> Void)? = nil

    var body: some View {
        if let narratorLine = book.narratorLine {
            let line = Text("Lu par \(narratorLine)")
                .font(.caption)
                .foregroundStyle(Color.primary.opacity(0.7))
                .lineLimit(1)
            let narrators = book.narratorDestinations
            if let onOpen, let first = narrators.first {
                let label = HStack(alignment: .firstTextBaseline, spacing: 4) {
                    line
                    Image(systemName: "chevron.right")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.heroInk(0.5))
                        .accessibilityHidden(true)
                }
                .contentShape(.rect)
                if narrators.count == 1 {
                    Button { onOpen(first) } label: { label }
                        .buttonStyle(.plain)
                        .accessibilityHint(Text("Ouvre la fiche du narrateur"))
                        .accessibilityIdentifier("book-narrator-link")
                } else {
                    Menu {
                        ForEach(narrators) { narrator in
                            Button(narrator.name, systemImage: "music.mic") { onOpen(narrator) }
                        }
                    } label: { label }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("book-narrator-link")
                }
            } else {
                line
            }
        }
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 16) {
        BookNarratorLine(book: .previewWithPeople(narrators: ["Frédéric Kneip"]))
        BookNarratorLine(book: .previewWithPeople(narrators: ["Frédéric Kneip"])) { _ in }
        BookNarratorLine(book: .previewWithPeople(narrators: ["Michael Kramer", "Kate Reading"])) { _ in }
    }
    .padding()
}
