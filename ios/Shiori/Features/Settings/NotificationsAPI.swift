import Foundation
import UserNotifications

/// The alerts a reader can switch off; every one starts on. Each says something
/// new: a book coming out, the month's discoveries made, a book a friend
/// recommends, or a friend of a friend inviting the reader.
enum AlertKind: CaseIterable, Identifiable, Sendable {
    /// Stored as `translation` for what it first announced: a new volume of a
    /// saga the reader follows, the day it comes out.
    case translation
    /// The Sunday digest of the volumes newly announced.
    case digest
    /// The month's discoveries, made on the first.
    case discoveries
    /// A book a friend finished and recommended to the reader.
    case recommendation
    /// A friend of a friend sending their invitation to share libraries.
    case invitation
    var id: Self { self }

    var title: String {
        switch self {
        case .translation: String(localized: "Nouvelle sortie")
        case .digest: String(localized: "Nouveauté hebdomadaire")
        case .discoveries: String(localized: "Découvertes du mois")
        case .recommendation: String(localized: "Conseils d'amis")
        case .invitation: String(localized: "Invitations d'amis")
        }
    }

    var symbol: String {
        switch self {
        case .translation: "book.closed"
        case .digest: "calendar"
        case .discoveries: "sparkles"
        case .recommendation: "paperplane"
        case .invitation: "person.badge.plus"
        }
    }

    var graphQL: ShioriGraphQL.AlertKind {
        switch self {
        case .translation: .translation
        case .digest: .digest
        case .discoveries: .discoveries
        case .recommendation: .recommendation
        case .invitation: .invitation
        }
    }

    init?(graphQL kind: ShioriGraphQL.AlertKind) {
        switch kind {
        case .translation: self = .translation
        case .digest: self = .digest
        case .discoveries: self = .discoveries
        case .recommendation: self = .recommendation
        case .invitation: self = .invitation
        }
    }
}

/// What the reader switched on, and whether any device of theirs can hear it.
struct NotificationSettings: Sendable {
    var enabled: Set<AlertKind>
    var deviceCount: Int
}

/// What iOS lets through for the app: notifications allowed, never asked yet
/// (nothing can arrive, though every alert reads on), or refused once.
enum NotificationPermission: Sendable, Equatable {
    case allowed
    case notAsked
    case blocked

    init(_ status: UNAuthorizationStatus) {
        switch status {
        case .notDetermined: self = .notAsked
        case .denied: self = .blocked
        default: self = .allowed
        }
    }
}

enum NotificationsAPI {
    static func settings() async throws -> NotificationSettings {
        let data = try await GraphQLHelpers.fetch(
            GraphQLClient.shared.apollo,
            query: ShioriGraphQL.NotificationSettingsQuery()
        )
        return NotificationSettings(fields: data.notificationSettings.fragments.notificationSettingsFields)
    }

    static func setAlert(_ kind: AlertKind, enabled: Bool) async throws -> NotificationSettings {
        let data = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.SetAlertMutation(kind: .case(kind.graphQL), enabled: enabled),
            changesLibrary: false
        )
        return NotificationSettings(fields: data.setAlert.fragments.notificationSettingsFields)
    }

    static func registerDevice(token: String, sandbox: Bool) async throws {
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.RegisterDeviceMutation(
                token: token,
                environment: .case(sandbox ? .sandbox : .production)
            ),
            changesLibrary: false
        )
    }

    static func unregisterDevice(token: String) async throws {
        _ = try await GraphQLHelpers.perform(
            GraphQLClient.shared.apollo,
            mutation: ShioriGraphQL.UnregisterDeviceMutation(token: token),
            changesLibrary: false
        )
    }
}

private extension NotificationSettings {
    init(fields: ShioriGraphQL.NotificationSettingsFields) {
        self.init(
            enabled: Set(fields.alerts.compactMap { alert in
                guard alert.enabled, let kind = alert.kind.value else { return nil }
                return AlertKind(graphQL: kind)
            }),
            deviceCount: fields.deviceCount
        )
    }
}
