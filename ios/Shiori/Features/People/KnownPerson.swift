import Foundation

/// What a person did for a book. Each sheet that asks for a name asks for one of these.
enum PersonRole: Sendable {
    case recommender, giver
}

/// Someone the reader may name on a book, offered as a shortcut under the name's field:
/// whoever already recommended or gave them one, and their friends.
struct KnownPerson: Codable, Equatable, Identifiable, Sendable {
    let name: String
    var recommended = 0
    var gave = 0
    /// An account met on a social network, rather than somebody the reader knows.
    var isAccount = false
    /// The hero or colour of the friend who goes by this name, as the server names them.
    var avatarHero: String?
    var avatarColor: String?
    /// An account's picture.
    var pictureURL: URL?
    /// The portrait of the contact picked under this name. Never leaves this iPhone.
    var portrait: Data?
    /// When this iPhone last named them: the server only knows how many books do.
    var lastChosen: Date?

    /// Two spellings of a name are one person, as on the server.
    var id: String { Self.key(of: name) }

    /// Accents and case set aside, spaces single.
    static func key(of name: String) -> String {
        name.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
            .split(whereSeparator: \.isWhitespace)
            .joined(separator: " ")
    }

    /// What a friend wears first: it is theirs, where a contact of the same first name may
    /// be somebody else. Then the contact's portrait, the account's picture, the initials.
    var avatar: AccountAvatar {
        if let hero = avatarHero.flatMap(AvatarHero.init(graphQLName:)) { return .hero(hero) }
        if let color = avatarColor.flatMap({ AvatarColor(rawValue: $0.lowercased()) }) { return .tinted(color) }
        if let portrait { return .pickedPhoto(portrait) }
        return .initials
    }

    func books(as role: PersonRole) -> Int {
        switch role {
        case .recommender: recommended
        case .giver: gave
        }
    }

    mutating func markChosen(as role: PersonRole, at date: Date) {
        lastChosen = date
        switch role {
        case .recommender: recommended = max(recommended, 1)
        case .giver: gave = max(gave, 1)
        }
    }

    /// Whoever already played this part, then the other, then the friends no book names.
    /// Within each, the last chosen first, then the most named.
    static func precedes(_ lhs: Self, _ rhs: Self, as role: PersonRole) -> Bool {
        let (left, right) = (lhs.books(as: role), rhs.books(as: role))
        if (left > 0) != (right > 0) { return left > 0 }
        let (leftTotal, rightTotal) = (lhs.recommended + lhs.gave, rhs.recommended + rhs.gave)
        if (leftTotal > 0) != (rightTotal > 0) { return leftTotal > 0 }
        let (leftDate, rightDate) = (lhs.lastChosen ?? .distantPast, rhs.lastChosen ?? .distantPast)
        if leftDate != rightDate { return leftDate > rightDate }
        if left != right { return left > right }
        if leftTotal != rightTotal { return leftTotal > rightTotal }
        return lhs.name.localizedStandardCompare(rhs.name) == .orderedAscending
    }

    /// Every word typed starts a word of the name, whatever the accents and the case:
    /// "cle" finds "Jean-Clément Roy".
    func matches(_ typed: String) -> Bool {
        let words = Self.words(of: name)
        return Self.words(of: typed).allSatisfy { start in words.contains { $0.hasPrefix(start) } }
    }

    private static func words(of text: String) -> [Substring] {
        key(of: text).split { !$0.isLetter && !$0.isNumber }
    }
}

extension [KnownPerson] {
    /// The order a sheet opens on: whoever it already names, then the likeliest. An account
    /// gives no book: it is offered as a giver only once it was one.
    func suggested(as role: PersonRole, naming name: String) -> [KnownPerson] {
        let named = KnownPerson.key(of: name)
        let sorted = filter { role != .giver || !$0.isAccount || $0.gave > 0 || $0.id == named }
            .sorted { KnownPerson.precedes($0, $1, as: role) }
        return sorted.filter { $0.id == named } + sorted.filter { $0.id != named }
    }

    /// Those a text looks for: everybody for nothing, or for one of them in full.
    func narrowed(by typed: String) -> [KnownPerson] {
        let key = KnownPerson.key(of: typed)
        return key.isEmpty || contains { $0.id == key } ? self : filter { $0.matches(typed) }
    }
}
