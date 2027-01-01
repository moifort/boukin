import Foundation
import Testing
@testable import Shiori

@MainActor
struct ScanViewModelTests {
    @Test func recognisedCoverGoesToReview() async {
        let viewModel = ScanViewModel(client: .preview)

        await viewModel.capture(Data([1]))

        #expect(viewModel.step == .review)
        #expect(viewModel.draft?.title == "Dune")
    }

    @Test func unreadCoverSaysNoResult() async {
        var client = ScanClient.preview
        client.scan = { _ in ScannedBook(recognized: false) }
        let viewModel = ScanViewModel(client: client)

        await viewModel.capture(Data([1]))

        #expect(viewModel.step == .noResult)
    }

    @Test func spentAllowanceOpensThePaywall() async {
        var client = ScanClient.preview
        client.scan = { _ in throw APIError.domain(code: "QUOTA_EXHAUSTED", messages: []) }
        let viewModel = ScanViewModel(client: client)

        await viewModel.capture(Data([1]))

        #expect(viewModel.paywallShown)
        #expect(viewModel.step == .camera)
    }

    // A screenshot shared from TikTok drew the viewfinder before the analysis.
    @Test(arguments: [ScanScreen.Start.photo(Data([1])), .link("https://example.com"), .title("Dune")])
    func whatIsSharedOrTypedNeverOpensTheCamera(start: ScanScreen.Start) async {
        var client = ScanClient.preview
        client.scan = { _ in throw APIError.domain(code: "QUOTA_EXHAUSTED", messages: []) }
        client.lookUpLink = { _ in throw APIError.domain(code: "QUOTA_EXHAUSTED", messages: []) }
        client.lookUpTitle = { _ in throw APIError.domain(code: "QUOTA_EXHAUSTED", messages: []) }
        let viewModel = ScanViewModel(opensCamera: start.opensCamera, client: client)
        #expect(viewModel.step == .analyzing)

        // Nor behind the paywall.
        switch start {
        case let .photo(data): await viewModel.capture(data)
        case let .link(link): await viewModel.lookUp(link: link)
        case let .title(title): await viewModel.lookUp(title: title)
        case .camera: Issue.record("the camera is not among them")
        }
        #expect(viewModel.paywallShown)
        #expect(viewModel.step == .analyzing)
    }

    // A video's address names no book: a capture is offered in its place.
    @Test func aCaptureChosenAfterALinkWithoutABookReplacesIt() async {
        var client = ScanClient.preview
        client.lookUpLink = { _ in ScannedBook(recognized: false) }
        client.scan = { _ in ScannedBook(recognized: false) }
        let viewModel = ScanViewModel(opensCamera: false, client: client)

        await viewModel.lookUp(link: "https://vm.tiktok.com/ZNabc123/")
        #expect(viewModel.step == .noResult)
        #expect(viewModel.sharedLink != nil)

        await viewModel.capture(Data([1]))
        #expect(viewModel.step == .noResult)
        #expect(viewModel.sharedLink == nil)
    }

    @Test func anotherPhotoAskedFromAShareOpensTheCamera() async {
        var client = ScanClient.preview
        client.scan = { _ in throw APIError.domain(code: "QUOTA_EXHAUSTED", messages: []) }
        let viewModel = ScanViewModel(opensCamera: false, client: client)

        viewModel.retake()
        #expect(viewModel.step == .camera)

        // And stays there behind the paywall: nothing is analysed any more.
        await viewModel.capture(Data([1]))
        #expect(viewModel.paywallShown)
        #expect(viewModel.step == .camera)
    }

    @Test func theScannerStillOpensOnTheCamera() {
        #expect(ScanScreen.Start.camera.opensCamera)
        #expect(ScanViewModel(client: .preview).step == .camera)
    }

    @Test func anUnreadablePhotoIsSaidRatherThanAnalysedForever() {
        let viewModel = ScanViewModel(opensCamera: false, client: .preview)

        viewModel.photoIsUnreadable()

        #expect(viewModel.step == .noResult)
    }

