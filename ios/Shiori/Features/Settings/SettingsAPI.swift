import Foundation

/// One released version and what it changed, as the app shows it.
struct ChangelogEntry: Identifiable, Codable, Sendable {
    var id: String { version }
    let version: String
    let date: Date?
    let notes: [String]
}

/// Somebody whose invitations the reader no longer takes.
struct BlockedReader: Identifiable, Equatable, Sendable {
    var id: String { userId }
    let userId: String
    /// Nil for an account that never finished its onboarding.
    var firstName: String?
    var avatarHero: String?
    var avatarColor: String?

    var avatar: AccountAvatar { AccountAvatar(heroName: avatarHero, colorName: avatarColor) }

    var displayName: String {
        firstName ?? String(localized: "Un lecteur")
    }
}

enum SettingsAPI {
    /// The release notes, served in the caller's language by the backend.
    static func changelog() async throws -> [ChangelogEntry] {
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.ChangelogQuery()
        )
        return data.changelog.map { entry in
            ChangelogEntry(
                version: entry.version,
                date: entry.date.flatMap(GraphQLHelpers.parseISO8601),
                notes: entry.notes
            )
        }
    }

    /// Whether a recording is said out only once Audible sells it.
    static func audibleOnly() async throws -> Bool {
        try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.AudibleOnlyQuery()
        ).me.audibleOnly
    }

    /// Every list that says a recording is out is told to load again: the ones
    /// drawing the editions awaited listen to a notice of their own.
    static func setAudibleOnly(_ enabled: Bool) async throws {
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.SetAudibleOnlyMutation(enabled: enabled)
        )
        await MainActor.run {
            NotificationCenter.default.post(name: .shioriAwaitedEditionsDidChange, object: nil)
        }
    }

    /// Whom the reader blocked, the latest first.
    static func blockedReaders() async throws -> [BlockedReader] {
        try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.BlockedReadersQuery()
        ).blockedReaders.map { row in
            BlockedReader(
                userId: row.userId,
                firstName: row.firstName,
                avatarHero: row.avatarHero?.rawValue,
                avatarColor: row.avatarColor?.rawValue
            )
        }
    }

    static func unblock(userId: String) async throws {
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.UnblockReaderMutation(userId: userId),
            changesLibrary: false
        )
    }

    /// Whether the reader has neither book nor wish to export.
    static func libraryIsEmpty() async throws -> Bool {
        try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.LibraryExportIsEmptyQuery()
        ).libraryExport.isEmpty
    }

    /// The whole library and the wish list as CSV, dated by the phone's days.
    static func libraryCsv() async throws -> String {
        try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.LibraryExportCsvQuery(timeZone: TimeZone.current.identifier)
        ).libraryExport.csv
    }

    /// Erases the account and everything it owns, then the Firebase identity.
    /// Irreversible, and required by App Review for any app that creates an
    /// account. Does NOT cancel an App Store subscription — Apple owns that
    /// lifecycle, which is why the screen says so before asking.
    static func deleteAccount() async throws {
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.DeleteAccountMutation(),
            changesLibrary: false
        )
    }
}
