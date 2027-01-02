import SwiftUI

/// A volume announced or just out: its description, asked for when its page
/// opens, its saga's row, the saga's alerts, and its addition to the pile.
@MainActor
@Observable
final class AnnouncedVolumeViewModel {
    init(opened: DiscoveryVolume, client: DiscoverClient) {
        self.opened = opened
        self.client = client
        let item = ReleaseItem.sagaVolume(seriesId: opened.saga.series.seriesId, number: opened.volume.number)
        describer = ReleaseDescriber(release: opened.volume.release) { try await client.describe(item) }
    }

    let opened: DiscoveryVolume
    private let client: DiscoverClient
    private let describer: ReleaseDescriber

    private(set) var added = false
    /// What the "+" made of the volume, said in its capsule.
    private(set) var taken: TakenState?
    /// On the wishlist, from "Envies".
    private(set) var isWished = false
    /// Bumped on each refusal: the hero's buttons shake.
    private(set) var refusals = 0
    /// The book put on the shelf and the wish made here, which a second tap
    /// takes back.
    private var bookAdded: String?
    private var wishId: String?
    /// The editions the "+" offers to await, as the server's rule has it:
    /// its recording for a printed volume in the app's language, its
    /// translation too for one in another.
    private(set) var awaitable: [ReleaseFormat] = []
    /// The edition awaited, here or before the page opened, which its
    /// capsule pressed again gives up.
    private var awaitedId: String?
    /// The story told known here, by the key that forgets it.
    private var knownKey: String?
    /// Whether the saga alerts on its volumes' days: it is followed, or the
    /// volume would not be shown. Turned at once on a tap, the call made
    /// behind it, as on the saga's page.
    private(set) var isFollowed = true
    /// The saga's volumes, held or lacking, for the row on the page.
    private(set) var sagaVolumes: [SeriesStripItem] = []
    /// The saga's catalogue is being built: the row says more volumes come.
    private(set) var isCataloguingSaga = false
    /// Why the addition failed, for the alert; nil once read.
    var addFailed: String?

    /// The volume as its list drew it, then as the server described it.
    var shown: Book { opened.book(of: describer.release) }
    var isDescribing: Bool { describer.isDescribing }
    /// The volume as the server described it: where it is ordered.
    var described: Release { describer.release }
    /// The release the page shows: its cover is picked for every reader.
    var releaseKey: String { describer.release.key }

    /// The cover picked for it, drawn at once.
    func drawCover(_ url: URL) { describer.drawCover(url) }

    /// Its description. A cover found for a volume its lists drew without one
    /// is written by the server into the saga's catalogue, which every saga
    /// strip reads: the lists left open behind the page are told, so the
    /// stand-in does not wait for a relaunch.
    func describe() async {
        let drewCover = describer.release.coverURL != nil
        await describer.describe()
        guard !drewCover, describer.release.coverURL != nil else { return }
        NotificationCenter.default.post(
            name: .boukinDataDidChange,
            object: DataChange.series(id: opened.saga.series.seriesId)
        )
    }

    /// The saga's row: the stored catalogue at once, then the catalogue built
    /// when none lists a volume the reader lacks — one grounded call for a
    /// saga nobody catalogued, paid once for every reader. Nothing when it
    /// fails, the page whole without it.
    func loadSaga() async {
        let series = opened.saga.series
        guard let volumes = try? await client.sagaVolumes(series.seriesId, series.language) else { return }
        withAnimation(.snappy) { sagaVolumes = volumes }
        let proposal = series.author.map { SeriesProposal(name: series.name, author: $0) }
        guard !volumes.listsLackingVolume else { return }
        withAnimation(.smooth) { isCataloguingSaga = true }
        defer { withAnimation(.smooth) { isCataloguingSaga = false } }
        guard let built = try? await client.cataloguedSagaVolumes(series.seriesId, series.language, proposal),
              built.listsLackingVolume
        else { return }
        withAnimation(.snappy) { sagaVolumes = built }
    }

    /// The bell turns at once; a refusal turns it back.
    func toggleFollowed() async {
        let followed = !isFollowed
        isFollowed = followed
        do {
            try await client.setSagaFollowed(opened.saga.series.seriesId, followed)
        } catch {
            _ = reportError(error)
            if isFollowed == followed { isFollowed = !followed }
        }
    }

