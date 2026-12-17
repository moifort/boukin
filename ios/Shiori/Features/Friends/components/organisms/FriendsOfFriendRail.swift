import SwiftUI

/// The people a friend shares with, under the rows of their page, untitled:
/// an avatar and a first name each, the reader's own friends first. One of the reader's
/// friends opens their page; the others are only shown.
struct FriendsOfFriendRail: View {
    /// The friend whose page this is, for VoiceOver.
    let name: String
    let people: [FriendOfFriend]
    let onOpen: (FriendOfFriend) -> Void

    private static let size: CGFloat = 64

    var body: some View {
        ScrollView(.horizontal) {
            LazyHStack(alignment: .top, spacing: 16) {
                ForEach(people) { person in
                    if person.mutual {
                        Button { onOpen(person) } label: { cell(person) }
                            .buttonStyle(.plain)
                    } else {
                        cell(person)
                    }
                }
            }
            .padding(.horizontal, 20)
        }
        .scrollIndicators(.hidden)
        // Untitled: the page around it names whose friends they are.
        .accessibilityLabel(Text("Les amis de \(name)"))
    }

    private func cell(_ person: FriendOfFriend) -> some View {
        VStack(spacing: 6) {
            AccountAvatarView(avatar: person.avatar, firstName: person.firstName, size: Self.size)
            Text(person.displayName)
                .font(.caption.weight(.medium))
                .foregroundStyle(.white)
                .lineLimit(1)
            // The reader's friend too: said under the name.
            if person.mutual {
                Text("En commun")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .frame(width: Self.size + 12)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

#Preview {
    FriendsOfFriendRail(name: "Camille", people: FriendOfFriend.previews) { _ in }
        .padding(.vertical)
        .background(.black)
        .environment(\.colorScheme, .dark)
}
