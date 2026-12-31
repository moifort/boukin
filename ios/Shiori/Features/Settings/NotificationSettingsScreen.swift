import SwiftUI

/// The notification settings, connected. Pushed from the settings. Read
/// again each time the app comes back, as it does from the iPhone's settings.
struct NotificationSettingsScreen: View {
    @State private var viewModel: NotificationSettingsViewModel
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase

    init(client: SettingsClient = .live) {
        _viewModel = State(initialValue: NotificationSettingsViewModel(client: client))
    }

    var body: some View {
        NotificationSettingsPage(
            settings: viewModel.settings,
            permission: viewModel.permission,
            errorMessage: viewModel.errorMessage,
            saving: viewModel.saving
        ) { action in
            switch action {
            case let .set(kind, enabled): await viewModel.set([kind], enabled: enabled)
            case let .silenceAll(silenced): await viewModel.set(AlertKind.allCases, enabled: !silenced)
            case .allow: await viewModel.allow()
            case .openSystemSettings:
                if let url = URL(string: UIApplication.openNotificationSettingsURLString) { openURL(url) }
            }
        }
        .task { await viewModel.load() }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            Task { await viewModel.readAuthorization() }
        }
    }
}

#Preview {
    NavigationStack { NotificationSettingsScreen(client: .preview) }
}
