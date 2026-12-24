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
    var errorMessage: String?
    /// The pictures the portrait picker offers: nil while they are sought.
    private(set) var portraitChoices: [PortraitChoice]?
    private(set) var portraitChoicesFailed: String?

    var isFavorite: Bool { page?.favorite ?? false }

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
            guard var built = try await client.catalogue(name) else { return }
            // The server read the heart before the search: one given or taken
            // back since is the page's.
            built.favorite = isFavorite
            withAnimation(.smooth) { page = built }
        } catch {
            guard !isCancellation(error) else { return }
            _ = reportError(error)
        }
    }

    /// Hearts the account, or takes the heart back: drawn at once, put back
    /// if the server refused.
    func toggleFavorite() async {
        guard page != nil else { return }
        let wanted = !isFavorite
        page?.favorite = wanted
        do {
            page?.favorite = try await client.setFavorite(name, wanted)
        } catch {
            page?.favorite = !wanted
            guard !isCancellation(error) else { return }
            errorMessage = reportError(error)
        }
    }

    /// The account corrected from the edit form or the portrait picker: the
    /// page takes the server's answer. Answers the message to show, or nil
    /// once saved.
    func correct(_ correction: InfluencerCorrection) async -> String? {
        do {
            if let corrected = try await client.correct(name, correction) {
                withAnimation(.smooth) { page = corrected }
            }
            return nil
        } catch let error as APIError where error.domainCode == "PORTRAIT_NOT_AN_IMAGE" {
            // The link to a page, pasted for its photo: the reader's slip,
            // nothing for Sentry.
            return String(localized: "Cette adresse mène à une page, pas à une image. Ouvrez la photo seule, puis copiez son adresse.")
        } catch {
            return reportError(error)
        }
    }

    /// The pictures the portrait picker offers, sought when it opens.
    func loadPortraitChoices() async {
        portraitChoices = nil
        portraitChoicesFailed = nil
        do {
            portraitChoices = try await client.portraitChoices(name)
        } catch {
            guard !isCancellation(error) else { return }
            portraitChoicesFailed = reportError(error)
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
