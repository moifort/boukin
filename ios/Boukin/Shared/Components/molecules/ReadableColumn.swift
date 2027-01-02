import SwiftUI

extension View {
    /// A page of text, boxes and wide buttons kept in one centred column on a
    /// wide screen, where lines and buttons would otherwise run edge to edge.
    /// A phone is narrower than the column: nothing changes there.
    func readableColumn(maxWidth: CGFloat = 560) -> some View {
        frame(maxWidth: maxWidth).frame(maxWidth: .infinity)
    }
}

#Preview(traits: .fixedLayout(width: 1032, height: 300)) {
    VStack(spacing: 16) {
        Text("Vos bibliothèques").font(.title.bold())
        Button {} label: { Text("Continuer").frame(maxWidth: .infinity) }
            .buttonStyle(.actionWide)
            .controlSize(.large)
    }
    .padding(.horizontal, 20)
    .readableColumn()
}
