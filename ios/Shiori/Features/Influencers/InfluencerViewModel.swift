import SwiftUI

/// An influencer's page: the reader's books they recommended, loaded by the
/// name a recommendation gives them.
@MainActor
@Observable
final class InfluencerViewModel {
    let name: String

    private(set) var page: InfluencerPage?
    private(set) var isLoading = true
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
}
