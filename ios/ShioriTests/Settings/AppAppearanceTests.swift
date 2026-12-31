import Testing
import UIKit
@testable import Shiori

/// The appearance the reader gives the app.
struct AppAppearanceTests {
    @Test func theAppFollowsThePhoneUnlessAskedOtherwise() {
        #expect(AppAppearance.system.interfaceStyle == .unspecified)
        #expect(AppAppearance.light.interfaceStyle == .light)
        #expect(AppAppearance.dark.interfaceStyle == .dark)
    }

    /// Kept on the iPhone under these names: renaming one loses the choice.
    @Test func theNamesKeptOnTheIPhoneNeverChange() {
        #expect(AppAppearance.allCases.map(\.rawValue) == ["system", "light", "dark"])
        #expect(AppAppearance.storageKey == "app-appearance")
    }
}
