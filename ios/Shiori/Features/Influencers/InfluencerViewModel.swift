import SwiftUI

/// An influencer's page: the reader's books they recommended, loaded by the
/// name a recommendation gives them.
@MainActor
@Observable
final class InfluencerViewModel {
    let name: String

    private(set) var page: InfluencerPage?
    private(set) var isLoading = true
    /// The AI is looking them up on the web: the pill says so.
    private(set) var isCataloguing = false
    private(set) var errorMessage: String?

    private let client: InfluencersClient

    init(name: String, client: InfluencersClient) {
        self.name = name
        self.client = client
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let fresh = try await client.page(name)
            withAnimation(page == nil ? nil : .smooth) { page = fresh }
            errorMessage = nil
        } catch {
            guard !isCancellation(error) else { return }
            // Over the page on screen, a failed refresh says nothing.
            if page == nil { errorMessage = reportError(error) } else { _ = reportError(error) }
        }
    }

    /// Looks up an account the page found awaiting it: the books stay on
    /// screen while the AI searches, then the picture and the words slide in.
    func buildCatalogueIfAwaiting() async {
        guard page?.isAwaitingCatalogue == true, !isCataloguing else { return }
        isCataloguing = true
        defer { isCataloguing = false }
        do {
            let built = try await client.catalogue(name)
            withAnimation(.smooth) { if let built { page = built } }
        } catch {
            guard !isCancellation(error) else { return }
            _ = reportError(error)
        }
    }
}

/// The Library's list of influencers, in the order the pills chose.
@MainActor
@Observable
final class InfluencerListViewModel {
    private(set) var influencers: [FollowedInfluencer] = []
    private(set) var order: InfluencerListOrder
    private(set) var isLoading = true
    private(set) var errorMessage: String?

    private let client: InfluencersClient

    init(client: InfluencersClient, order: InfluencerListOrder = .recent) {
        self.client = client
        self.order = order
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        let asked = order
        do {
            let fresh = try await client.list(asked)
            // A pill tapped meanwhile wins: its own load draws its rows.
            guard asked == order else { return }
            withAnimation(influencers.isEmpty ? nil : .smooth) { influencers = fresh }
            errorMessage = nil
        } catch {
            guard !isCancellation(error) else { return }
            if influencers.isEmpty { errorMessage = reportError(error) } else { _ = reportError(error) }
        }
    }

    func show(_ order: InfluencerListOrder) async {
        guard order != self.order else { return }
        self.order = order
        await load()
    }
}