    /// Onto the pile, filed in its saga at its number, or read already, or
    /// on the wishlist. A recording is best put on the pile through the
    /// reader's Audible account: it keeps its link to the title, as an import
    /// does. Without one, or when Audible sells none, it is added from its
    /// page, as a printed volume is.
    /// `format`: the menu's section; nil, the saga's. `hidden`: kept from
    /// friends from its first write.
    func add(_ addition: UnownedBookAddition = .pile, _ format: BookFormat? = nil, hidden: Bool = false) async {
        let series = opened.saga.series
        let format = format ?? opened.draft(from: shown).format
        if addition == .wishlist {
            await addWish(in: format)
            return
        }
        let isAudio = format == .audiobook
        let state: TakenState = addition == .read ? .read(isAudio: isAudio) : .toRead(isAudio: isAudio)
        if addition == .pile, isAudio, series.isAudio {
            do {
                bookAdded = try await client.addAudibleVolume(series.seriesId, opened.volume.number, hidden)
                took(state)
                return
            } catch {
                let code = (error as? APIError)?.domainCode
                if code != "NOT_FOUND" && code != "AUDIBLE_NOT_CONNECTED" { _ = reportError(error) }
            }
        }
        do {
            var draft = opened.draft(from: shown).carried(to: format)
            if addition == .read { draft.status = .read }
            draft.hidden = hidden
            bookAdded = try await client.addSuggestion(draft)
            took(state)
        } catch {
            refusals += 1
            addFailed = reportError(error)
        }
    }

    /// What the "+" offers to await, and whether an edition of the volume
    /// is awaited already: then its capsule says so. Nothing when it fails,
    /// the "+" whole without it.
    func loadOffer() async {
        guard let offer = try? await client.editionOffer(opened.draft(from: shown)) else { return }
        withAnimation(.snappy) {
            awaitable = offer.awaitable
            if let edition = offer.awaited.first, taken == nil {
                awaitedId = edition.id
                taken = .awaited(edition.format)
            }
        }
    }

    /// Awaits the volume's edition in a format, filed under Découvrir as a
    /// wish made here is. Awaiting looks it up on the web once, shared with
    /// every reader awaiting it.
    func awaitEdition(_ format: ReleaseFormat) async {
        do {
            awaitedId = try await client.awaitEdition(opened.draft(from: shown), format, .discovery).id
            taken = .awaited(format)
        } catch {
            refusals += 1
            addFailed = reportError(error)
        }
    }

    /// The volume known already, read or seen on screen: no book of it kept.
    func know(_ known: KnownAs) async {
        do {
            let story = KnownStory(opened.draft(from: shown), originalTitle: describer.release.originalTitle)
            knownKey = try await client.tellKnown(story, known)
            taken = .known(known.how)
        } catch {
            refusals += 1
            addFailed = reportError(error)
        }
    }

    /// The capsule pressed again: the volume leaves the shelf, the edition
    /// awaited stops being watched, or the story may be offered again.
    func undoAdd() async {
        if case .known = taken {
            do {
                if let knownKey { try await client.forgetKnown(knownKey) }
                knownKey = nil
                taken = nil
            } catch {
                refusals += 1
                addFailed = reportError(error)
            }
            return
        }
        if case .awaited = taken {
            do {
                if let awaitedId { try await client.stopAwaiting(awaitedId) }
                awaitedId = nil
                taken = nil
            } catch {
                refusals += 1
                addFailed = reportError(error)
            }
            return
        }
        do {
            if let bookAdded { try await client.deleteBook(bookAdded) }
            bookAdded = nil
            taken = nil
            added = false
        } catch {
            refusals += 1
            addFailed = reportError(error)
        }
    }

    /// "Ajouter aux envies": onto the wishlist in a format.
    private func addWish(in format: BookFormat) async {
        guard wishId == nil else { return }
        do {
            wishId = try await client.wish(opened.draft(from: shown).carried(to: format), .discovery, nil)
            isWished = true
        } catch {
            refusals += 1
            addFailed = reportError(error)
        }
    }

    /// "Envies": onto the wishlist in the saga's format, or off it again.
    func toggleWish() async {
        guard let wishId else {
            await addWish(in: opened.draft(from: shown).format)
            return
        }
        do {
            try await client.removeWish(wishId)
            self.wishId = nil
            isWished = false
        } catch {
            refusals += 1
            addFailed = reportError(error)
        }
    }

    private func took(_ state: TakenState) {
        taken = state
        added = true
    }
}