    @Test func failedAnalysisKeepsTheShotForARetry() async {
        let fails = Flag()
        fails.isOn = true
        var client = ScanClient.preview
        client.scan = { _ in
            if fails.isOn { throw Boom() }
            return .preview
        }
        let viewModel = ScanViewModel(client: client)
        await viewModel.capture(Data([1]))
        #expect(viewModel.step == .failed)

        fails.isOn = false
        await viewModel.retry()

        #expect(viewModel.step == .review)
    }

    @Test func saveFilesARenamedSagaThenRatesThenHearts() async {
        let calls = Calls()
        var client = ScanClient.preview
        client.add = { draft in
            calls.record("add series=\(draft.series?.name ?? "none")")
            return .preview
        }
        client.update = { _, _ in
            calls.record("file")
            return .preview
        }
        client.rate = { _, stars in
            calls.record("rate \(stars.starsText)")
            return .preview
        }
        client.setFavorite = { _, _ in
            calls.record("heart")
            return .preview
        }
        let viewModel = ScanViewModel(client: client)
        var draft = ScannedBook.preview.asDraft
        draft.series = SeriesMembership(id: "dune", name: "Dune", volume: 1, kind: .main)
        draft.rating = 5
        draft.favorite = true

        let book = await viewModel.save(draft, series: SeriesPlacement(name: "Le cycle de Dune", volume: 1))

        #expect(book != nil)
        #expect(calls.all == ["add series=none", "file", "rate 5", "heart"])
    }

    @Test func theNetworkOfAScreenshotFollowsItsAccountAlone() {
        var scanned = ScannedBook.preview
        scanned.postedBy = "@lecturesdelea"
        scanned.postedOn = .tiktok
        var draft = scanned.asDraft
        #expect(draft.recommendation?.recommenderName == "@lecturesdelea")
        #expect(draft.recommendedOn == .tiktok)

        // Words added keep the account, and so its network.
        draft.correct(recommendation: BookRecommendation(recommenderName: "@lecturesdelea", comment: "À lire."))
        #expect(draft.recommendedOn == .tiktok)

        // Somebody else named was not on the screenshot.
        draft.correct(recommendation: BookRecommendation(recommenderName: "Camille"))
        #expect(draft.recommendation?.recommenderName == "Camille")
        #expect(draft.recommendedOn == nil)

        // Nor does it outlive the recommendation taken away.
        draft = scanned.asDraft
        draft.correct(recommendation: nil)
        #expect(draft.recommendedOn == nil)
    }

    @Test func whatWasSharedSaysSoEvenWithNoNetworkRead() async {
        var client = ScanClient.preview
        let shared = ScanViewModel(origin: .share, opensCamera: false, client: client)
        await shared.capture(Data())
        #expect(shared.draft?.sharedOn == .other)

        let photographed = ScanViewModel(client: client)
        await photographed.capture(Data())
        #expect(photographed.draft?.sharedOn == nil)

        // A cover photographed after a share is a scan.
        shared.retake()
        await shared.capture(Data())
        #expect(shared.draft?.sharedOn == nil)

        // The network read wins, its account legible or not.
        client.scan = { _ in
            var scanned = ScannedBook.preview
            scanned.postedOn = .tiktok
            return scanned
        }
        let screenshot = ScanViewModel(origin: .share, opensCamera: false, client: client)
        await screenshot.capture(Data())
        #expect(screenshot.draft?.sharedOn == .tiktok)
        #expect(screenshot.draft?.recommendedOn == nil)
    }

    @Test func refusedAddSaysSo() async {
        var client = ScanClient.preview
        client.add = { _ in throw Boom() }
        let viewModel = ScanViewModel(client: client)

        let book = await viewModel.save(ScannedBook.preview.asDraft)

        #expect(book == nil)
        #expect(viewModel.error != nil)
    }

