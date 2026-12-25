import Foundation

/// A network a recommender was met on, as the scan of a screenshot read it.
enum SocialPlatform: String, Codable, Sendable, CaseIterable {
    case tiktok, instagram, youtube, x, threads, bluesky, facebook, other

    /// The network's own name, never translated: "TikTok", "Instagram".
    /// Nil for one the scan could not name.
    var name: String? {
        switch self {
        case .tiktok: "TikTok"
        case .instagram: "Instagram"
        case .youtube: "YouTube"
        case .x: "X"
        case .threads: "Threads"
        case .bluesky: "Bluesky"
        case .facebook: "Facebook"
        case .other: nil
        }
    }

    /// The network's own mark in the asset catalogue, drawn as a template.
    /// Nil for one the scan could not name.
    var logo: String? {
        self == .other ? nil : "\(rawValue)-logo"
    }
}

/// The account's address on one network.
struct InfluencerLink: Codable, Sendable, Hashable {
    let platform: SocialPlatform
    let url: URL
}

/// The account's handle on one network, what its link is built from:
/// `@lecturesdelea` on TikTok, `@lea.lit` on Instagram.
struct InfluencerAccount: Codable, Sendable, Hashable {
    let platform: SocialPlatform
    let handle: String
}

/// A reader's correction of an account, for every reader: a field nil is left
/// alone. `accounts` replaces the whole list; the picture is one the portrait
/// picker offered or an address pasted.
struct InfluencerCorrection: Equatable, Sendable {
    var biography: BookCorrection.Change<String>?
    var accounts: [InfluencerAccount]?
    var avatarURL: URL?

    var isEmpty: Bool { self == InfluencerCorrection() }
}

/// Everything an influencer's page draws: who they are on which networks, and
/// the reader's books they recommended.
struct InfluencerPage: Codable, Sendable {
    /// As last shown on a screenshot: "@lecturesdelea".
    let handle: String
    /// First met first. Empty for someone typed by hand on a book.
    let platforms: [SocialPlatform]
    let links: [InfluencerLink]
    /// The handle on each network its links are built from: what the edit
    /// form opens on.
    var accounts: [InfluencerAccount] = []
    /// The reader hearted them: the heart in the bar.
    var favorite = false
    /// The reader scanned one of their posts, so the "…" menu corrects them.
    /// Someone typed by hand on a book is corrected there.
    var isCorrectable = false
    /// Two sentences on who they are and what they read, once the web was
    /// asked. Nil until then, or when it said nothing reliable.
    var biography: String?
    /// Their profile picture, copied by the server. Nil when none was found.
    var avatarURL: URL?
    /// Nobody looked them up yet: the page asks again, waiting, while the
    /// pill says the AI is at work.
    var isAwaitingCatalogue = false
    let recommendedCount: Int
    let readCount: Int
    let toReadCount: Int
    /// The mean of the reader's stars on what they recommended. Nil until one
    /// is rated.
    let averageRating: Double?
    /// On the pile or open, the latest added first.
    let toRead: [Book]
    /// Finished, the latest finished first.
    let read: [Book]
    /// Given up on, the latest dropped first.
    var dropped: [Book] = []
    /// Those the reader does not hold yet: wished for or awaited, from a
    /// screenshot the account posted.
    var wishlist = Wishlist()

    /// The letter on the disc: the handle's first, past its "@".
    var initial: String {
        let bare = handle.drop { $0 == "@" }
        return bare.first.map { String($0).uppercased() } ?? "?"
    }

    /// "TikTok · Instagram": where they were met.
    var networks: String? {
        let names = platforms.compactMap(\.name)
        return names.isEmpty ? nil : names.joined(separator: " · ")
    }

    /// The cover the hero's ground is blurred from: the first the page draws.
    var backdropURL: URL? {
        (toRead + wishlist.entries.map(\.cover) + read + dropped).compactMap(\.coverURL).first
    }
}

/// An account in the Library's list: its picture, and the reader's books it
/// recommended, still to read first.
struct FollowedInfluencer: Codable, Sendable, Identifiable, Hashable {
    let handle: String
    let platforms: [SocialPlatform]
    let avatarURL: URL?
    let recommendedCount: Int
    let books: [Book]
    /// Those of the wishlist it recommended.
    var wishlist = Wishlist()
    /// The reader hearted the account: a heart follows its name.
    var favorite = false

    var id: String { handle }

    /// The books still to read, drawn before the wishlist's.
    var ahead: [Book] { books.filter { $0.status == .toRead || $0.status == .reading } }
    /// The books read or dropped, drawn after them.
    var behind: [Book] { books.filter { $0.status != .toRead && $0.status != .reading } }
}

/// An account is listed as an author or a narrator is.
extension FollowedInfluencer: ShelvedPerson {
    var name: String { handle }
    var portraitURL: URL? { avatarURL }

    /// The letter on the disc when there is no picture: the handle's first,
    /// past its "@".
    var initials: String {
        bareHandle.first.map { String($0).uppercased() } ?? "?"
    }

    /// The letter the A to Z list files the account under: its handle's first,
    /// past the "@" and without its accent or any other mark set on it, or "#"
    /// when it is no Latin letter. The server orders the accounts on the same
    /// handle.
    var indexLetter: String {
        let folded = bareHandle.prefix(1).folding(options: .diacriticInsensitive, locale: nil).uppercased()
        guard let letter = folded.unicodeScalars.first, ("A"..."Z").contains(letter) else { return "#" }
        return String(letter)
    }

    /// A handle has no surname to set in bold.
    var surname: String? { nil }

    /// The handle past its "@", and past a space a screenshot was read with.
    private var bareHandle: Substring { handle.drop { $0 == "@" || $0.isWhitespace } }
}
