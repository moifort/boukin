import SwiftUI

/// The people a friend shares with, under the rows of their page, titled
/// « Amis »: an avatar and a first name each, the reader's own friends first.
/// One of the reader's friends opens their page; anybody else is offered the
/// reader's invitation, sent once confirmed and said under their name, and
/// offered again, to send it anew, once it went.
struct FriendsOfFriendRail: View {
    /// The friend whose page this is, for VoiceOver.
    let name: String
    let people: [FriendOfFriend]
    let onOpen: (FriendOfFriend) -> Void
    var onInvite: (FriendOfFriend) -> Void = { _ in }
    /// The showcase's: the person whose invitation is being confirmed, the
    /// dialog open on the first frame.
    var shownInviting: FriendOfFriend?

    @State private var inviting: FriendOfFriend?

    private static let size: CGFloat = 64

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            RowHeader(title: "Amis", style: .inline)
                .padding(.horizontal, 20)
                .accessibilityLabel(Text("Les amis de \(name)"))
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 16) {
                    ForEach(people) { person in
                        if person.mutual {
                            Button { onOpen(person) } label: { cell(person) }
                                .buttonStyle(.plain)
                        } else if person.invited {
                            Button { inviting = person } label: { cell(person) }
                                .buttonStyle(.plain)
                                .accessibilityHint(Text("Renvoie l’invitation à partager vos bibliothèques"))
                        } else {
                            Button { inviting = person } label: { cell(person) }
                                .buttonStyle(.plain)
                                .accessibilityHint(Text("Envoie une invitation à partager vos bibliothèques"))
                        }
                    }
                }
                .padding(.horizontal, 20)
            }
            .scrollIndicators(.hidden)
        }
        .onAppear { if let shownInviting { inviting = shownInviting } }
    }

    private func cell(_ person: FriendOfFriend) -> some View {
        VStack(spacing: 6) {
            AccountAvatarView(avatar: person.avatar, firstName: person.firstName, size: Self.size)
                .overlay(alignment: .bottomTrailing) { badge(person) }
                // Asked over the avatar touched, its popover pointing at it.
                .confirmationDialog(
                    person.invited
                        ? Text("Renvoyer l’invitation à \(person.displayName) ?")
                        : Text("Inviter \(person.displayName) ?"),
                    isPresented: Binding(
                        get: { inviting?.id == person.id },
                        set: { if !$0, inviting?.id == person.id { inviting = nil } }
                    ),
                    titleVisibility: .visible
                ) {
                    if person.invited {
                        Button("Renvoyer") { onInvite(person) }
                            .accessibilityIdentifier("friend-of-friend-resend")
                    } else {
                        Button("Envoyer l’invitation") { onInvite(person) }
                            .accessibilityIdentifier("friend-of-friend-invite")
                    }
                }
            Text(person.displayName)
                .font(.caption.weight(.medium))
                .foregroundStyle(.white)
                .lineLimit(1)
            // The reader's friend too, or invited already: said under the name.
            if person.mutual {
                Text("En commun")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            } else if person.invited {
                Text("Invitation envoyée")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(width: Self.size + 12)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    /// Who is not the reader's friend yet wears a mark: a « + » to invite, a
    /// tick once invited.
    @ViewBuilder private func badge(_ person: FriendOfFriend) -> some View {
        if !person.mutual {
            Image(systemName: person.invited ? "checkmark" : "plus")
                .font(.caption2.weight(.bold))
                .foregroundStyle(person.invited ? Color.secondary : Color.black)
                .frame(width: 22, height: 22)
                .background(person.invited ? Color(white: 0.25) : Color.white, in: .circle)
                .overlay(Circle().stroke(.black, lineWidth: 2))
                .accessibilityHidden(true)
        }
    }
}

#Preview("Renvoyer") {
    FriendsOfFriendRail(
        name: "Camille",
        people: FriendOfFriend.previews,
        onOpen: { _ in },
        shownInviting: FriendOfFriend.previews.first(where: \.invited)
    )
    .padding(.vertical, 160)
    .background(.black)
    .environment(\.colorScheme, .dark)
}

#Preview {
    FriendsOfFriendRail(name: "Camille", people: FriendOfFriend.previews) { _ in }
        .padding(.vertical)
        .background(.black)
        .environment(\.colorScheme, .dark)
}
