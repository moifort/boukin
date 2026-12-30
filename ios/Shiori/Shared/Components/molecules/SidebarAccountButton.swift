import SwiftUI

/// The reader at the foot of the sidebar, as Music draws its own: the avatar
/// and the first name, opening the settings.
struct SidebarAccountButton: View {
    let avatar: AccountAvatar
    let firstName: String?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                AccountAvatarView(avatar: avatar, firstName: firstName, size: 32)
                Group {
                    if let firstName { Text(verbatim: firstName) } else { Text("Réglages") }
                }
                .font(.body.weight(.medium))
                .lineLimit(1)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 8)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Réglages")
    }
}

/// The same, opening the settings itself, as `AccountSettingsButton` does in a bar.
struct SidebarSettingsButton: View {
    @Environment(\.accountAvatar) private var avatar
    @Environment(\.accountFirstName) private var firstName
    @State private var showsSettings = false

    var body: some View {
        SidebarAccountButton(avatar: avatar, firstName: firstName) { showsSettings = true }
            .sheet(isPresented: $showsSettings) { SettingsHomeScreen() }
    }
}

#Preview {
    VStack {
        SidebarAccountButton(avatar: .hero(.carl), firstName: "Thibaut") {}
        SidebarAccountButton(avatar: .hero(.carl), firstName: nil) {}
    }
    .padding()
    .frame(width: 280)
}
