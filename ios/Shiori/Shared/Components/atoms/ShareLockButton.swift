import SwiftUI

/// The lock of a book about to be added: closed and filled, the book is not
/// shared with friends from the moment it lands. One symbol for both states,
/// only its fill changes. Used by every list a library comes in through.
struct ShareLockButton: View {
    let isHidden: Bool
    let identifier: String
    let action: () -> Void

    /// The drawn square, growing with the reader's text size as its symbol does.
    @ScaledMetric(relativeTo: .body) private var side = 28.0

    var body: some View {
        Button {
            withAnimation(.snappy) { action() }
        } label: {
            Image(systemName: isHidden ? "lock.fill" : "lock")
                .font(.body)
                .foregroundStyle(isHidden ? .primary : .secondary)
                .contentTransition(.symbolEffect(.replace))
                .frame(width: side, height: side)
                // Reaches past its frame: 44 points under the finger at least.
                .contentShape(Rectangle().inset(by: -8))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("Ne pas partager"))
        .accessibilityAddTraits(isHidden ? .isSelected : [])
        .accessibilityIdentifier(identifier)
        .transition(.scale.combined(with: .opacity))
    }
}

#Preview {
    @Previewable @State var isHidden = true
    HStack(spacing: 24) {
        ShareLockButton(isHidden: false, identifier: "") {}
        ShareLockButton(isHidden: isHidden, identifier: "") { isHidden.toggle() }
    }
    .padding()
}
