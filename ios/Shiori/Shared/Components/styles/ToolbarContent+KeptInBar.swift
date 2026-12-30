import SwiftUI

extension ToolbarContent {
    /// Keeps an action in the bar where it lacks room for all of them: the others
    /// fold into the overflow menu first. An iPad holds its tabs in the middle of
    /// the bar, which leaves a mini and an 11 inches two buttons on the side.
    @ToolbarContentBuilder func keptInBar() -> some ToolbarContent {
        #if compiler(>=6.4)
        if #available(iOS 27.0, *) {
            visibilityPriority(.high)
        } else {
            self
        }
        #else
        self
        #endif
    }
}
