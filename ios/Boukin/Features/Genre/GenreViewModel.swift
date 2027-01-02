import Foundation
import Observation
import SwiftUI

/// A genre's page: the reader's pile in it, its prizes and its popular books.
@MainActor @Observable
final class GenreViewModel {
    let genre: BookGenre
    /// What a popular book's buttons do, as on Découvrir's cards: this model is
    /// never loaded, it only acts.
    let cards: NewsViewModel

    private let client: GenreClient
    private var generation = 0

    private(set) var content = GenreContent()
    private(set) var isLoading = false
    /// Said only over an empty page.
    private(set) var errorMessage: String?

    /// The content without the books turned down: gone once their eye has
    /// filled, back if the server refused.
    var shown: GenreContent {
        guard let offers = content.offers, !cards.dismissed.isEmpty else { return content }
        let gone = cards.dismissed
        var shown = content
        shown.offers = GenreOffers(
            winners: offers.winners.filter { !gone.contains(NewsCard.award($0).key) },
            popular: offers.popular.filter { !gone.contains(NewsCard.acclaimed($0).key) }
        )
        return shown
    }

    init(genre: BookGenre, client: GenreClient, cards: NewsClient) {
        self.genre = genre
        self.client = client
        self.cards = NewsViewModel(client: cards, caching: false)
    }

    /// Over books already on screen, what failed keeps what it last showed.
    func load() async {
        generation += 1
        let token = generation
        isLoading = true
        defer { if token == generation { isLoading = false } }
        let client = client, genre = genre
        async let pile = capture { try await client.pile(genre) }
        async let offers = capture { try await client.offers(genre) }
        let (books, found) = await (pile, offers)
        guard token == generation else { return }

        withAnimation(.smooth) {
            if case let .success(books) = books { content.pile = books }
            if case let .success(found) = found {
                content.offers = GenreOffers(winners: found.winners, popular: keepingActedOn(found.popular))
            }
        }
        var message: String?
        if case let .failure(error) = books, !isCancellation(error) { message = reportError(error) }
        if case let .failure(error) = found, !isCancellation(error) { message = reportError(error) }
        errorMessage = content.isEmpty ? message : nil
    }

    /// A book just added, wished for or turned down here keeps its place, its
    /// button saying so and taking it back, though the server no longer offers
    /// it: a card turned down leaves once its eye has filled, one taken stays
    /// until the page is left.
    private func keepingActedOn(_ fresh: [AcclaimedBook]) -> [AcclaimedBook] {
        let shown = content.offers?.popular ?? []
        let actedOn = shown.filter(isActedOn)
        var popular = fresh.filter { book in !actedOn.contains { $0.id == book.id } }
        for (index, book) in shown.enumerated() where actedOn.contains(book) {
            popular.insert(book, at: min(index, popular.count))
        }
        return popular
    }

    private func isActedOn(_ book: AcclaimedBook) -> Bool {
        let card = NewsCard.acclaimed(book)
        let wishes = cards.wished
        return cards.choosing.contains(card.key) || wishes.isTurnedDown(card)
            || wishes.state(of: card, isWished: wishes.contains(card.key)) != nil
    }

    private func capture<T: Sendable>(_ work: @Sendable () async throws -> T) async -> Result<T, Error> {
        do { return .success(try await work()) } catch { return .failure(error) }
    }
}
