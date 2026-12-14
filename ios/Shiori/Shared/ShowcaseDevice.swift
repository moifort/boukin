#if DEBUG
import Apollo
import Foundation
import os
import SwiftUI

/// The showcase on the reader's own iPhone, where `scripts/device-capture.sh`
/// takes the captures the simulator used to.
///
/// That iPhone is signed in to a real account, so a showcase run there must
/// leave it exactly as it found it: no request reaches the server with the
/// reader's token, the share extension's waiting item is left for the real
/// app, and every default a showcase screen writes is put back on the next
/// ordinary launch.
enum ShowcaseDevice {
    // MARK: - Launch arguments

    /// The tab the showcase opens on, named after `-showcase-tab`
    /// (`home`, `library`, `news`, `friends`): a capture without a tap.
    static var tab: TabSelection? {
        guard let name = value(after: "-showcase-tab") else { return nil }
        return switch name {
        case "home": .home
        case "library": .library
        case "news": .news
        case "friends": .friends
        default: nil
        }
    }

    /// A page deeper than a tab, named after `-showcase-screen` (see
    /// `ShowcaseScreen.names`), drawn alone from its fixtures.
    static var screen: String? {
        guard let name = value(after: "-showcase-screen") else { return nil }
        return ShowcaseScreen.names.contains(name) ? name : nil
    }

    /// The appearance the showcase draws in, named after
    /// `-showcase-appearance` (`light` or `dark`), whatever the phone is set to.
    static var colorScheme: ColorScheme? {
        switch value(after: "-showcase-appearance") {
        case "light": .light
        case "dark": .dark
        default: nil
        }
    }

    /// Where a long page opens, after `-showcase-anchor top|center|bottom` or a
    /// number between 0 and 1.
    static var anchor: String? { value(after: "-showcase-anchor") }

    /// The value after a launch argument, or what the last showcase link put in
    /// its place (`ShowcaseSwitch`): an empty value reads as absent.
    static func value(after flag: String) -> String? {
        if let replaced = ShowcaseSwitch.replaced(flag) {
            return replaced.isEmpty ? nil : replaced
        }
        let arguments = ProcessInfo.processInfo.arguments
        guard let index = arguments.firstIndex(of: flag), index + 1 < arguments.count else {
            return nil
        }
        return arguments[index + 1]
    }

    // MARK: - Covers

    /// Where `device-capture.sh` copies `docs/screenshots/covers/` on the iPhone,
    /// which cannot read the Mac's disk as a simulator does.
    static let covers = URL.cachesDirectory.appending(path: "showcase-covers", directoryHint: .isDirectory)

    // MARK: - The reader's defaults

    /// The reader's own defaults, kept while a showcase run writes over them.
    private static var backup: URL {
        URL.applicationSupportDirectory.appending(path: "showcase-defaults-backup.plist")
    }

    /// Called first thing at launch. A showcase run saves the reader's defaults
    /// once, before any screen writes; the next ordinary launch puts them back
    /// as they were, and forgets the copy.
    static func preserveReaderDefaults() {
        guard let domain = Bundle.main.bundleIdentifier else { return }
        let defaults = UserDefaults.standard
        if Showcase.isOn {
            guard !FileManager.default.fileExists(atPath: backup.path) else { return }
            let saved = defaults.persistentDomain(forName: domain) ?? [:]
            guard let data = try? PropertyListSerialization.data(
                fromPropertyList: saved, format: .binary, options: 0
            ) else { return }
            try? FileManager.default.createDirectory(
                at: backup.deletingLastPathComponent(), withIntermediateDirectories: true
            )
            try? data.write(to: backup, options: .atomic)
        } else if let data = try? Data(contentsOf: backup),
            let saved = try? PropertyListSerialization.propertyList(from: data, format: nil)
                as? [String: Any]
        {
            defaults.setPersistentDomain(saved, forName: domain)
            try? FileManager.default.removeItem(at: backup)
        }
    }
}

/// Another screen without another launch, for `device-capture.sh --batch`: the
/// script launches the showcase once, then opens
/// `shiori://showcase?screen=<name>&appearance=light|dark&anchor=top|center|bottom`
/// for each capture. The link stands in for the per-screen launch arguments
/// (`-showcase-tab` or `-showcase-screen`, `-showcase-appearance`,
/// `-showcase-anchor`), and the signed-in root is drawn afresh on it, so the
/// page opens exactly as a launch with those arguments would. What a launch
/// reads once and keeps (the Premium state of `premium-member`, the other
/// `-showcase-*` switches) stays a launch argument.
@MainActor @Observable
final class ShowcaseSwitch {
    static let shared = ShowcaseSwitch()

    /// Bumped by every link: the root takes it as its identity, so it starts over.
    private(set) var generation = 0

    /// The launch arguments the last link replaced, flag → value; read from any
    /// thread, as the arguments themselves are.
    private nonisolated static let overrides = OSAllocatedUnfairLock(initialState: [String: String]())

    nonisolated static func replaced(_ flag: String) -> String? {
        overrides.withLock { $0[flag] }
    }

    /// Takes a showcase link, or leaves the URL to the app if it is not one.
    func open(_ url: URL) -> Bool {
        guard Showcase.isOn, url.scheme == "shiori", url.host == "showcase",
            let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
            let screen = items.first(where: { $0.name == "screen" })?.value
        else { return false }
        let query = { (name: String) in items.first { $0.name == name }?.value ?? "" }
        let isTab = ["home", "library", "news", "friends"].contains(screen)
        let replaced = [
            "-showcase-tab": isTab ? screen : "",
            "-showcase-screen": isTab ? "" : screen,
            "-showcase-appearance": query("appearance"),
            "-showcase-anchor": query("anchor"),
        ]
        Self.overrides.withLock { $0 = replaced }
        generation += 1
        return true
    }
}

/// Refuses every request while the showcase runs: its screens answer from
/// fixtures, and on a signed-in iPhone a stray request would carry the
/// reader's token to the production server, or sign them out on a 401. First
/// in the chain, before the token is ever read.
struct ShowcaseNetworkGuard: HTTPInterceptor {
    struct Refused: Error {}

    func intercept(
        request: URLRequest,
        next: NextHTTPInterceptorFunction
    ) async throws -> HTTPResponse {
        if Showcase.isOn { throw Refused() }
        // `-offline`: every request fails as it does on a phone with no network, which the
        // simulator has no switch for.
        if ProcessInfo.processInfo.arguments.contains("-offline") {
            throw URLError(.notConnectedToInternet)
        }
        return try await next(request)
    }
}

/// The launch a showcase run with `-offline` remembers: the showcase reader, as if
/// the phone had opened the app online the day before.
@MainActor
final class ShowcaseOfflineMemory: LaunchMemoryStore {
    func read() -> LaunchMemory? {
        LaunchMemory(
            uid: Showcase.accountID, firstName: Showcase.firstName, avatar: .initials,
            onboardingCompleted: true, isAdmin: false, isPremium: true
        )
    }

    func write(_ memory: LaunchMemory) {}
    func forget() {}
}
#endif
