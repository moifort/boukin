import Foundation
import Observation

/// The people the reader may name on a book, one tap away under the name's field.
///
/// The list opens on what the iPhone kept, and the server is asked behind it each time a
/// sheet shows it: nothing is requested at launch. A portrait picked once with a contact
/// follows that name to the next book, on this iPhone only.
@MainActor
@Observable
final class KnownPeople {
    private(set) var people: [KnownPerson] = []

    @ObservationIgnored private let client: KnownPeopleClient
    @ObservationIgnored private var accountID: String?
    /// The portraits of contacts named on a book not saved yet, until the server names them.
    @ObservationIgnored private var heldPortraits: [String: Data] = [:]
    @ObservationIgnored private var refreshing: Task<Void, Never>?
    @ObservationIgnored private var writing: Task<Void, Never>?
    /// When the server last answered since the account opened.
    @ObservationIgnored private var answeredAt: Date?
    /// The pictures the accounts' pages showed, and when.
    @ObservationIgnored private var shownPictures: [String: (url: URL?, at: Date)] = [:]
    /// The names a page looks for, and those among them the server answered without: a
    /// former friend's on a wish. They are not asked for again this session.
    @ObservationIgnored private var sought: Set<String> = []
    @ObservationIgnored private var strangers: Set<String> = []

    init(client: KnownPeopleClient = .live) {
        self.client = client
    }

    /// Follows the session: an account opens on what this iPhone kept for it, and the end
    /// of one leaves nobody behind.
    func open(for accountID: String?) {
        guard self.accountID != accountID else { return }
        refreshing?.cancel()
        refreshing = nil
        self.accountID = accountID
        heldPortraits = [:]
        answeredAt = nil
        shownPictures = [:]
        sought = []
        strangers = []
        people = accountID.flatMap(client.read) ?? []
    }

    /// Asks the server, once at a time. The request outlives the sheet that wanted it, and
    /// a failure keeps the people already there.
    @discardableResult
    func refresh() -> Task<Void, Never>? {
        guard let accountID, refreshing == nil else { return refreshing }
        let start = Date.now
        let task = Task {
            do {
                let fetched = try await client.fetch()
                guard self.accountID == accountID, !Task.isCancelled else { return }
                adopt(fetched, since: start)
            } catch {
                guard self.accountID == accountID, !Task.isCancelled else { return }
                _ = reportError(error)
            }
            refreshing = nil
        }
        refreshing = task
        return task
    }

    /// The face a name wears beside its words, the one its shortcut draws: a friend's avatar,
    /// a contact's portrait, else their initials. Nil for an account, whose picture is its
    /// page's, and for somebody not known here.
    func avatar(of name: String?) -> AccountAvatar? {
        guard let key = name.map(KnownPerson.key), !key.isEmpty else { return nil }
        return people.first { $0.id == key && !$0.isAccount }?.avatar
    }

    /// The face on a cover's pill, which has only this list to draw it from: an account wears
    /// its picture there, where a book's « Commentaires » reads the one its page last found.
    func pillFace(of name: String?) -> AccountAvatar? {
        guard let key = name.map(KnownPerson.key), let account = people.first(where: { $0.id == key && $0.isAccount })
        else { return avatar(of: name) }
        return account.pictureURL.map(AccountAvatar.photo)
    }

    /// The picture an account's page just showed, found by its first lookup or picked by the
    /// reader: its pills wear it at once, without asking the server again.
    func keepPicture(_ url: URL?, of name: String) {
        let key = KnownPerson.key(of: name)
        shownPictures[key] = (url, .now)
        guard let index = people.firstIndex(where: { $0.id == key && $0.isAccount }) else { return }
        let before = people[index].pictureURL
        guard before != url else { return }
        people[index].pictureURL = url
        // The same picture under a new signature is not worth a write.
        if before.map(CoverImages.key(for:)) != url.map(CoverImages.key(for:)) { keep() }
    }

    /// How long a picture's link is sure to open it: the server never hands out one with less left.
    private static let linkLifetime: TimeInterval = 15 * 60

    /// Whether one of these names wears a picture whose link may have expired.
    private func holdsOldLink(among keys: Set<String>, now: Date) -> Bool {
        guard let answeredAt, now.timeIntervalSince(answeredAt) > Self.linkLifetime else { return false }
        return people.contains { $0.pictureURL != nil && keys.contains($0.id) }
    }

    /// For a page that draws the faces of these names: asks the server once a session, again
    /// for somebody it was not asked about yet, and for an account's picture once its link is old.
    @discardableResult
    func recognize(_ names: [String?], now: Date = .now) -> Task<Void, Never>? {
        let keys = Set(names.compactMap { $0.map(KnownPerson.key) }.filter { !$0.isEmpty })
        let unknown = keys.subtracting(people.map(\.id))
        guard !keys.isEmpty,
              answeredAt == nil || !unknown.isSubset(of: strangers) || holdsOldLink(among: keys, now: now)
        else { return nil }
        sought.formUnion(unknown)
        return refresh()
    }

    /// Puts the person just named first, without waiting for the server.
    func remember(_ name: String, portrait: Data?, as role: PersonRole) {
        let key = KnownPerson.key(of: name)
        guard !key.isEmpty else { return }
        let index = people.firstIndex { $0.id == key } ?? people.endIndex
        if index == people.endIndex { people.append(KnownPerson(name: name, isAccount: name.hasPrefix("@"))) }
        people[index].markChosen(as: role, at: .now)
        if let portrait { people[index].portrait = portrait }
        keep()
    }

    /// Keeps the portrait of a contact named on a book still to be saved. The name itself
    /// is offered only once the book is there.
    func hold(_ portrait: Data, for name: String) {
        heldPortraits[KnownPerson.key(of: name)] = portrait
    }

    /// The server's people, with what only this iPhone knows of them. What was named since
    /// the request left is not in its answer yet, and stays.
    private func adopt(_ fetched: [KnownPerson], since start: Date) {
        answeredAt = .now
        let known = Dictionary(people.map { ($0.id, $0) }) { first, _ in first }
        let answered = Set(fetched.map(\.id))
        strangers.formUnion(sought.subtracting(answered))
        sought = []
        people = fetched.map { person in
            var person = person
            let kept = known[person.id]
            person.lastChosen = kept?.lastChosen
            if person.isAccount, let shown = shownPictures[person.id], shown.at >= start { person.pictureURL = shown.url }
            person.portrait = heldPortraits.removeValue(forKey: person.id) ?? kept?.portrait
            if let kept, (kept.lastChosen ?? .distantPast) >= start {
                person.recommended = max(person.recommended, kept.recommended)
                person.gave = max(person.gave, kept.gave)
            }
            return person
        } + people.filter { !answered.contains($0.id) && ($0.lastChosen ?? .distantPast) >= start }
        keep()
    }

    /// One write at a time, so the last list kept is the last one shown.
    private func keep() {
        guard let accountID else { return }
        let (people, previous) = (people, writing)
        writing = Task {
            await previous?.value
            await client.write(people, accountID)
        }
    }
}
