import SwiftUI

/// Where a row of the settings leads, pushed by the screen.
enum SettingsDestination: Hashable {
    case profile
    case notifications
    case gridSize
    case blockedReaders
    case changelog
}

/// Everything the settings page can ask for, besides the rows it pushes.
enum SettingsHomeAction {
    case setAudibleOnly(Bool)
    case setAppearance(AppAppearance)
    case showFeedback
    case openSource(ImportSource)
    case openGoodreads
    case exportLibrary
}

/// The settings, reached from the dashboard: the account (the subscription
/// lives on its page), the app itself, and the connected sources. The Audible connection lives
/// here rather than in an imports menu of its own — managing a linked account
/// is a setting, and the next source will sit beside it.
struct SettingsHomePage: View {
    /// The reader's first name, the profile row's title; "Profil" without one.
    let firstName: String?
    let avatar: AccountAvatar
    /// Who the account is, under the name.
    let profileSubtitle: String?
    /// Nil until the store answered.
    let isPremium: Bool?
    /// Whether iOS lets notifications through: refused, or never asked.
    let notifications: NotificationPermission
    /// Whether a recording is said out only once Audible sells it.
    let audibleOnly: Bool
    /// Shakes the Audible row each time the server turned its choice down.
    var audibleOnlyRefusals = 0
    /// The phone's own appearance, or the one the reader gave the app.
    var appearance = AppAppearance.system
    /// How many readers are blocked: nobody, and the row is left out.
    var blockedReaderCount = 0
    let export: LibraryExportState
    let appVersion: String
    let buildNumber: String
    let onAction: (SettingsHomeAction) -> Void

    @Environment(\.coverGridSize) private var gridSize

    private var notificationsSubtitle: String {
        switch notifications {
        case .blocked: String(localized: "Désactivées dans les réglages de l'appareil")
        case .notAsked: String(localized: "Pas encore activées sur cet appareil")
        case .allowed: String(localized: "Prochaine sortie et nouvelle disponibilité")
        }
    }

