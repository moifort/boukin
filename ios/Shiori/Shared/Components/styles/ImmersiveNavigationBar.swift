import SwiftUI

extension View {
    /// Keep the system icons legible even when the navigation background
    /// is hidden. The status bar has its own placement from iOS 27.
    @ViewBuilder
    func immersiveNavigationBar() -> some View {
        // Dark in both schemes: the page under the navigation bar stays dark.
        let page = toolbarColorScheme(.dark, for: .navigationBar)
        #if compiler(>=6.4)
        if #available(iOS 27.0, *) {
            // Dark in both schemes: the same artwork extends behind the clock.
            page.toolbarColorScheme(.dark, for: .statusBar)
        } else {
            page
        }
        #else
        page
        #endif
    }
}
