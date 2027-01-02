import SwiftUI

/// Everything the share sheet can ask for.
enum ShareListAction {
    case share
    case retry
}

/// The share sheet of one list: its name, its message as the friend gets it,
/// and one button.
struct ShareListPage: View {
    let list: ShareList
    /// Nil while it is read.
    let message: ShareMessage?
    /// The list could not be read.
    var failed = false
    let onAction: (ShareListAction) async -> Void

    var body: some View {
        VStack(spacing: 16) {
            Text(list.title)
                .font(.headline)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .accessibilityAddTraits(.isHeader)
            if let message, !message.isEmpty {
                ShareMessageCard(message: message)
                    .padding(.horizontal, 20)
                    .transition(.opacity)
                Button { Task { await onAction(.share) } } label: {
                    Text("Partager").frame(maxWidth: .infinity)
                }
                .buttonStyle(.actionWide)
                .controlSize(.large)
                .padding(.horizontal, 20)
                .accessibilityIdentifier("share-list-send")
                .transition(.opacity)
            } else {
                nothing
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .transition(.opacity)
            }
        }
        .padding(.top, 28)
        .padding(.bottom, 8)
        .frame(maxHeight: .infinity, alignment: .top)
    }

    @ViewBuilder private var nothing: some View {
        if message != nil {
            EmptyState(
                systemImage: list.symbol, title: LocalizedStringKey(list.emptyTitle),
                message: "Rien à partager pour l'instant."
            )
        } else if failed {
            EmptyState.failure(
                "Partage impossible",
                message: String(localized: "La liste n'a pas pu être lue. Réessayez dans un instant.")
            ) { await onAction(.retry) }
        } else {
            ProgressView()
        }
    }
}

#if DEBUG
#Preview("Message") {
    ShareListPage(
        list: .loved,
        message: .loved(books: Showcase.shelfPage(ShelfQuery(favorite: true), limit: 40, after: nil).books, series: [])
    ) { _ in }
        .frame(height: 680)
}

#Preview("Loading") {
    ShareListPage(list: .loved, message: nil) { _ in }
        .frame(height: 680)
}

#Preview("Empty") {
    ShareListPage(list: .wishlist, message: .wishlist(Wishlist())) { _ in }
        .frame(height: 680)
}

#Preview("Failure") {
    ShareListPage(list: .wishlist, message: nil, failed: true) { _ in }
        .frame(height: 680)
}
#endif
