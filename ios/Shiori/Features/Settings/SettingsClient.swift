import UserNotifications

/// Everything the settings screens ask of the server and of the system, as
/// closures: `.live` goes through the APIs and `PushRegistrar`, `.preview`
/// answers at once, and a test builds the one it needs inline.
struct SettingsClient: Sendable {
    var changelog: @Sendable () async throws -> [ChangelogEntry]
    var deleteAccount: @Sendable () async throws -> Void
    /// After a deletion that seemed to fail: true when the account is gone
    /// all the same, and the session has been dropped.
    var accountIsGone: @Sendable () async -> Bool
    var notificationSettings: @Sendable () async throws -> NotificationSettings
    var setAlert: @Sendable (AlertKind, _ enabled: Bool) async throws -> NotificationSettings
    /// Whether a recording is said out only once Audible sells it.
    var audibleOnly: @Sendable () async throws -> Bool
    var setAudibleOnly: @Sendable (_ enabled: Bool) async throws -> Void
    var notificationAuthorization: @Sendable () async -> UNAuthorizationStatus
    var requestNotificationPermission: @Sendable () async -> Void
    /// Stops the server pushing to this phone, before the session ends.
    var forgetDevice: @Sendable () async -> Void
    /// Keeps the avatar the reader chose, and answers what the server keeps.
    var changeAvatar: @Sendable (AccountAvatar) async throws -> AccountAvatar
    /// Whether there is neither book nor wish to export.
    var libraryIsEmpty: @Sendable () async throws -> Bool
    /// The whole library and the wish list, as CSV.
    var libraryCsv: @Sendable () async throws -> String
    /// Whom the reader blocked, the latest first.
    var blockedReaders: @Sendable () async throws -> [BlockedReader]
    /// Lets one of them invite the reader again.
    var unblock: @Sendable (_ userId: String) async throws -> Void
}

extension SettingsClient {
    static let live = SettingsClient(
        changelog: { try await SettingsAPI.changelog() },
        deleteAccount: { try await SettingsAPI.deleteAccount() },
        accountIsGone: { await AuthSession.dropSessionIfAccountIsGone() },
        notificationSettings: { try await NotificationsAPI.settings() },
        setAlert: { try await NotificationsAPI.setAlert($0, enabled: $1) },
        audibleOnly: { try await SettingsAPI.audibleOnly() },
        setAudibleOnly: { try await SettingsAPI.setAudibleOnly($0) },
        notificationAuthorization: { await PushRegistrar.shared.authorizationStatus() },
        requestNotificationPermission: { _ = await PushRegistrar.shared.requestPermission() },
        forgetDevice: { await PushRegistrar.shared.forgetDevice() },
        changeAvatar: { try await OnboardingAPI.changeAvatar($0) },
        libraryIsEmpty: { try await SettingsAPI.libraryIsEmpty() },
        libraryCsv: { try await SettingsAPI.libraryCsv() },
        blockedReaders: { try await SettingsAPI.blockedReaders() },
        unblock: { try await SettingsAPI.unblock(userId: $0) }
    )

    static let preview = SettingsClient(
        changelog: { ChangelogEntry.previews },
        deleteAccount: {},
        accountIsGone: { false },
        notificationSettings: { .preview },
        setAlert: { kind, enabled in
            var settings = NotificationSettings.preview
            if enabled { settings.enabled.insert(kind) } else { settings.enabled.remove(kind) }
            return settings
        },
        audibleOnly: { false },
        setAudibleOnly: { _ in },
        notificationAuthorization: { .authorized },
        requestNotificationPermission: {},
        forgetDevice: {},
        changeAvatar: { $0 },
        libraryIsEmpty: { false },
        libraryCsv: { "title,authors\r\nDune,Frank Herbert\r\n" },
        blockedReaders: { BlockedReader.previews },
        unblock: { _ in }
    )
}

extension ChangelogEntry {
    static let previews = [
        ChangelogEntry(version: "1.4", date: nil, notes: [
            "Les découvertes du mois arrivent sur l’accueil.",
            "Des notes de version plus **compactes**.",
        ]),
        ChangelogEntry(
            version: "1.3",
            date: .now.addingTimeInterval(-86400 * 2),
            notes: [
                "Un mode clair entièrement redessiné.",
                "Vos livres dans toutes les langues : chaque édition garde la langue et le titre imprimés sur sa couverture.",
                "Photographiez une étagère : chaque livre arrive avec sa couverture, sans entamer votre quota de scans.",
                "La pile à lire a sa propre page, avec ses livres et ses séries.",
                "Les statistiques de lecture de vos amis.",
                "Un livre audio téléchargé se lance immédiatement.",
            ]
        ),
        ChangelogEntry(
            version: "1.2",
            date: .now.addingTimeInterval(-86400 * 13),
            notes: [
                "Une alerte à chaque nouveau tome de vos séries : à l’annonce, puis le jour de la sortie.",
                "Importez votre bibliothèque Goodreads. Kindle suit aussi votre progression, chaque nuit.",
                "Conseillez un livre à un ami, avec un petit mot.",
                "Écoutez vos livres Audible directement depuis l’app, avec une minuterie pour vous endormir.",
                "Une nouvelle icône.",
            ]
        ),
    ]
}

extension BlockedReader {
    static let previews = [
        BlockedReader(userId: "alix", firstName: "Alix", avatarHero: "HERMIONE"),
        BlockedReader(userId: "paul", firstName: "Paul", avatarColor: "ORANGE"),
    ]
}

extension NotificationSettings {
    static let preview = NotificationSettings(enabled: [.translation], deviceCount: 1)
}
