import SwiftUI

/// The authors of a book over its colours, and the way to their page: a
/// chevron after the line, as the saga's row heads its name. One author opens
/// at once; several offer the choice, each by name. Set the same on every
/// book's page and on the home's hero.
struct BookAuthorLine: View {
    let book: Book
    /// Opens an author's page. Nil, or a book that came without its authors'
    /// keys, draws the line alone.
    var onOpen: ((AuthorDestination) -> Void)? = nil

    var body: some View {
        let authors = book.authorDestinations
        if let onOpen, let first = authors.first {
            if authors.count == 1 {
                Button { onOpen(first) } label: { label }
                    .buttonStyle(.plain)
                    .accessibilityHint(Text("Ouvre la fiche de l'auteur"))
                    .accessibilityIdentifier("book-author-link")
            } else {
                Menu {
                    ForEach(authors) { author in
                        Button { onOpen(author) } label: { Label(author.name, image: "author") }
                    }
                } label: { label }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("book-author-link")
            }
        } else {
            line
        }
    }

    private var line: some View {
        Text(book.authorLine)
            .font(.subheadline)
            .foregroundStyle(Color.primary.opacity(0.85))
            .lineLimit(2)
            .multilineTextAlignment(.leading)
    }

    private var label: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            line
            Image(systemName: "chevron.right")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.heroInk(0.6))
                .accessibilityHidden(true)
        }
        .contentShape(.rect)
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 16) {
        BookAuthorLine(book: .preview)
        BookAuthorLine(book: .previewWithPeople(authors: ["Isaac Asimov"])) { _ in }
        BookAuthorLine(book: .previewWithPeople(authors: ["Terry Pratchett", "Neil Gaiman"])) { _ in }
    }
    .padding()
}
