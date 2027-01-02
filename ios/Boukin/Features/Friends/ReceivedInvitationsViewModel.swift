import SwiftUI

/// The invitations waiting for the reader's answer. Owned by the app's root,
/// not by the Amis tab: its badge counts them before the tab is ever opened.
@MainActor
@Observable
final class ReceivedInvitationsViewModel {
    private(set) var waiting: [ReceivedInvitation] = []
    /// Counts, per card, the answers the server turned down: each shakes it.
    private(set) var refusals: [ReceivedInvitation.ID: Int] = [:]
    var errorMessage: String?

    private let client: FriendsClient
    /// Answered on this phone: a list asked for before the answer still holds
    /// them, and must not bring their card back.
    private var answered: Set<ReceivedInvitation.ID> = []
    /// Being accepted: a refusal tapped meanwhile would contradict it.
    private var accepting: Set<ReceivedInvitation.ID> = []
    /// A reply overtaken by a later one is dropped.
    private var generation = 0

    init(client: FriendsClient) {
        self.client = client
    }

    /// A failure says nothing: the cards on screen stay, and the tab itself
    /// says when the server cannot be reached.
    func load() async {
        generation += 1
        let current = generation
        do {
            let received = try await client.receivedInvitations()
            guard current == generation else { return }
            withAnimation(.smooth) { waiting = received.filter { !answered.contains($0.id) } }
        } catch {
            if !isCancellation(error) { _ = reportError(error) }
        }
    }

    /// Takes an invitation up. Answers the friend it joined, nil once refused
    /// by the server: it lapsed or was taken back, so the list is asked again.
    func accept(_ invitation: ReceivedInvitation) async -> Friend? {
        guard !answered.contains(invitation.id), accepting.insert(invitation.id).inserted else { return nil }
        defer { accepting.remove(invitation.id) }
        do {
            let friend = try await client.accept(invitation.code)
            answered.insert(invitation.id)
            withAnimation(.smooth) { waiting.removeAll { $0.id == invitation.id } }
            return friend
        } catch {
            guard !isCancellation(error) else { return nil }
            errorMessage = reportError(error)
            await load()
            return nil
        }
    }

    func refuse(_ invitation: ReceivedInvitation) async {
        await answer(invitation) { try await client.refuseInvitation(invitation.userId) }
    }

    func block(_ invitation: ReceivedInvitation) async {
        await answer(invitation) { try await client.block(invitation.userId) }
    }

    /// The card leaves on the tap, and comes back to its place with a shake if
    /// the server did not take the answer.
    private func answer(_ invitation: ReceivedInvitation, _ send: () async throws -> Void) async {
        guard !accepting.contains(invitation.id),
              let place = waiting.firstIndex(where: { $0.id == invitation.id })
        else { return }
        answered.insert(invitation.id)
        withAnimation(.smooth) { _ = waiting.remove(at: place) }
        do {
            try await send()
        } catch {
            answered.remove(invitation.id)
            if !waiting.contains(where: { $0.id == invitation.id }) {
                withAnimation(.smooth) { waiting.insert(invitation, at: min(place, waiting.count)) }
            }
            guard !isCancellation(error) else { return }
            errorMessage = reportError(error)
            // Once the card is back: one that appears already counted does not shake.
            try? await Task.sleep(for: .milliseconds(350))
            refusals[invitation.id, default: 0] += 1
        }
    }
}
