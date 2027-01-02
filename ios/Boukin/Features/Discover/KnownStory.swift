import Foundation

/// How the reader knows a story they keep no book of.
enum WayKnown: Equatable, Sendable {
    case read, listened
    /// As a film or a series.
    case watched
}

/// What the reader said of a story they know: how, and whether they liked it
/// where the "+ Ajouter" asked.
struct KnownAs: Equatable, Sendable {
    let how: WayKnown
    var liked: Bool? = nil
}

/// A story told known, as the page or the card offering its book names it:
/// no list offers it any more, and nothing enters the library.
struct KnownStory: Equatable, Sendable {
    let title: String
    /// The title it was first published under, when it is offered in
    /// translation.
    var originalTitle: String? = nil
    let authors: [String]
    var seriesName: String? = nil
    var volume: Int? = nil
}

extension KnownStory {
    init(_ book: Book, originalTitle: String? = nil) {
        self.init(
            title: book.title, originalTitle: originalTitle, authors: book.authors,
            seriesName: book.series?.name, volume: book.series?.volume
        )
    }

    init(_ draft: BookDraft, originalTitle: String? = nil) {
        self.init(
            title: draft.title, originalTitle: originalTitle, authors: draft.authors,
            seriesName: draft.series?.name, volume: draft.series?.volume
        )
    }

    init(_ release: UpcomingRelease) {
        self.init(
            title: ReleasedItem.release(release, day: .now).title, authors: release.authors,
            seriesName: release.seriesName, volume: release.volume
        )
    }

    init(_ recommendation: ReceivedRecommendation) {
        self.init(
            title: recommendation.title, authors: recommendation.authors,
            seriesName: recommendation.seriesName, volume: recommendation.volume
        )
    }
}
