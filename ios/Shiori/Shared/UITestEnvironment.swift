#if DEBUG
import FirebaseAuth
import Foundation

/// Signs the app in without Sign in with Apple, so the UI tests can reach the
/// screens behind the login wall. Apple's sheet is a system process XCUITest
/// cannot drive, so an end-to-end run points Firebase Auth at the local
/// emulator instead and creates its own account there.
///
/// Debug-only by construction: the whole file is compiled out of the Release
/// configuration the App Store archive is built with.
///
/// Driven by two launch arguments, both required for anything to happen:
///   -uiTestAuthEmulator 127.0.0.1:9099
///   -uiTestAccount      e2e-<uuid>@shiori.test
///
/// The server URL rides the plain `-serverURL` argument, which `APIClient`
/// already reads through `UserDefaults`.
enum UITestEnvironment {
    /// Any password satisfies the emulator; it verifies nothing.
    private static let password = "e2e-password"
    private static let emulatorDefaultsKey = "uiTestAuthEmulator"

    /// The configured local Auth emulator (`host:port`), from `-uiTestAuthEmulator` launch
    /// argument or persisted `UserDefaults` during a local Maestro run.
    private static var configuredEmulator: (String, Int)? {
        let raw = value(for: "-uiTestAuthEmulator")
            ?? UserDefaults.standard.string(forKey: Self.emulatorDefaultsKey)
        return raw.flatMap(split)
    }

    /// True when this run targets the local Auth emulator.
    static var isUsingAuthEmulator: Bool { configuredEmulator != nil }

    /// Called from `ShioriApp.init()` right after `FirebaseApp.configure()`,
    /// before anything touches `Auth.auth()`.
    static func bootstrapIfNeeded() {
        if let (host, port) = configuredEmulator {
            Auth.auth().useEmulator(withHost: host, port: port)
        }

        #if E2E
        dropSessionOfAnotherBackend()
        if signInTestReaderIfAsked() { return }
        #endif

        guard isUsingAuthEmulator, let email = value(for: "-uiTestAccount") else { return }

        // A previous run leaves its session in the simulator's keychain. Signing
        // out first means the app never shows the old account's library while the
        // new sign-in is still in flight.
        try? Auth.auth().signOut()

        Task {
            await signInOrCreateOnEmulator(email)
        }
    }

    private static func signInOrCreateOnEmulator(_ account: String) async {
        let email = account.lowercased()
        if Auth.auth().currentUser?.email?.lowercased() == email { return }
        try? Auth.auth().signOut()
        do {
            // The emulator starts empty on every run, so the account is
            // created here. Falling back to a sign-in covers the app being
            // re-launched inside one test, where the account already exists.
            do {
                _ = try await Auth.auth().signIn(withEmail: email, password: password)
            } catch {
                _ = try await Auth.auth().createUser(withEmail: email, password: password)
            }
        } catch {
            // No XCTFail available here: the test fails on its own when the
            // login screen never goes away, and this line says why.
            print("[UITestEnvironment] sign-in failed for \(email): \(error)")
        }
    }

    #if E2E
    private static let sessionBackendDefaultsKey = "e2eSessionBackend"

    /// The keychain keeps a session whatever server it was opened on. The local journeys and the
    /// production smoke test share one email, so an emulator session left behind would pass for a
    /// production one: the sign-in would do nothing, and the server would refuse its token. A
    /// session is therefore dropped as soon as the app starts on another backend.
    private static func dropSessionOfAnotherBackend() {
        let backend = configuredEmulator.map { "\($0.0):\($0.1)" } ?? "production"
        let defaults = UserDefaults.standard
        guard defaults.string(forKey: sessionBackendDefaultsKey) != backend else { return }
        do {
            try Auth.auth().signOut()
            defaults.set(backend, forKey: sessionBackendDefaultsKey)
        } catch {
            print("[E2E] the session of another backend could not be dropped: \(error)")
        }
    }

    /// The iOS end-to-end run (`ios/e2e/run.sh`): signs a test reader in with
    /// Firebase email and password, Apple's sheet being out of a test's reach.
    /// In local mode (`isUsingAuthEmulator == true`), authenticates against the
    /// local Auth emulator with `password` (no production secrets needed). In the
    /// short production smoke run (`isUsingAuthEmulator == false`), reads the
    /// compiled password from `E2ESecrets.swift` and the server accepts it only for
    /// `TEST_USER_EMAILS`.
    ///
    ///   -e2eAccount shiori.e2e.b@gmail.com
    private static func signInTestReaderIfAsked() -> Bool {
        guard let email = value(for: "-e2eAccount") else { return false }
        signInTestReader(email)
        return true
    }

    /// `shiori://e2e-sign-in?account=<email>`: the same account switch, on the running app.
    /// A relaunch would end the process that promised what the share sheet copied (the
    /// invitation link is a promised `public.url`), and the next account would find the
    /// pasteboard empty. Returns whether the link was this one.
    static func signInTestReader(from url: URL) -> Bool {
        guard url.scheme == "shiori", url.host == "e2e-sign-in",
              let email = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                  .queryItems?.first(where: { $0.name == "account" })?.value
        else { return false }
        signInTestReader(email)
        return true
    }

    /// The export `ios/e2e/run.sh` left in the app's documents, read in place of the system's file
    /// picker, which another process draws. Nil leaves the picker to the reader.
    static var goodreadsExport: URL? {
        let file = URL.documentsDirectory.appending(path: "goodreads-e2e.csv")
        return FileManager.default.fileExists(atPath: file.path) ? file : nil
    }

    private static func signInTestReader(_ account: String) {
        if isUsingAuthEmulator {
            Task { await signInOrCreateOnEmulator(account) }
            return
        }
        let email = account.lowercased()
        if Auth.auth().currentUser?.email?.lowercased() == email { return }
        guard let password = E2ESecrets.passwords[email], !password.isEmpty else {
            print("[E2E] no password for \(email) in E2ESecrets.swift (see ios/e2e/README.md)")
            return
        }
        try? Auth.auth().signOut()
        Task {
            do {
                _ = try await Auth.auth().signIn(withEmail: email, password: password)
            } catch let error as NSError
                where error.domain == AuthErrorDomain
                && [AuthErrorCode.userNotFound.rawValue, AuthErrorCode.invalidCredential.rawValue]
                    .contains(error.code)
                && E2ESecrets.createdOnDemand.contains(email)
            {
                do {
                    _ = try await Auth.auth().createUser(withEmail: email, password: password)
                } catch {
                    print("[E2E] sign-up failed for \(email): \(error)")
                }
            } catch {
                print("[E2E] sign-in failed for \(email): \(error)")
            }
        }
    }
    #endif

    /// Reads the value following `name` in the launch arguments.
    private static func value(for name: String) -> String? {
        let arguments = ProcessInfo.processInfo.arguments
        guard let index = arguments.firstIndex(of: name), index + 1 < arguments.count
        else { return nil }
        return arguments[index + 1]
    }

    private static func split(_ hostPort: String) -> (String, Int)? {
        let parts = hostPort.split(separator: ":")
        guard parts.count == 2, let port = Int(parts[1]) else { return nil }
        return (String(parts[0]), port)
    }
}
#endif
