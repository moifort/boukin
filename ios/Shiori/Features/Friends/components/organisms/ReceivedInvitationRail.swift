import SwiftUI

/// The invitations waiting, at the top of the Amis tab: one card as wide as
/// the page, or several side by side, the next one showing at the edge.
struct ReceivedInvitationRail: View {
    let invitations: [ReceivedInvitation]
    let refusals: [ReceivedInvitation.ID: Int]
    let onAction: (FriendsAction) async -> Void

    /// Past this, on an iPad, a card stops growing with the page.
    private static let widest: CGFloat = 420

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 12) {
                ForEach(invitations) { invitation in
                    ReceivedInvitationCard(
                        invitation: invitation,
                        refusals: refusals[invitation.id] ?? 0,
                        onAccept: { await onAction(.accept(invitation)) },
                        onAnswer: { answer in
                            Task {
                                switch answer {
                                case .refuse: await onAction(.refuse(invitation))
                                case .block: await onAction(.block(invitation))
                                }
                            }
                        }
                    )
                    .frame(maxHeight: .infinity)
                    .containerRelativeFrame(.horizontal) { width, _ in
                        min(invitations.count > 1 ? width - 28 : width, Self.widest)
                    }
                    .transition(.scale(scale: 0.94).combined(with: .opacity))
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.viewAligned)
        .scrollIndicators(.hidden)
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .scrollClipDisabled()
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .accessibilityIdentifier("friends-invitations")
    }
}

#Preview("One") {
    ReceivedInvitationRail(invitations: [ReceivedInvitation.previews[0]], refusals: [:]) { _ in }
        .preferredColorScheme(.dark)
}

#Preview("Several") {
    ReceivedInvitationRail(invitations: ReceivedInvitation.previews, refusals: [:]) { _ in }
        .preferredColorScheme(.dark)
}
