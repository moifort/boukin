import SwiftUI

/// The settings, connected: the account from the auth session, the
/// Premium mark from the store, the notification permission read on opening
/// and each time the app comes back, the choice of Audible alone, the app's
/// appearance, the export of the library, and every sheet and push of
/// `SettingsHomePage`.
struct SettingsHomeScreen: View {
    private let client: SettingsClient

    @Environment(SubscriptionStore.self) private var subscriptions
    @Environment(AuthSession.self) private var authSession
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accountFirstName) private var firstName
    @Environment(\.accountAvatar) private var avatar
    /// Kept on the iPhone, drawn by the app's root.
    @AppStorage(AppAppearance.storageKey) private var appearance = AppAppearance.system
    @State private var feedbackShown = false
    @State private var openSource: ImportSource?
    @State private var goodreadsShown = false
    @State private var notifications: NotificationPermission = .allowed
    @State private var audibleOnly: AudibleOnlyViewModel
    @State private var libraryExport: LibraryExportViewModel
    @State private var blocked: BlockedReadersViewModel

    init(client: SettingsClient = .live) {
        self.client = client
        _audibleOnly = State(initialValue: AudibleOnlyViewModel(client: client))
        _libraryExport = State(initialValue: LibraryExportViewModel(client: client))
        _blocked = State(initialValue: BlockedReadersViewModel(client: client))
    }

    var body: some View {
        NavigationStack {
            SettingsHomePage(
                firstName: firstName,
                avatar: avatar,
                profileSubtitle: authSession.user?.displayName ?? authSession.user?.email,
                isPremium: subscriptions.isPremium,
                notifications: notifications,
                audibleOnly: audibleOnly.isOn,
                audibleOnlyRefusals: audibleOnly.refusals,
                appearance: appearance,
                blockedReaderCount: blocked.readers.count,
                export: libraryExport.state,
                appVersion: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "?",
                buildNumber: Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "?"
            ) { action in
                switch action {
                case let .setAudibleOnly(enabled): Task { await audibleOnly.set(enabled) }
                case let .setAppearance(choice): appearance = choice
                case .showFeedback: feedbackShown = true
                case let .openSource(source): openSource = source
                case .openGoodreads: goodreadsShown = true
                case .exportLibrary: Task { await libraryExport.export() }
                }
            }
            .navigationDestination(for: SettingsDestination.self) { destination in
                switch destination {
                case .profile: ProfileSettingsScreen(client: client)
                case .notifications: NotificationSettingsScreen(client: client)
                case .gridSize: CoverGridSizeScreen()
                case .blockedReaders:
                    BlockedReadersPage(readers: blocked.readers, refusals: blocked.refusals) { userId in
                        Task { await blocked.unblock(userId) }
                    }
                case .changelog: ChangelogScreen(client: client)
                }
            }
            .sheet(isPresented: $feedbackShown) {
                FeedbackSheet(onSend: sendFeedback)
            }
            .sheet(item: $openSource) { source in
                switch source {
                case .audible:
                    AudibleImportScreen(onImported: { _ in openSource = nil })
                case .kindle:
                    KindleImportScreen(onImported: { _ in openSource = nil })
                }
            }
            .sheet(isPresented: $goodreadsShown) {
                GoodreadsSourceScreen(onClose: { goodreadsShown = false })
            }
            .sheet(item: $libraryExport.file) { file in
                ActivityView(file: file.url)
                    .presentationDetents([.medium, .large])
                    .ignoresSafeArea()
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: "Fermer", systemImage: "xmark", role: .cancel) { dismiss() }
                }
            }
            // A page asked for elsewhere in the app opens under this sheet: « Voir ma
            // bibliothèque » at the end of an import, an alert tapped. It makes way.
            .onReceive(NotificationCenter.default.publisher(for: .shioriOpenLibrary)) { _ in dismiss() }
            .onReceive(NotificationCenter.default.publisher(for: .shioriOpenNews)) { _ in dismiss() }
            .onReceive(NotificationCenter.default.publisher(for: .shioriOpenHome)) { _ in dismiss() }
            .onReceive(NotificationCenter.default.publisher(for: .shioriOpenInvitations)) { _ in dismiss() }
            .task { await readNotificationPermission() }
            .task { await blocked.load() }
            .task { await audibleOnly.load() }
            // An import closes back onto the settings: the first book makes the
            // export possible.
            .task(id: importShown) { if !importShown { await libraryExport.load() } }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { Task { await readNotificationPermission() } }
            }
        }
    }

    private var importShown: Bool { openSource != nil || goodreadsShown }

    /// Read on opening and again when the app comes back, as it does from the
    /// iPhone's settings where the permission is given or taken away.
    private func readNotificationPermission() async {
        notifications = NotificationPermission(await client.notificationAuthorization())
    }
}
