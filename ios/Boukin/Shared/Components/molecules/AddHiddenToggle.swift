import SwiftUI

/// « Ne pas partager » at the head of a menu that adds a book: ticked, the
/// status touched next adds the book hidden from friends, who never see it in
/// between. The menu stays open for that second tap. Whoever opens the menu
/// holds the tick, outside it, and sends it with the choice.
struct AddHiddenToggle: View {
    @Binding var hidden: Bool

    var body: some View {
        Toggle(isOn: $hidden) {
            Label("Ne pas partager", systemImage: "lock")
        }
        .menuActionDismissBehavior(.disabled)
        .accessibilityIdentifier("add-hidden")
    }
}

#Preview {
    @Previewable @State var hidden = true
    Menu("Ajouter") {
        Section { AddHiddenToggle(hidden: $hidden) }
        Button("À lire", systemImage: "book") {}
    }
    .padding()
}
