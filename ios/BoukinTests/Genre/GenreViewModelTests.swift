import Foundation
import Testing
@testable import Boukin

@MainActor
struct GenreViewModelTests {
    private func viewModel(_ client: GenreClient = .preview, cards: NewsClient = .preview) -> GenreViewModel {
        GenreViewModel(genre: .scienceFiction, client: client, cards: cards)
    }

    @Test func loadFillsThePileAndTheOffers() async {
        let viewModel = viewModel()

        await viewModel.load()

        #expect(viewModel.content == .preview)
        #expect(viewModel.isLoading == false)
        #expect(viewModel.errorMessage == nil)
    }

    @Test func theGenreOpenedIsTheOneAsked() async {
        let calls = Calls()
        let viewModel = viewModel(GenreClient(
            pile: { calls.record("pile \($0.rawValue)"); return [] },
            offers: { calls.record("offers \($0.rawValue)"); return GenreOffers() }
        ))

        await viewModel.load()

        #expect(Set(calls.all) == ["pile scienceFiction", "offers scienceFiction"])
    }

    @Test func aChartThatDoesNotAnswerLeavesThePile() async {
        var client = GenreClient.preview
        client.offers = { _ in throw Boom() }
        let viewModel = viewModel(client)

        await viewModel.load()

        #expect(viewModel.content.pile == GenreContent.preview.pile)
        // Unknown, not empty: the page must not say there is no chart.
        #expect(viewModel.content.offers == nil)
        #expect(viewModel.errorMessage == nil)
    }

    @Test func failureOverNothingIsShown() async {
        let viewModel = viewModel(GenreClient(pile: { _ in throw Boom() }, offers: { _ in throw Boom() }))

        await viewModel.load()

        #expect(viewModel.content.isEmpty)
        #expect(viewModel.errorMessage != nil)
    }

    @Test func failureOverBooksKeepsThem() async {
        let fails = Flag()
        let viewModel = viewModel(GenreClient(
            pile: { _ in if fails.isOn { throw Boom() }; return GenreContent.preview.pile },
            offers: { _ in if fails.isOn { throw Boom() }; return GenreOffers(popular: AcclaimedBook.previews) }
        ))
        await viewModel.load()
        fails.isOn = true

        await viewModel.load()

        #expect(viewModel.content.pile == GenreContent.preview.pile)
        #expect(viewModel.content.offers?.popular == AcclaimedBook.previews)
        #expect(viewModel.errorMessage == nil)
    }

    /// The server no longer offers a book once added: its card stays where it
    /// is, its button saying so.
    @Test func aBookJustAddedKeepsItsPlace() async throws {
        let added = Flag()
        let books = AcclaimedBook.previews
        let viewModel = viewModel(GenreClient(
            pile: { _ in [] },
            offers: { _ in GenreOffers(popular: added.isOn ? books.filter { $0.id != books[1].id } : books) }
        ))
        await viewModel.load()
        let card = NewsCard.acclaimed(books[1])

        await viewModel.cards.add(card, .toRead, as: .book, hidden: false)
        added.isOn = true
        await viewModel.load()

        #expect(viewModel.content.offers?.popular == books)
        #expect(viewModel.cards.wished.state(of: card, isWished: false) == .toRead(isAudio: false))
    }

    /// It stays while the page is on screen, and leaves with it.
    @Test func aBookTakenLeavesOnceThePageIsLeft() async {
        let books = AcclaimedBook.previews
        let viewModel = viewModel()
        await viewModel.load()
        let card = NewsCard.acclaimed(books[0])

        await viewModel.cards.add(card, .toRead, as: .book, hidden: false)
        #expect(viewModel.shown == viewModel.content)

        viewModel.cards.leaveTaken { _ in false }
        #expect(viewModel.shown.offers?.popular == viewModel.content.offers?.popular.filter { $0.id != books[0].id })
    }

    /// Its eye filled: the card leaves, the others and the prizes stay.
    @Test func aBookTurnedDownLeavesOnceItsEyeHasFilled() async {
        let books = AcclaimedBook.previews
        let viewModel = viewModel()
        await viewModel.load()
        let card = NewsCard.acclaimed(books[0])

        await viewModel.cards.dismiss(card)
        #expect(viewModel.shown == viewModel.content)

        viewModel.cards.setHidden(true, card)
        #expect(viewModel.shown.offers?.popular == viewModel.content.offers?.popular.filter { $0.id != books[0].id })
        #expect(viewModel.shown.offers?.winners == viewModel.content.offers?.winners)
    }

    /// Added from its own page, no card says it: the book leaves the list.
    @Test func aBookTakenElsewhereLeaves() async {
        let taken = Flag()
        let books = AcclaimedBook.previews
        let viewModel = viewModel(GenreClient(
            pile: { _ in [] },
            offers: { _ in GenreOffers(popular: taken.isOn ? Array(books.dropFirst()) : books) }
        ))
        await viewModel.load()
        taken.isOn = true

        await viewModel.load()

        #expect(viewModel.content.offers?.popular == Array(books.dropFirst()))
    }
}