    @Test func aSagaNobodyCataloguedIsCataloguedForTheReview() async throws {
        let calls = Calls()
        var client = ScanClient.preview
        // Nobody opened the saga yet: the stored read knows no volume.
        client.sagaVolumes = { _, _ in [] }
        client.cataloguedSagaVolumes = { id, language, proposal in
            calls.record("build \(id) \(language?.rawValue ?? "-") \(proposal?.name ?? "-") / \(proposal?.author ?? "-")")
            return [
                .missing(key: "1", number: 1, title: "Empire of Silence", forthcoming: false),
                .missing(key: "4", number: 4, title: "Kingdoms of Death", forthcoming: false),
            ]
        }
        client.scan = { _ in
            ScannedBook(
                recognized: true, title: "Kingdoms of Death", authors: ["Christopher Ruocchio"],
                series: SeriesMembership(id: "sun-eater~en", name: "The Sun Eater", volume: 4, kind: .main)
            )
        }
        let viewModel = ScanViewModel(client: client)
        await viewModel.capture(Data([1]))
        await viewModel.loadSagaVolumes(language: .en)

        #expect(calls.all == ["build sun-eater~en en The Sun Eater / Christopher Ruocchio"])
        #expect(viewModel.sagaVolumes.count == 2)
    }

    @Test func theReviewSaysTheCatalogueIsBeingBuilt() async throws {
        final class Watched: @unchecked Sendable { var viewModel: ScanViewModel? }
        let watched = Watched()
        let calls = Calls()
        var client = ScanClient.preview
        client.sagaVolumes = { _, _ in [] }
        client.cataloguedSagaVolumes = { _, _, _ in
            let building = await MainActor.run { watched.viewModel?.isCataloguingSaga ?? false }
            calls.record("building \(building)")
            return [.missing(key: "1", number: 1, title: "Tome 1", forthcoming: false)]
        }
        client.scan = { _ in
            ScannedBook(
                recognized: true, title: "Tome 2", authors: ["A"],
                series: SeriesMembership(id: "s", name: "Saga", volume: 2, kind: .main)
            )
        }
        let viewModel = ScanViewModel(client: client)
        watched.viewModel = viewModel
        await viewModel.capture(Data([1]))
        await viewModel.loadSagaVolumes(language: nil)

        #expect(calls.all == ["building true"])
        #expect(!viewModel.isCataloguingSaga)
    }

    @Test func aCatalogueAlreadyStoredIsNotAskedAgain() async throws {
        let calls = Calls()
        var client = ScanClient.preview
        client.sagaVolumes = { _, _ in [.missing(key: "1", number: 1, title: "Tome 1", forthcoming: false)] }
        client.cataloguedSagaVolumes = { _, _, _ in
            calls.record("build")
            return []
        }
        client.scan = { _ in
            ScannedBook(
                recognized: true, title: "Tome 2", authors: ["A"],
                series: SeriesMembership(id: "s", name: "Saga", volume: 2, kind: .main)
            )
        }
        let viewModel = ScanViewModel(client: client)
        await viewModel.capture(Data([1]))
        await viewModel.loadSagaVolumes(language: nil)

        #expect(calls.all.isEmpty)
        #expect(viewModel.sagaVolumes.count == 1)
    }

    @Test func nothingToAwaitWithoutALanguage() async {
        let viewModel = ScanViewModel(client: .preview)

        await viewModel.loadAwaitable(language: nil, format: .book)
        #expect(viewModel.awaitable.isEmpty)

        await viewModel.loadAwaitable(language: .en, format: .book)
        #expect(viewModel.awaitable == [.audiobook])
    }

    /// A client whose saga nobody catalogued yet, recording what is asked.
    private func cataloguing(_ calls: Calls, wait: @escaping @Sendable () async -> Void = {}) -> ScanClient {
        var client = ScanClient.preview
        client.scan = { _ in
            ScannedBook(
                recognized: true, title: "Tome 2", authors: ["A"],
                series: SeriesMembership(id: "s", name: "Saga", volume: 2, kind: .main)
            )
        }
        client.sagaVolumes = { _, _ in [] }
        client.cataloguedSagaVolumes = { _, _, _ in
            calls.record("catalogue")
            await wait()
            return []
        }
        return client
    }

