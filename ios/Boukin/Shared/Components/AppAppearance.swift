import SwiftUI

/// The appearance the reader gave the app, chosen in the settings and kept on the
/// iPhone: the phone's own unless they asked for light or dark. Set on the whole
/// window by `AuthRoot` (`windowAppearance`), sheets included. The widgets follow the phone.
enum AppAppearance: String, CaseIterable, Sendable {
    case system, light, dark

    /// Where the reader's choice is kept.
    static let storageKey = "app-appearance"

    var label: String {
        switch self {
        case .system: String(localized: "Système")
        case .light: String(localized: "Clair")
        case .dark: String(localized: "Sombre")
        }
    }

    var symbol: String {
        switch self {
        case .system: "iphone"
        case .light: "sun.max.fill"
        case .dark: "moon.fill"
        }
    }

    var interfaceStyle: UIUserInterfaceStyle {
        switch self {
        case .system: .unspecified
        case .light: .light
        case .dark: .dark
        }
    }
}
