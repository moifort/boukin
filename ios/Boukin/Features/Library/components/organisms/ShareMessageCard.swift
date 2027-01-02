import SwiftUI

/// A list's message as the friend gets it, read before it is sent: the genres
/// bold and the formats in italics, as WhatsApp draws its asterisks and
/// underscores, the site's link apart.
struct ShareMessageCard: View {
    let message: ShareMessage

    var body: some View {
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
    ShareMessageCard(message: .loved(books: Showcase.shelfPage(ShelfQuery(favorite: true), limit: 40, after: nil).books, series: []))
        .frame(height: 460)
        .padding()
        .background(Color(.systemGroupedBackground))
}
#endif