    @Test func theSameEditionReopenedHasNoCatalogueBuiltAgain() async {
        let calls = Calls()
        let viewModel = ScanViewModel(client: cataloguing(calls))
        await viewModel.capture(Data([1]))

        await viewModel.loadReview(language: .en, format: .book)
        await viewModel.loadReview(language: .en, format: .book)
        #expect(calls.all.count == 1)

        await viewModel.loadReview(language: .fr, format: .book)
        #expect(calls.all.count == 2)
    }

    // The page's task is cancelled as the review is put away.
    @Test func aReviewPutAwayDuringTheCatalogueNeverPaysItTwice() async {
        let calls = Calls(), gate = AsyncStream.makeStream(of: Void.self)
        let viewModel = ScanViewModel(client: cataloguing(calls) { for await _ in gate.stream {} })
        await viewModel.capture(Data([1]))

        let page = Task { await viewModel.loadReview(language: .en, format: .book) }
        await eventually { !calls.all.isEmpty }
        page.cancel()
        let resumed = Task { await viewModel.loadReview(language: .en, format: .book) }
        gate.continuation.finish()
        await page.value
        await resumed.value

        #expect(calls.all.count == 1)
    }

    @Test func whatTheReaderKeepsIsAskedForTheBookAsCorrected() async {
        let fails = Flag(), calls = Calls()
        var client = ScanClient.preview
        client.holdings = { title, _, _ in
            calls.record(title)
            if fails.isOn { throw Boom() }
            return title == "Dune" ? DraftHoldings(ownedCopy: .preview, wanted: [.wish(Wish.previews[0])]) : DraftHoldings()
        }
        let viewModel = ScanViewModel(client: client)
        await viewModel.capture(Data([1]))
        var draft = BookDraft(title: "Dune", authors: ["Frank Herbert"])

        await viewModel.loadHoldings(of: draft)
        #expect(viewModel.ownedCopy == .preview)
        #expect(viewModel.wanted == [.wish(Wish.previews[0])])

        // A failure keeps what was known.
        fails.isOn = true
        await viewModel.loadHoldings(of: draft)
        #expect(viewModel.ownedCopy == .preview)

        fails.isOn = false
        draft.title = "Dune Messiah"
        await viewModel.loadHoldings(of: draft)
        #expect(viewModel.ownedCopy == nil)
        #expect(viewModel.wanted.isEmpty)
        #expect(calls.all == ["Dune", "Dune", "Dune Messiah"])
    }

    @Test func publicRatingLoadsAsynchronouslyOnReview() async {
        let rating = CommunityRating(stars: 4.6, count: 1200)
        var client = ScanClient.preview
        client.publicRating = { _, _, _, _ in rating }
        let viewModel = ScanViewModel(client: client)

        await viewModel.capture(Data([1]))
        #expect(viewModel.communityRating == nil)

        await viewModel.loadPublicRating(language: .fr, format: .book)
        #expect(viewModel.communityRating == rating)
    }
}

@MainActor
struct ShelfImportViewModelTests {
    @Test func detectionTicksWhatCanBeAdded() async {
        let viewModel = ShelfImportViewModel(client: .preview)

        await viewModel.detect(Data([1]))

        #expect(viewModel.step == .checklist)
        // Fondation is owned and the last two spines unread: all left unticked.
        #expect(viewModel.ticked == [0, 1, 3])
    }

    @Test func theMenuTicksAllThatCanBeAddedOrNothing() async {
        let viewModel = ShelfImportViewModel(client: .preview)
        await viewModel.detect(Data([1]))

        viewModel.untickAll()
        #expect(viewModel.ticked.isEmpty)
        viewModel.tickAll()
        #expect(viewModel.ticked == [0, 1, 3])
    }

    // The owned book and the unread spines show no lock: they do not keep the
    // menu from saying that nothing is shared.
    @Test func everyLockClosedByHandSharesNothing() async {
        let viewModel = ShelfImportViewModel(client: .preview)
        await viewModel.detect(Data([1]))

        for id in [0, 1] { viewModel.toggleHidden(id) }
        #expect(!viewModel.sharesNothing)
        viewModel.toggleHidden(3)

        #expect(viewModel.sharesNothing)
    }

