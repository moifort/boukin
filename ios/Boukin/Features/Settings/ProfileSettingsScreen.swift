import SwiftUI

/// The account behind the library, connected: who it is from the auth
/// session, the subscription from the store and its sheet, and the two ways out through `ProfileSettingsViewModel`.
struct ProfileSettingsScreen: View {
    @Environment(AuthSession.self) private var authSession
    @Environment(SubscriptionStore.self) private var subscriptions
    /// Read at launch with the routing flags: this screen asks the server nothing.
    @Environment(\.accountFirstName) private var firstName
    @Environment(\.accountAvatar) private var avatar
    @Environment(\.showAccountAvatar) private var showAvatar
    @State private var viewModel: ProfileSettingsViewModel
    @State private var premiumShown = false

    init(client: SettingsClient = .live) {
        _viewModel = State(initialValue: ProfileSettingsViewModel(client: client))
    }

    var body: some View {
        ProfileSettingsPage(
            firstName: firstName,
            avatar: viewModel.savingAvatar ?? avatar,
            isSavingAvatar: viewModel.savingAvatar != nil,
            isPremium: subscriptions.isPremium,
            displayName: authSession.user?.displayName,
            shortUid: String((authSession.user?.uid ?? "").prefix(8)),
            isDeletingAccount: viewModel.isDeletingAccount,
            errorMessage: viewModel.errorMessage
        ) { action in
            switch action {
            case let .changeAvatar(newAvatar): await viewModel.changeAvatar(newAvatar, show: showAvatar.callAsFunction)
            case .showPremium: premiumShown = true
            case .signOut: await viewModel.signOut(endSession: authSession.signOut)
            case .deleteAccount: await viewModel.deleteAccount(endSession: authSession.signOut)
            }
        }
        .sheet(isPresented: $premiumShown) {
            PremiumSheet(trigger: .discover)
        }
    }
}
