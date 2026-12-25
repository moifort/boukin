import Foundation
import Testing
@testable import Shiori

@MainActor
struct WishlistViewModelTests {
    // An edition awaited from a scan: the page opens and asks for the list
    // while the edition is being added, then asks again once it is.
    @Test func theListAskedForFirstNeverReplacesTheOneAskedForAfter() async {
        let (firstAsked, asked) = AsyncStream.makeStream(of: Void.self)
        let (firstReleased, release) = AsyncStream.makeStream(of: Void.self)
        let isLater = Flag()
        var client = WishlistClient.preview
        client.wishlist = {
            if isLater.isOn { return .preview }
            isLater.isOn = true
            asked.finish()
            for await _ in firstReleased {}
            return Wishlist()
        }
        let viewModel = WishlistViewModel(client: client, caching: false)

        let first = Task { await viewModel.loadOnAppear() }
        for await _ in firstAsked {}
        await viewModel.load()
        release.finish()
        await first.value

        #expect(viewModel.wishlist == .preview)
        #expect(!viewModel.isLoading)
    }
}
