import SwiftUI

/// Cards two to a row on a phone, or one when they are large; on a wide screen,
/// as many as fit at about the size a phone draws them.
struct CardGrid<Content: View>: View {
    var spacing: CGFloat = 13
    /// The cards to a row on a phone.
    var phoneColumns = 2
    /// The narrowest a card gets on a wide screen.
    var minimumWidth: CGFloat = 220
    @ViewBuilder let content: Content

    @Environment(\.horizontalSizeClass) private var sizeClass

    private var columns: [GridItem] {
        sizeClass == .regular
            ? [GridItem(.adaptive(minimum: minimumWidth), spacing: spacing, alignment: .top)]
            : Array(repeating: GridItem(.flexible(), spacing: spacing), count: phoneColumns)
    }

    var body: some View {
        LazyVGrid(columns: columns, spacing: spacing) { content }
    }
}

#if DEBUG
#Preview("Phone") {
    CardGrid {
        ForEach(0..<4, id: \.self) { _ in RoundedRectangle(cornerRadius: 18).fill(.quaternary).frame(height: 128) }
    }
    .padding()
}

#Preview("Wide", traits: .fixedLayout(width: 1100, height: 400)) {
    CardGrid {
        ForEach(0..<7, id: \.self) { _ in RoundedRectangle(cornerRadius: 18).fill(.quaternary).frame(height: 128) }
    }
    .padding()
    .environment(\.horizontalSizeClass, .regular)
}
#endif
