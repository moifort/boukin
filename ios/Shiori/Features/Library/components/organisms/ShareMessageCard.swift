import SwiftUI

/// A list's message as the friend gets it, read before it is sent: the genres
/// bold and the formats in italics, as WhatsApp draws its asterisks and
/// underscores, the site's link apart.
struct ShareMessageCard: View {
    /// Nil while it is read.
    let message: ShareMessage?
    /// The message could not be read.
    var failed = false
    let onRetry: () async -> Void

    var body: some View {
        ZStack {
            if let message {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 3) {
                        ForEach(Array(message.text.components(separatedBy: "\n").enumerated()), id: \.offset) { _, line in
                            text(line).frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .font(.system(.subheadline))
                    .padding(18)
                }
                .scrollIndicators(.hidden)
                .transition(.opacity)
            } else if failed {
                EmptyState.failure(
                    "Message indisponible",
                    message: String(localized: "La liste n'a pas pu être lue. Réessayez dans un instant."),
                    retry: onRetry
                )
                .transition(.opacity)
            } else {
                ProgressView().transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.secondarySystemGroupedBackground), in: .rect(cornerRadius: 18))
        .clipShape(.rect(cornerRadius: 18))
    }

    private func text(_ line: String) -> Text {
        if let genre = line.enclosed(by: "*") { return Text(verbatim: genre).bold() }
        if let format = line.enclosed(by: "_") { return Text(verbatim: format).italic() }
        if line == ShareMessage.siteURL { return Text(verbatim: line).foregroundStyle(.secondary) }
        // An empty line keeps its height.
        return Text(verbatim: line.isEmpty ? " " : line)
    }
}

private extension String {
    /// The text between a mark opening and closing the line.
    func enclosed(by mark: Character) -> String? {
        guard count > 2, first == mark, last == mark else { return nil }
        return String(dropFirst().dropLast())
    }
}

#if DEBUG
#Preview {
    HStack {
        ShareMessageCard(message: .loved(books: Showcase.shelfPage(ShelfQuery(favorite: true), limit: 40, after: nil).books, series: [])) {}
        ShareMessageCard(message: nil, failed: true) {}
    }
    .frame(height: 460)
    .padding()
    .background(Color(.systemGroupedBackground))
}
#endif
