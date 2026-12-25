#if DEBUG
import Foundation

extension KnownPerson {
    /// A reader who named a few people and an account, and has two friends they never did.
    static let previews: [KnownPerson] = [
        KnownPerson(
            name: "@lecturesdelea", recommended: 4, isAccount: true,
            pictureURL: InfluencerPage.preview.avatarURL
        ),
        KnownPerson(name: "Camille", recommended: 3, gave: 1, avatarHero: "ALICE"),
        KnownPerson(name: "Marc Dubois", recommended: 2, gave: 1),
        KnownPerson(name: "Maman", gave: 3),
        KnownPerson(name: "Hugo", recommended: 1, avatarHero: "KVOTHE"),
        KnownPerson(name: "Sophie Laurent", gave: 1),
        KnownPerson(name: "Léa", avatarHero: "KATNISS"),
        KnownPerson(name: "Thomas", avatarHero: "HOLMES"),
    ]
}

extension KnownPeople {
    /// The fixtures, without an account nor a server.
    static func preview(_ people: [KnownPerson] = KnownPerson.previews) -> KnownPeople {
        let known = KnownPeople(client: KnownPeopleClient(
            fetch: { people }, read: { _ in people }, write: { _, _ in }
        ))
        known.open(for: "preview")
        return known
    }
}
#endif
