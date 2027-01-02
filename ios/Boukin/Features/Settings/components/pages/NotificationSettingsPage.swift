import SwiftUI

/// Everything the notification settings can ask for.
enum NotificationSettingsAction {
    /// One alert switched on or off.
    case set(AlertKind, enabled: Bool)
    /// "Tout désactiver": on silences every alert, off turns them all back on.
    case silenceAll(Bool)
    /// iOS never asked: the system alert, from the page's own button.
    case allow
    case openSystemSettings
}

/// One switch per alert, every one of them about a book coming out and on by
/// default, and one that silences them all. When iOS lets nothing through, the
/// page says so first: never asked, its button brings up the system alert;
/// refused once, it leads to the iPhone's settings, the only place it can be
/// given back. Either way the switches stay in sight, greyed, so the reader
/// still sees what they would get.
struct NotificationSettingsPage: View {
    /// Nil until the server answered.
    let settings: NotificationSettings?
    /// Whether iOS lets the alerts through.
    let permission: NotificationPermission
    let errorMessage: String?
    let saving: Bool
    let onAction: (NotificationSettingsAction) async -> Void

    var body: some View {
        List {
            switch permission {
            case .allowed:
                EmptyView()
            case .notAsked:
                permissionSection(
                    title: "Notifications pas encore activées",
                    message: "Cet appareil n'autorise pas encore les notifications : aucune de ces alertes ne peut arriver.",
                    button: "Activer les notifications",
                    action: .allow,
                    identifier: "notification-allow"
                )
            case .blocked:
                permissionSection(
                    title: "Notifications désactivées",
                    message: "Boukin n'est pas autorisé à vous prévenir. Activez ses notifications dans les réglages de l'appareil pour recevoir ces alertes.",
                    button: "Ouvrir les réglages de l'appareil",
                    action: .openSystemSettings,
                    identifier: "notification-open-system-settings"
                )
            }

            if let settings {
                Section("Me prévenir") {
                    ForEach([AlertKind.digest, .translation, .discoveries, .recommendation, .invitation]) { kind in
                        Toggle(isOn: binding(settings.enabled.contains(kind)) { .set(kind, enabled: $0) }) {
                            Label(kind.title, systemImage: kind.symbol)
                        }
                        .accessibilityIdentifier("notification-toggle-\(kind)")
                    }
                }
                .disabled(permission != .allowed)
                .opacity(permission == .allowed ? 1 : 0.5)

                Section {
                    Toggle(isOn: binding(settings.enabled.isEmpty) { .silenceAll($0) }) {
                        Label("Tout désactiver", systemImage: "bell.slash")
                    }
                    .accessibilityIdentifier("notification-toggle-all-off")
                }
                .disabled(permission != .allowed)
                .opacity(permission == .allowed ? 1 : 0.5)
            }
        }
        // An empty list draws no grouped background: kept here so the page
        // does not flash white while it loads.
        .scrollContentBackground(.hidden)
        .background(Color(.systemGroupedBackground))
        .overlay {
            if settings == nil {
                if let errorMessage {
                    Text(errorMessage)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 40)
                } else {
                    ProgressView()
                }
            }
        }
        .disabled(saving)
        .navigationTitle("Notifications")
        .navigationBarTitleDisplayMode(.inline)
    }

    /// What iOS withholds, said first, with the one way to change it.
    private func permissionSection(
        title: LocalizedStringKey,
        message: LocalizedStringKey,
        button: LocalizedStringKey,
        action: NotificationSettingsAction,
        identifier: String
    ) -> some View {
        Section {
            Label {
                VStack(alignment: .leading, spacing: 4) {
                    Text(title)
                        .font(.headline)
                    Text(message)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            } icon: {
                Image(systemName: "bell.slash.fill")
                    .foregroundStyle(.red)
            }
            .labelStyle(.row)
            // No ring: what follows is the system's alert or its settings, not a server.
            Button(button) { Task { await onAction(action) } }
                .accessibilityIdentifier(identifier)
        }
    }

    /// A switch showing `isOn` that turns each flip into an action.
    private func binding(
        _ isOn: Bool,
        _ action: @escaping (Bool) -> NotificationSettingsAction
    ) -> Binding<Bool> {
        Binding(get: { isOn }, set: { value in Task { await onAction(action(value)) } })
    }
}

#Preview("Allowed") {
    NavigationStack {
        NotificationSettingsPage(settings: .preview, permission: .allowed, errorMessage: nil, saving: false) { _ in }
    }
}

#Preview("Blocked by the system") {
    NavigationStack {
        NotificationSettingsPage(settings: .preview, permission: .blocked, errorMessage: nil, saving: false) { _ in }
    }
}

#Preview("Never asked by the system") {
    NavigationStack {
        NotificationSettingsPage(settings: .preview, permission: .notAsked, errorMessage: nil, saving: false) { _ in }
    }
}
