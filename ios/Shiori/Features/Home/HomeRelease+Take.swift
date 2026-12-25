import Foundation

/// What the hero's "+ Ajouter" makes of a release: the same menu as every
/// book the reader does not hold, in print or as a recording.
extension HomeRelease {
    /// What an addition or a wish sends: the volume as its page drafts it,
    /// the news as Actualités drafts it. Nil for an edition awaited, on the
    /// wish list already, and for news that names no title yet.
    var draft: BookDraft? {
        switch self {
        case let .volume(volume):
            return volume.draft(from: volume.book)
        case .awaited:
            return nil
        case let .announced(release):
            guard let title = release.title else { return nil }
            var draft = BookDraft(title: title, authors: release.authors)
            draft.format = release.format
            draft.media = release.format == .audiobook ? [] : [.print]
            draft.coverURL = release.coverURL
            draft.language = release.language
            draft.status = .toRead
            return draft
        }
    }

    /// The menu's sections: in print and as a recording.
    var takenFormats: [BookFormat] {
        HomePage.releaseTile(self).format.takenAs
    }

    /// What the button says before any choice is made here: an edition
    /// awaited says so, and a tap offers to stop awaiting it.
    var awaitedState: TakenState? {
        guard case let .awaited(edition) = self else { return nil }
        return .awaited(edition.format)
    }
}