    // Neither a spine named afterwards nor an owned book ticked slips through shared.
    @Test func aBookTickedAfterwardsIsNotSharedEither() async {
        let viewModel = ShelfImportViewModel(client: .preview)
        await viewModel.detect(Data([1]))
        for id in [0, 1, 3] { viewModel.toggleHidden(id) }

        viewModel.correct(4, title: "Ubik", authors: [])
        viewModel.toggle(2)

        #expect(viewModel.ticked == [0, 1, 2, 3, 4])
        #expect(viewModel.books.filter { !$0.hidden }.map(\.id) == [5])
        #expect(viewModel.sharesNothing)
        viewModel.shareNothing(false)
        #expect(viewModel.books.filter { $0.hidden }.isEmpty)
    }

    @Test func addingSendsTheLocksOfTheTickedBooks() async {
        let asked = Calls()
        var client = ScanClient.preview
        client.addDetectedBatch = { books in
            for book in books { asked.record("\(book.id) \(book.hidden)") }
            return []
        }
        let viewModel = ShelfImportViewModel(client: client)
        await viewModel.detect(Data([1]))
        viewModel.toggleHidden(1)
        viewModel.toggle(3)

        viewModel.addTicked()

        await eventually { asked.all.count == 2 }
        #expect(asked.all == ["0 false", "1 true"])
    }

    @Test func nothingFoundSaysNoResult() async {
        var client = ScanClient.preview
        client.detectShelf = { _ in [] }
        let viewModel = ShelfImportViewModel(client: client)

        await viewModel.detect(Data([1]))

        #expect(viewModel.step == .noResult)
    }

    @Test func premiumOnlyOpensThePaywall() async {
        var client = ScanClient.preview
        client.detectShelf = { _ in throw APIError.domain(code: "PREMIUM_REQUIRED", messages: []) }
        let viewModel = ShelfImportViewModel(client: client)

        await viewModel.detect(Data([1]))

        #expect(viewModel.paywallShown)
    }

    // Shelf books are free (2026-12-06): no allowance holds any of them back.
    @Test func everyBookThatCanBeAddedIsTicked() async {
        let viewModel = ShelfImportViewModel(client: .preview)

        await viewModel.detect(Data([1]))

        #expect(viewModel.step == .checklist)
        #expect(viewModel.ticked == [0, 1, 3])
    }

    // An unreadable spine shows its cut of the photo in the cover's place.
    @Test func everyUnreadableSpineHasItsCrop() async throws {
        let viewModel = ShelfImportViewModel(client: .preview)
        let jpeg = try #require(ShelfImportFixtures.photo.jpegData(compressionQuality: 0.8))

        await viewModel.detect(jpeg)

        let unread = viewModel.books.filter { !$0.isNamed }
        #expect(unread.map(\.id) == [4, 5])
        for book in unread {
            let crop = try #require(viewModel.crop(of: book))
            #expect(crop.size.height > crop.size.width)
        }
    }

    @Test func coversLoadProgressivelyAfterChecklistOpens() async {
        let cover = URL(string: "https://m.media-amazon.com/images/P/2070612759.01._SCLZZZZZZZ_.jpg")!
        var client = ScanClient.preview
        client.detectShelf = { _ in
            [
                DetectedBook(
                    id: 0,
                    title: "Le Messie de Dune",
                    authors: ["Frank Herbert"],
                    publisher: nil,
                    language: .fr,
                    format: .book,
                    seriesName: "Dune",
                    volume: 2,
                    box: CGRect(x: 0.1, y: 0.1, width: 0.1, height: 0.8),
                    owned: false
                ),
            ]
        }
        client.shelfCovers = { _ in [cover] }
        let viewModel = ShelfImportViewModel(client: client)

        await viewModel.detect(Data([1]))
        #expect(viewModel.step == .checklist)

        for _ in 0 ..< 20 where viewModel.books.first?.coverURL == nil {
            await Task.yield()
        }
        #expect(viewModel.books.first?.coverURL == cover)
    }
}
