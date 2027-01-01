import Foundation
import Testing

@testable import Shiori

/// What was shared to the app, and where the scan begins on it.
struct SharedIntakeTests {
    private func start(text: String? = nil, url: String? = nil, image: Data? = nil) -> String? {
        SharedIntake(text: text, url: url, receivedAt: .now).start(image: image)?.id
    }

    @Test func theImageThenThePageThenTheTitle() {
        #expect(start(text: "Dune", url: "https://a.fr/b", image: Data([1, 2])) == "photo-2")
        #expect(start(text: "Dune", url: "https://a.fr/b") == "link-https://a.fr/b")
        #expect(start(text: " Dune ") == "title-Dune")
        #expect(start(text: "  ") == nil)
        #expect(start() == nil)
    }

    @Test(arguments: [
        ("Regarde cette vidéo ! https://vm.tiktok.com/ZNabc123/", "https://vm.tiktok.com/ZNabc123/"),
        ("https://www.instagram.com/reel/xyz/?igsh=1", "https://www.instagram.com/reel/xyz/?igsh=1"),
        ("Le Nom du vent (https://www.babelio.com/livres/1).", "https://www.babelio.com/livres/1"),
    ])
    func aTextAroundALinkIsThatPage(text: String, link: String) {
        #expect(start(text: text) == "link-\(link)")
    }

    @Test(arguments: ["Le Nom du vent", "S.N.U.F.F.", "amazon.fr", "Ready Player One, d'Ernest Cline"])
    func aTextWithoutOneIsATitle(text: String) {
        #expect(start(text: text) == "title-\(text)")
    }
}
