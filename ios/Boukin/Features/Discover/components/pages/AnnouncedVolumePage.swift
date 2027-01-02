import SwiftUI

/// Everything an announced volume's page can ask for.
enum AnnouncedVolumeAction {
    case close
    /// On the pile, read already or on the wishlist, filed in its saga at
    /// its number, in the format of the menu's section.
    case add(UnownedBookAddition, BookFormat, hidden: Bool)
    /// The "+"'s capsule pressed again: off the shelf.
    case undoAdd
    /// The story known already, no book of it kept.
    case known(KnownAs)
    /// "Envies": onto the wishlist, or off it.
    case toggleWish
    /// Its edition awaited in a format, from the "+".
    case awaitEdition(ReleaseFormat)
    case openSaga
    /// The saga's alerts on or off, from the bell.
    case toggleFollowed
    /// One of the reader's own volumes in the saga's row.
    case openVolume(Book)
    /// A volume of the saga the reader lacks, in the saga's row.
    case openLacking(DiscoveredVolume)
    /// Another cover picked for it, for every reader.
    case chooseCover
}

/// A volume announced, opened from "Nouveautés", Découvrir or its saga, drawn
/// as a book not in the library is (`UnownedBookPage`): the reader's own book page,
/// its day pinned in the hero's corner. It opens at once on what the look on
/// the web found, then fills in as a book's page — summary, genre, pages,
/// publisher, narrators — once the model described it, for every reader at
/// once, so it spends no scan. The bell is the saga's: it alerts on every
/// volume's day.
struct AnnouncedVolumePage: View {
    let opened: DiscoveryVolume
    /// The book once described, or as the look on the web knows it until then.
    let shown: Book
    let isDescribing: Bool
    /// The volume as the server described it, whose store a row's volume may
    /// lack: the recording's page once Audible confirmed it. Nil reads the
    /// volume as it was opened.
    var described: Release? = nil
    let added: Bool
    /// Whether the saga's row leads to its page. Not when it was opened from
    /// the saga's page, which is right under it: the row leads back.
    let linksToSaga: Bool
    var isFollowed = true
    /// What the "+" made of it, "Envies" and the refusals that shake them.
    var taken: TakenState? = nil
    var isWished = false
    var refusals = 0
    /// The editions the "+" offers to await.
    var awaitable: [ReleaseFormat] = []
    var sagaVolumes: [SeriesStripItem] = []
    /// The saga's catalogue is being built: covers wait in the row.
    var isCataloguingSaga = false
    /// False when the page is pushed: Back closes it, not a Close button.
    var showsClose = true
    let onAction: (AnnouncedVolumeAction) async -> Void

    var body: some View {
        UnownedBookPage(
            book: shown,
            releaseDate: opened.volume.date,
            isDescribing: isDescribing,
            store: store,
            isAlerted: isFollowed,
            state: state,
            isOut: isOutUndated ? true : nil,
            isAdded: added,
            sagaName: opened.saga.series.name,
            sagaVolumes: sagaVolumes,
            isCataloguingSaga: isCataloguingSaga,
            showsClose: showsClose,
            onClose: { act(.close) },
            additions: [.pile, .read],
            onAddInFormat: { await onAction(.add($0, $1, hidden: $2)) },
            isWished: isWished,
            onToggleWish: { await onAction(.toggleWish) },
            taken: taken,
            onUndo: { await onAction(.undoAdd) },
            onKnow: { await onAction(.known($0)) },
            refusals: refusals,
            awaitable: awaitable,
            onAwait: { await onAction(.awaitEdition($0)) },
            onToggleBell: { act(.toggleFollowed) },
            onOpenSaga: { act(linksToSaga ? .openSaga : .close) },
            onOpenVolume: { act(.openVolume($0)) },
            onOpenLacking: { act(.openLacking($0)) },
            onChooseCover: { act(.chooseCover) }
        )
    }

    /// Closing and opening the saga: nothing to wait for.
    private func act(_ action: AnnouncedVolumeAction) {
        Task { await onAction(action) }
    }

    private var store: UnownedBookStore? {
        let series = opened.saga.series
        return DiscoveredVolume(number: opened.volume.number, release: described ?? opened.volume.release)
            .store(isAudio: series.isAudio, author: series.author ?? "")
    }

    /// Out by the saga's word, on a day nobody knows: never drawn as announced.
    var isOutUndated: Bool {
        opened.volume.date == nil && opened.volume.release.state == .available
    }

    /// Said on the detail line only when the calendar leaf in the corner does
    /// not say it already: once added, once out, or announced with no date yet.
    private var state: BookState? {
        if added { return .addedToPile }
        if isOutUndated { return nil }
        if let date = opened.volume.date, ReleaseDateText.isUpcoming(date) { return nil }
        return .release(opened.volume.date)
    }
}

#Preview("Announced") {
    NavigationStack {
        AnnouncedVolumePage(
            opened: .preview,
            shown: DiscoveryVolume.preview.book,
            isDescribing: true,
            added: false,
            linksToSaga: true
        ) { _ in }
    }
}

#Preview("Described, added") {
    NavigationStack {
        AnnouncedVolumePage(
            opened: .preview,
            shown: DiscoveryVolume.preview.book(of: DiscoveryVolume.preview.volume.release.describedForPreview),
            isDescribing: false,
            added: true,
            linksToSaga: true,
            sagaVolumes: [
                .missing(key: "dcc-7", number: 7, title: "La Parade de Mondes", forthcoming: false),
                .missing(key: "dcc-8", number: 8, title: "Le Livre du Carnage", forthcoming: true, date: "2026-11-05"),
            ]
        ) { _ in }
    }
}
