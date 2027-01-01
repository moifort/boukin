import UIKit
import UserNotifications

extension Notification.Name {
    /// An alert about what is announced was tapped: the app opens on the
    /// Découvrir tab, once `PushRegistrar.takePendingNews()` says so.
    static let shioriOpenNews = Notification.Name("ShioriOpenNews")
    /// An alert linking to the home was tapped: the app opens on it, the
    /// route taken from `PushRegistrar.takePendingHomeRoute()`.
    static let shioriOpenHome = Notification.Name("ShioriOpenHome")
    /// « Voir ma bibliothèque » at the end of a flow shown over a tab: the
    /// flow closes and the Library tab comes forward.
    static let shioriOpenLibrary = Notification.Name("ShioriOpenLibrary")
    /// An invitation's alert was tapped: the app opens on the Amis tab, where
    /// its card waits, once `PushRegistrar.takePendingInvitations()` says so.
    static let shioriOpenInvitations = Notification.Name("ShioriOpenInvitations")
    /// An invitation's alert arrived with the app open: its card and the tab's
    /// badge are asked for.
    static let shioriInvitationReceived = Notification.Name("ShioriInvitationReceived")
}

/// Where the app meets APNs: asking permission, handing the device token to
/// the server, and opening the right tab when an alert is tapped.
///
/// Permission is asked the first time the Découvrir tab has a release to
/// announce, or the reader switches an alert on — never at launch: an app that
/// asks before it has said anything worth hearing gets a no it can never take
/// back.
@MainActor
final class PushRegistrar: NSObject, UNUserNotificationCenterDelegate {
    static let shared = PushRegistrar()

    /// The token APNs last handed this device, to forget on sign-out.
    private var currentToken: String?
    private var waitingForToken: CheckedContinuation<Void, Never>?
    /// An invitation's alert tapped, until the root takes it: a notification
    /// that launched the app comes before the root exists.
    private var pendingInvitations = false
    /// Where on the home a tapped alert leads, until the root takes it: a
    /// notification that launched the app comes before the root exists.
    private var pendingHomeRoute: WidgetRoute?
    /// An announcement tapped, until the root takes it, for the same reason.
    private var pendingNews = false

    /// Whether a tapped alert asked for Découvrir, said once.
    func takePendingNews() -> Bool {
        defer { pendingNews = false }
        return pendingNews
    }

    /// The home route a tapped alert asked for, handed over once.
    func takePendingHomeRoute() -> WidgetRoute? {
        defer { pendingHomeRoute = nil }
        return pendingHomeRoute
    }

    /// Whether a tapped alert asked for the invitations received, said once.
    func takePendingInvitations() -> Bool {
        defer { pendingInvitations = false }
        return pendingInvitations
    }

    /// Whether the reader allows notifications at all.
    func authorizationStatus() async -> UNAuthorizationStatus {
        await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    }

    /// Ask for permission if it was never asked, and register this device when
    /// it is granted. Answers whether notifications are allowed.
    func requestPermission() async -> Bool {
        #if DEBUG
        // The App Store captures: no system alert over the screen being taken.
        if Showcase.isOn { return true }
        #endif
        let center = UNUserNotificationCenter.current()
        let status = await authorizationStatus()
        let granted: Bool
        switch status {
        case .notDetermined:
            granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        case .authorized, .provisional, .ephemeral:
            granted = true
        default:
            granted = false
        }
        if granted { UIApplication.shared.registerForRemoteNotifications() }
        return granted
    }

    /// On every launch with notifications allowed: APNs may have rotated the
    /// token, and the server must hear the new one.
    func refreshRegistration() async {
        switch await authorizationStatus() {
        case .authorized, .provisional, .ephemeral:
            UIApplication.shared.registerForRemoteNotifications()
        default:
            break
        }
    }

    /// Stop pushing to this device, before the reader signs out of it.
    func forgetDevice() async {
        guard let token = currentToken else { return }
        currentToken = nil
        try? await NotificationsAPI.unregisterDevice(token: token)
    }

    func didRegister(deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        currentToken = token
        Task {
            do {
                try await NotificationsAPI.registerDevice(token: token, sandbox: Self.isSandbox)
            } catch {
                _ = reportError(error)
            }
        }
    }

    /// A build run from Xcode is signed for development and gets a sandbox
    /// token; TestFlight and the App Store get production ones.
    private static var isSandbox: Bool {
        #if DEBUG
        true
        #else
        false
        #endif
    }

    // MARK: - UNUserNotificationCenterDelegate

    /// An alert arriving while the app is open still shows: it is news the
    /// reader asked for.
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        if notification.request.content.threadIdentifier == "invitation" {
            await MainActor.run {
                NotificationCenter.default.post(name: .shioriInvitationReceived, object: nil)
            }
        }
        return [.banner, .sound, .list]
    }

    /// The completion handler variant, not the async one: the async bridge calls
    /// UIKit's handler from the concurrency pool, and UIKit then aborts with
    /// "Call must be made on main thread" while saving its state restoration.
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        nonisolated(unsafe) let completionHandler = completionHandler
        let content = response.notification.request.content
        let link = content.userInfo["link"] as? String
        let (kind, body) = (content.threadIdentifier, content.body)
        DispatchQueue.main.async {
            MainActor.assumeIsolated { PushRegistrar.shared.open(link: link, kind: kind, body: body) }
            completionHandler()
        }
    }

    /// Where a tapped alert leads: an invitation opens the Amis tab, where the
    /// reader answers it (only a link tapped in a message takes one up); a release out
    /// opens the home on its hero page, a recommendation the home; every other
    /// alert Découvrir. Kept until the root takes it, then announced to the one
    /// already there.
    func open(link: String?, kind: String, body: String) {
        let url = link.flatMap(URL.init(string:))
        // The last alert tapped is the one opened.
        pendingNews = false
        pendingHomeRoute = nil
        pendingInvitations = false
        if url.flatMap(InvitationLink.code(from:)) != nil {
            pendingInvitations = true
            NotificationCenter.default.post(name: .shioriOpenInvitations, object: nil)
        } else if url?.host() == "home" {
            pendingHomeRoute = kind == "translation" ? WidgetRoute(.release, alert: body) : WidgetRoute(.home)
            NotificationCenter.default.post(name: .shioriOpenHome, object: nil)
        } else {
            pendingNews = true
            NotificationCenter.default.post(name: .shioriOpenNews, object: nil)
        }
    }
}

/// The UIKit side of the app, for the one thing SwiftUI does not surface: the
/// device token APNs hands back.
final class ShioriAppDelegate: NSObject, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil {
            return true
        }
        UNUserNotificationCenter.current().delegate = PushRegistrar.shared
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushRegistrar.shared.didRegister(deviceToken: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // The simulator and a build without the push entitlement land here;
        // alerts simply never arrive, which the settings screen says.
        _ = reportError(error)
    }
}
