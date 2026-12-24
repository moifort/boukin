import SwiftUI

extension View {
    /// Carries out what a cover of the wishlist asked for on a screen that is
    /// not the wishlist: its page pushed, or the book taken off the list. The
    /// change notice then reloads the screens that draw it.
    func performsWishlistActions(_ action: Binding<WishlistEntryAction?>, client: WishlistClient = .live) -> some View {
        modifier(WishlistEntryActions(action: action, client: client))
    }
}

private struct WishlistEntryActions: ViewModifier {
    @Binding var action: WishlistEntryAction?
    let client: WishlistClient

    @State private var openedWish: Wish?
    @State private var openedEdition: AwaitedEdition?
    @State private var errorMessage: String?

    func body(content: Content) -> some View {
        content
            .onChange(of: action) { _, asked in
                guard let asked else { return }
                action = nil
                switch asked {
                case let .openWish(wish): openedWish = wish
                case let .openEdition(edition): openedEdition = edition
                case let .dropWish(wish): perform { try await client.remove(wish.id) }
                case let .dropEdition(edition): perform { try await client.stopAwaiting(edition.id) }
                }
            }
            .pushesDetail(item: $openedWish) { WishScreen(wish: $0) }
            .pushesDetail(item: $openedEdition) { AwaitedEditionScreen(edition: $0) }
            .alert(
                "Action impossible",
                isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })
            ) {} message: {
                Text(errorMessage ?? "")
            }
    }

    private func perform(_ work: @escaping () async throws -> Void) {
        Task {
            do {
                try await work()
            } catch {
                guard !isCancellation(error) else { return }
                errorMessage = reportError(error)
            }
        }
    }
}
