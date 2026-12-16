import Foundation

/// How the app names itself to the server. A reader's build keeps URLSession's own user agent,
/// `Shiori/<build> CFNetwork/… Darwin/…`, whose first token the server's operation lines read.
/// A test run names itself `Shiori-E2E/<build>` instead, as the Android end-to-end build does,
/// so the server flags it `e2eBuild` from the header alone.
enum ClientIdentity {
    /// A run under test: the end-to-end build (`ios/e2e/run.sh`, compiled with the `E2E`
    /// condition) or a UI test signed in on the Auth emulator (`-uiTestAccount`).
    static let isTestRun: Bool = {
        #if E2E
        return true
        #else
        return ProcessInfo.processInfo.arguments.contains("-uiTestAccount")
        #endif
    }()

    /// The user agent a test run sends, nil for a reader's build.
    static var testUserAgent: String? {
        guard isTestRun else { return nil }
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "?"
        let bundleID = Bundle.main.bundleIdentifier ?? "?"
        let os = ProcessInfo.processInfo.operatingSystemVersion
        return "Shiori-E2E/\(build) (iOS \(os.majorVersion).\(os.minorVersion); \(bundleID))"
    }
}
