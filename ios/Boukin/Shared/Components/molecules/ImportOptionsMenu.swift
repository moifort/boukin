import SwiftUI

/// The "…" of a list of books to import: tick them all or none, and keep them
/// all from friends at once. One menu for the shelf photo, Kindle, Audible and
/// Goodreads, so the four lists read the same.
struct ImportOptionsMenu: View {
    /// Every book of the list is locked: the entry is ticked.
    let sharesNothing: Bool
    /// False greys the entry: the list brings no book to keep from friends.
    var canShareNothing = true
    let identifier: String
    let onSelectAll: () -> Void
    let onDeselectAll: () -> Void
    let onShareNothing: (Bool) -> Void

    var body: some View {
        Menu {
            Button("Tout sélectionner") { withAnimation(.snappy) { onSelectAll() } }
            Button("Tout désélectionner") { withAnimation(.snappy) { onDeselectAll() } }
            Divider()
            Toggle(isOn: Binding(
                get: { sharesNothing },
                set: { hidden in withAnimation(.snappy) { onShareNothing(hidden) } }
            )) {
                Label("Ne rien partager", systemImage: "lock")
            }
            .disabled(!canShareNothing)
            .accessibilityIdentifier("\(identifier)-share-nothing")
        } label: {
            Label("Options", systemImage: "ellipsis")
        }
        .accessibilityIdentifier(identifier)
    }
}

#Preview {
    @Previewable @State var sharesNothing = true
    NavigationStack {
        Text(verbatim: "")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    ImportOptionsMenu(
                        sharesNothing: sharesNothing, identifier: "",
                        onSelectAll: {}, onDeselectAll: {}, onShareNothing: { sharesNothing = $0 }
                    )
                }
            }
    }
}
