import SwiftUI

/// Whom the reader blocked, each with the one thing to do about it.
struct BlockedReadersPage: View {
    let readers: [BlockedReader]
    /// Shakes a row each time the server turned its unblocking down.
    var refusals: [BlockedReader.ID: Int] = [:]
    let onUnblock: (BlockedReader.ID) -> Void

    var body: some View {
        List(readers) { reader in
            HStack(spacing: 12) {
                AccountAvatarView(avatar: reader.avatar, firstName: reader.firstName, size: 40)
                Text(verbatim: reader.displayName)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button("Débloquer") { onUnblock(reader.id) }
                    .font(.subheadline.weight(.semibold))
                    .buttonStyle(.actionGlass)
                    .accessibilityLabel(Text("Débloquer \(reader.displayName)"))
            }
            .refusalShake(trigger: refusals[reader.id] ?? 0)
        }
        .overlay {
            if readers.isEmpty {
                EmptyState(systemImage: "nosign", title: "Aucun lecteur bloqué")
                    .transition(.opacity)
            }
        }
        .animation(.smooth, value: readers)
        .navigationTitle("Lecteurs bloqués")
        .navigationBarTitleDisplayMode(.inline)
    }
}

#Preview {
    NavigationStack { BlockedReadersPage(readers: BlockedReader.previews) { _ in } }
}

#Preview("Nobody left") {
    NavigationStack { BlockedReadersPage(readers: []) { _ in } }
}
