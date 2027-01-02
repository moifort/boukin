import SwiftUI

/// Somebody invites the reader: who, the friend in common, and the answer.
/// Accepting waits for the server, the friend joining the page with what comes
/// back; refusing and blocking act at once. Blocking sits behind the three
/// dots and asks first, in a dialog hung on them.
struct ReceivedInvitationCard: View {
    enum Answer {
        case refuse
        case block
    }

    let invitation: ReceivedInvitation
    /// Shakes the card each time the server turned its answer down.
    var refusals = 0
    let onAccept: () async -> Void
    let onAnswer: (Answer) -> Void

    @State private var isBlocking = false
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                AccountAvatarView(avatar: invitation.avatar, firstName: invitation.firstName, size: 49)
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(invitation.displayName) vous invite")
                        .font(.headline)
                    if let friend = invitation.sharedFriendName {
                        Text("\(friend) en commun")
                            .font(.subheadline)
                            .foregroundStyle(.heroSecondary)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, minHeight: 49, alignment: .leading)
                .accessibilityElement(children: .combine)
                more
            }
            // Beside a taller card, the buttons stay at the foot.
            .frame(maxHeight: .infinity, alignment: .top)
            // Side by side, one above the other once the text is very large.
            let layout = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
            layout {
                AsyncButton(action: onAccept) {
                    Text("Accepter").font(.headline).frame(maxWidth: .infinity)
                }
                .buttonStyle(.action(.white, height: 44))
                .frame(maxWidth: .infinity)
                .accessibilityIdentifier("invitation-accept")
                Button { onAnswer(.refuse) } label: {
                    Text("Refuser").font(.headline).frame(maxWidth: .infinity)
                }
                .buttonStyle(.action(.glass, height: 44))
                .frame(maxWidth: .infinity)
                .accessibilityIdentifier("invitation-refuse")
            }
        }
        .padding(15)
        .background(Color.primary.opacity(0.09), in: shape)
        .overlay { shape.strokeBorder(Color.primary.opacity(0.14), lineWidth: 1) }
        .refusalShake(trigger: refusals)
    }

    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 26, style: .continuous) }

    private var more: some View {
        Menu {
            Button(role: .destructive) { isBlocking = true } label: {
                Label("Bloquer", systemImage: "nosign")
            }
            .tint(.red)
        } label: {
            Image(systemName: "ellipsis")
                .font(.body.weight(.semibold))
                .foregroundStyle(Color.primary)
                .frame(width: 44, height: 44)
                .contentShape(.rect)
                // Past this, the dots would outgrow their target and leave the card.
                .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        }
        // The symbol lines up with the card's own margin, its target past it.
        .padding(.top, -8)
        .padding(.trailing, -10)
        .accessibilityLabel(Text("Plus d'actions"))
        .accessibilityIdentifier("invitation-more")
        .confirmationDialog(
            "Bloquer \(invitation.displayName) ?",
            isPresented: $isBlocking,
            titleVisibility: .visible
        ) {
            Button("Bloquer", role: .destructive) {
                Task {
                    // The card leaves once the dialog hung on it has folded.
                    try? await Task.sleep(for: .milliseconds(450))
                    onAnswer(.block)
                }
            }
            Button("Annuler", role: .cancel) {}
        } message: {
            Text("Vous ne recevrez plus ses invitations. \(invitation.displayName) n’en saura rien.")
        }
    }
}

#Preview("With a friend in common") {
    ReceivedInvitationCard(invitation: ReceivedInvitation.previews[0]) {
        try? await Task.sleep(for: .seconds(2))
    } onAnswer: { _ in }
        .padding(20)
        .preferredColorScheme(.dark)
}

#Preview("Nameless, no friend in common") {
    ReceivedInvitationCard(invitation: ReceivedInvitation.previews[2]) {} onAnswer: { _ in }
        .padding(20)
}

#Preview("Largest text") {
    ScrollView {
        ReceivedInvitationCard(invitation: ReceivedInvitation.previews[0]) {} onAnswer: { _ in }
            .padding(20)
    }
    .dynamicTypeSize(.accessibility5)
}