    var body: some View {
        List {
            Section {
                NavigationLink(value: SettingsDestination.profile) {
                    profileRow
                }
                .accessibilityIdentifier("settings-profile")

                NavigationLink(value: SettingsDestination.notifications) {
                    SettingsRow(
                        icon: notifications == .allowed ? "bell.badge.fill" : "bell.slash.fill",
                        title: "Notifications",
                        subtitle: notificationsSubtitle
                    )
                }
                .accessibilityIdentifier("settings-notifications")

                Toggle(isOn: Binding { audibleOnly } set: { onAction(.setAudibleOnly($0)) }) {
                    SettingsRow(
                        icon: "headphones",
                        title: "Audible uniquement",
                        subtitle: String(localized: "Pour les livres audio disponibles")
                    )
                }
                .refusalShake(trigger: audibleOnlyRefusals)
                .accessibilityIdentifier("settings-audible-only")

                AppearanceRow(appearance: appearance) { onAction(.setAppearance($0)) }

                NavigationLink(value: SettingsDestination.gridSize) {
                    SettingsRow(icon: "square.grid.2x2.fill", title: "Taille des grilles", subtitle: gridSize.label)
                }
                .accessibilityIdentifier("settings-grid-size")

                if blockedReaderCount > 0 {
                    NavigationLink(value: SettingsDestination.blockedReaders) {
                        SettingsRow(
                            icon: "nosign", title: "Lecteurs bloqués",
                            subtitle: blockedReaderCount.formatted()
                        )
                    }
                    .accessibilityIdentifier("settings-blocked-readers")
                }
            }

            Section("Sources") {
                ForEach(ImportSource.allCases) { source in
                    Button {
                        onAction(.openSource(source))
                    } label: {
                        SettingsRow(
                            logo: source.logo,
                            title: LocalizedStringKey(source.label),
                            subtitle: source.subtitle
                        )
                    }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("settings-source-\(source.rawValue)")
                }
                // A file, not a connection: its own row after the two Amazon ones.
                Button {
                    onAction(.openGoodreads)
                } label: {
                    SettingsRow(
                        logo: "goodreads-logo",
                        title: "Goodreads",
                        subtitle: String(localized: "Import d'un fichier d'export")
                    )
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("settings-source-goodreads")
            }

            Section {
                exportRow
            } header: {
                Text("Vos données")
            } footer: {
                if export == .failed {
                    Text("Le fichier n'a pas pu être préparé. Réessayez.").foregroundStyle(.red)
                }
            }

            Section("Application") {
                NavigationLink(value: SettingsDestination.changelog) {
                    SettingsRow(
                        icon: "doc.text.fill",
                        title: "Version et nouveautés",
                        subtitle: "v\(appVersion) (\(buildNumber))"
                    )
                }
                .accessibilityIdentifier("settings-changelog")
                Button {
                    onAction(.showFeedback)
                } label: {
                    SettingsRow(
                        icon: "envelope.fill",
                        title: "Nous écrire",
                        subtitle: String(localized: "Signaler un problème ou proposer une idée")
                    )
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("settings-feedback")
                // Amazon's own wording, which its Associates programme requires
                // wherever tagged links are shown: never reworded.
                SettingsRow(
                    icon: "cart.fill",
                    title: "Partenaire Amazon",
                    subtitle: String(
                        localized: "En tant que Partenaire Amazon, je réalise un bénéfice sur les achats remplissant les conditions requises."
                    )
                )
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("settings-amazon-associate")
            }
        }
        .navigationTitle("Réglages")
        .navigationBarTitleDisplayMode(.inline)
    }

    /// One tap, no option: the file is prepared, then the share sheet opens.
    /// With nothing to export, the row only says what to do first.
    @ViewBuilder private var exportRow: some View {
        if export == .empty {
            exportLabel.unavailable()
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("settings-export")
        } else {
            Button {
                onAction(.exportLibrary)
            } label: {
                HStack {
                    exportLabel
                    if export == .preparing { WorkingRing() }
                }
            }
            .buttonStyle(.plain)
            // At work, not unavailable: the row keeps its colours and ignores taps.
            .allowsHitTesting(export != .preparing)
            .accessibilityIdentifier("settings-export")
        }
    }

    private var exportLabel: SettingsRow {
        SettingsRow(
            icon: "square.and.arrow.up",
            title: "Exporter ma bibliothèque",
            subtitle: exportSubtitle
        )
    }

    private var exportSubtitle: String {
        switch export {
        case .ready, .failed: String(localized: "Fichier CSV, pour tableur ou autre app")
        case .empty: String(localized: "Ajoutez un premier livre pour l'exporter")
        case .preparing: String(localized: "Préparation du fichier…")
        }
    }

    /// The reader's face and name, and, once the store says so, that they are
    /// Premium: a gold ring and a gold badge, the one coloured mark of the app,
    /// so a subscriber never has to guess (a comped reader could not tell).
    private var profileRow: some View {
        Label {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 7) {
                    if let firstName, !firstName.isEmpty {
                        Text(verbatim: firstName)
                    } else {
                        Text("Profil")
                    }
                    if isPremium == true {
                        PremiumBadge()
                            .transition(.scale(scale: 0.6).combined(with: .opacity))
                    }
                }
                if let profileSubtitle {
                    Text(verbatim: profileSubtitle)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        } icon: {
            PremiumAvatar(avatar: avatar, firstName: firstName, isPremium: isPremium == true, size: 40)
        }
        .animation(.smooth, value: isPremium)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
    }
}

#Preview {
    NavigationStack {
        SettingsHomePage(
            firstName: "Thibaut", avatar: .hero(.carl),
            profileSubtitle: "lecteur@example.com", isPremium: false, notifications: .allowed, audibleOnly: false, export: .ready,
            appVersion: "1.4", buildNumber: "212"
        ) { _ in }
    }
}

#Preview("Premium, notifications blocked, Audible alone") {
    NavigationStack {
        SettingsHomePage(
            firstName: "Thibaut", avatar: .hero(.carl),
            profileSubtitle: nil, isPremium: true, notifications: .blocked, audibleOnly: true, export: .ready,
            appVersion: "1.4", buildNumber: "212"
        ) { _ in }
    }
}

#Preview("Two readers blocked") {
    NavigationStack {
        SettingsHomePage(
            firstName: "Thibaut", avatar: .hero(.carl),
            profileSubtitle: nil, isPremium: false, notifications: .allowed, audibleOnly: false,
            blockedReaderCount: 2, export: .ready, appVersion: "1.4", buildNumber: "212"
        ) { _ in }
    }
}

#Preview("Export under way") {
    NavigationStack {
        SettingsHomePage(
            firstName: "Thibaut", avatar: .hero(.carl),
            profileSubtitle: nil, isPremium: false, notifications: .allowed, audibleOnly: false, export: .preparing,
            appVersion: "1.4", buildNumber: "212"
        ) { _ in }
    }
}

#Preview("Export failed") {
    NavigationStack {
        SettingsHomePage(
            firstName: "Thibaut", avatar: .hero(.carl),
            profileSubtitle: nil, isPremium: false, notifications: .allowed, audibleOnly: false, export: .failed,
            appVersion: "1.4", buildNumber: "212"
        ) { _ in }
    }
}

#Preview("Nothing to export") {
    NavigationStack {
        SettingsHomePage(
            firstName: "Thibaut", avatar: .hero(.carl),
            profileSubtitle: nil, isPremium: false, notifications: .allowed, audibleOnly: false, export: .empty,
            appVersion: "1.4", buildNumber: "212"
        ) { _ in }
    }
}
