import Foundation

/// Where the hero shows what a shared capture brings: ahead of every page while
/// it is new to the reader, then among the last ones.
enum CaptureInvitePlace: Sendable {
    case first
    case last
}

/// What the device remembers of the hero's page on shared captures: how many
/// openings of the home it led, and whether the server last asked for it, so the
/// page stands there from the first frame rather than sliding in a second later.
struct CaptureInvite: Sendable {
    /// Past these, the month's pages lead again.
    static let leadingOpenings = 3

    private static let openingsKey = "home-capture-openings"
    private static let askedKey = "home-capture-asked"

    private let defaults: @Sendable () -> UserDefaults

    init(defaults: @escaping @Sendable () -> UserDefaults = { .standard }) {
        self.defaults = defaults
    }

    var place: CaptureInvitePlace {
        defaults().integer(forKey: Self.openingsKey) < Self.leadingOpenings ? .first : .last
    }

    var isAsked: Bool { defaults().bool(forKey: Self.askedKey) }

    func ask(_ isAsked: Bool) { defaults().set(isAsked, forKey: Self.askedKey) }

    func countOpening() {
        defaults().set(defaults().integer(forKey: Self.openingsKey) + 1, forKey: Self.openingsKey)
    }

    func clear() {
        defaults().removeObject(forKey: Self.openingsKey)
        defaults().removeObject(forKey: Self.askedKey)
    }
}
