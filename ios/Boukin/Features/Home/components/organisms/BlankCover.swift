import SwiftUI

/// A glass cover with no book on it, for the home hero's stacks: the month
/// gone through, a prompt, the way to the first selection.
struct BlankCover: View {
    static let size = CGSize(width: 130, height: 192)
    static let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)

    var body: some View {
        Self.shape
            .fill(
                LinearGradient(
                    colors: [Color.primary.opacity(0.2), Color.primary.opacity(0.06)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
            )
            .overlay {
                Self.shape.strokeBorder(Color.primary.opacity(0.24), lineWidth: 1)
            }
            .frame(width: Self.size.width, height: Self.size.height)
    }
}

#Preview {
    BlankCover()
        .padding()
}
