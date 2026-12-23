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
}

/// The account's address on one network.
struct InfluencerLink: Codable, Sendable, Hashable {
    let platform: SocialPlatform
    let url: URL
}

/// Everything an influencer's page draws: who they are on which networks, and
/// the reader's books they recommended.
struct InfluencerPage: Codable, Sendable {
    /// As last shown on a screenshot: "@lecturesdelea".
    let handle: String
    /// First met first. Empty for someone typed by hand on a book.
    let platforms: [SocialPlatform]
    let links: [InfluencerLink]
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
        (toRead + read).compactMap(\.coverURL).first
    }
}
