import FirebaseAuth
import Foundation

/// What the shortcuts read and write, as closures so a preview or a test brings its own.
struct KnownPeopleClient: Sendable {
    var fetch: @Sendable () async throws -> [KnownPerson]
    /// What this iPhone kept for an account, if anything.
    var read: @Sendable (_ accountID: String) -> [KnownPerson]?
    var write: @Sendable (_ people: [KnownPerson], _ accountID: String) async -> Void
}

extension KnownPeopleClient {
    static let live = KnownPeopleClient(
        fetch: { try await PeopleAPI.people() },
        read: { snapshot(of: $0).read() },
        write: { people, accountID in await keep(people, of: accountID) }
    )

    /// One file per account: the portraits in it are the reader's own contacts.
    private static func snapshot(of accountID: String) -> SnapshotCache<[KnownPerson]> {
        SnapshotCache("known-people-\(accountID)", version: 1)
    }

    /// The session's end empties the folder. A write it overtook takes itself back.
    @concurrent private static func keep(_ people: [KnownPerson], of accountID: String) async {
        let snapshot = snapshot(of: accountID)
        guard accountID == Auth.auth().currentUser?.uid else { return }
        snapshot.write(people)
        if accountID != Auth.auth().currentUser?.uid { snapshot.forget() }
    }
}
