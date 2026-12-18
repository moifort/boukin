import SwiftUI

/// The same way to a friend's page beside a book and between readings.
struct FriendProfileButton: View {
    let friend: Friend
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                AccountAvatarView(avatar: friend.avatar, firstName: friend.displayName, size: 34)
                    .accessibilityHidden(true)
                Text(title)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Image(systemName: "chevron.right")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.heroSecondary)
            }
            .padding(.leading, 5)
            .padding(.trailing, 11)
            .frame(minHeight: 44)
            .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular, in: .capsule)
        .accessibilityLabel(Text(title))
        .accessibilityIdentifier("friend-page")
    }

    private var title: String {
        guard let name = friend.firstName, let first = name.lowercased().first else {
            return String(localized: "Voir la fiche")
        }
        return "aeiouyàâäéèêëîïôöùûüh".contains(first)
            ? String(localized: "Voir la fiche d’\(name)")
            : String(localized: "Voir la fiche de \(name)")
    }
}

#Preview {
    FriendProfileButton(friend: Friend.previews[0]) {}
}
