import Foundation

/// What a release of "À venir" opens, as the home page, the saga screen and the
/// wishlist open their own: a saga's next volume on its announced page, an
/// edition awaited on its page, an author's work on its own page (the author
/// when the work has no title yet), a narrator's recording on its own page too.
/// Never the full list, which only the section's title opens.
///
/// Never awaited before a push: a tap pushes `UpcomingReleaseScreen`, which
/// looks the release up behind its loader.
enum UpcomingReleaseDestination {
    case announced(DiscoveryVolume)
    case awaited(AwaitedEdition)
    case author(AuthorDestination)
    /// A work an author's watch announced, on the page any of the author's
    /// works opens on.
    case work(AuthorWork, authorKey: String, author: String)
    /// A recording a narrator's watch found, on the page any of the
    /// narrator's recordings opens on.
    case recording(AuthorWork, narratorKey: String, author: String)
    /// The narrator of a recording announced without its title.
    case narrator(NarratorDestination)

    /// The author a release names, as its author line opens them. Nil for a
    /// release that names no author's page.
    static func author(of release: UpcomingRelease) -> AuthorDestination? {
        release.author.map { AuthorDestination(key: $0.key, name: $0.name) }
    }

    /// The narrator a release was found for, as its pill opens them.
    static func narrator(of release: UpcomingRelease) -> NarratorDestination? {
        // "narrator~<narrator key>~<title>".
        let parts = release.id.split(separator: "~", omittingEmptySubsequences: false)
        guard release.source == .narrator, parts.count >= 2, let name = release.narrator else { return nil }
        return NarratorDestination(key: String(parts[1]), name: name)
    }

    /// Who wrote it and who reads it, as the list it was tapped in draws them.
    private static func people(of release: UpcomingRelease) -> WorkPeople {
        let cover = release.cover
        return WorkPeople(
            authors: cover.authors, authorKeys: cover.authorKeys,
            narrators: cover.narrators, narratorKeys: cover.narratorKeys
        )
    }

    /// What the release itself names, with nothing to fetch: an author's
    /// work, a narrator's recording. Nil for a volume or an edition, which the release
    /// watches hold.
    static func immediate(_ release: UpcomingRelease) -> Self? {
        switch release.source {
        case .saga, .awaited:
            return nil
        case .author:
            guard let author = release.author else { return nil }
            guard let title = release.title else {
                return .author(AuthorDestination(key: author.key, name: author.name))
            }
            let isHeard = release.format == .audiobook
            let work = AuthorWork(
                title: title,
                // A recording's year is not its book's, which its page brings.
                publishedIn: isHeard ? nil : release.date.flatMap { Int($0.prefix(4)) },
                coverURL: release.coverURL,
                language: release.language,
                format: isHeard ? .audiobook : nil,
                drawnFormat: release.format.isDrawn ? release.format : nil,
                date: release.date,
                people: people(of: release)
            )
            return .work(work, authorKey: author.key, author: author.name)
        case .narrator:
            guard let narrator = narrator(of: release) else { return nil }
            guard let title = release.title else { return .narrator(narrator) }
            let work = AuthorWork(
                title: title, publishedIn: nil, coverURL: release.coverURL, language: release.language,
                author: release.authors.first, narrator: narrator.name, format: .audiobook, date: release.date,
                people: people(of: release)
            )
            return .recording(work, narratorKey: narrator.key, author: release.authors.first ?? "")
        }
    }

    /// Looks the release up among what the release watches already hold — no
    /// web lookup. Nil when the watch no longer lists it; throws when the
    /// watch could not be read.
    static func of(_ release: UpcomingRelease, client: DiscoverClient = .live) async throws -> Self? {
        let format: ReleaseFormat = release.format == .audiobook ? .audiobook : .book
        switch release.source {
        case .saga:
            let page = try await client.discovery(format)
            let row = page.rows.first { row in
                row.series.name == release.seriesName
                    && row.releases.next?.number == release.volume
                    && (release.language == nil || row.series.language == release.language)
            }
            guard let row, let next = row.releases.next else { return nil }
            return .announced(DiscoveryVolume(saga: row, volume: next))
        case .awaited:
            // "awaited~<edition id>", the server's id for a wait.
            let editionId = String(release.id.dropFirst("awaited~".count))
            let editions = try await client.awaited(format)
            return editions.first { $0.id == editionId }.map { .awaited($0) }
        case .author, .narrator:
            return immediate(release)
        }
    }
}
