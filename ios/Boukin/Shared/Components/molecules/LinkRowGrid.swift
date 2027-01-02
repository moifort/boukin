import SwiftUI

/// Rows that open a list, one under the other on a phone; on a wide screen, in
/// as many columns as hold a row, so the chevron stays near its title. One grid
/// for both, so the rows keep their identity when a window is resized.
struct LinkRowGrid<Content: View>: View {
    @ViewBuilder let content: Content

    @Environment(\.horizontalSizeClass) private var sizeClass
    private static var minimumWidth: CGFloat { 330 }

    var body: some View {
        LazyVGrid(
            columns: [GridItem(sizeClass == .regular ? .adaptive(minimum: Self.minimumWidth) : .flexible(), spacing: 32)],
            spacing: 0
        ) { content }
    }
}

#if DEBUG
private struct LinkRowGridSample: View {
    var body: some View {
        LinkRowGrid {
            ForEach(["Livres", "Séries", "Auteurs"], id: \.self) { title in
                HStack {
                    Text(verbatim: title)
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                }
                .padding(.vertical, 14)
            }
        }
        .padding()
    }
}

#Preview("Phone") { LinkRowGridSample() }

#Preview("Wide", traits: .fixedLayout(width: 1100, height: 300)) {
    LinkRowGridSample().environment(\.horizontalSizeClass, .regular)
}
#endif
