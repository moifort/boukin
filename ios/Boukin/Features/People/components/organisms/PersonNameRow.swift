import SwiftUI

/// The form row that asks who: a name to type, the contacts, and under them the people the
/// reader may mean, whoever is likeliest for this part first. Typing narrows them. With
/// nobody to offer, the row is its field alone.
struct PersonNameRow: View {
    let label: LocalizedStringKey
    let symbol: String
    let role: PersonRole
    /// The prefix of the field's and the button's accessibility identifiers.
    let identifier: String
    @Binding var name: String
    let onContacts: () -> Void

    @Environment(KnownPeople.self) private var known: KnownPeople?
    /// The ids in the order the row opened on, so nobody moves under the finger.
    @State private var order: [String] = []
    /// What the reader is typing narrows the faces. A name the field opened on, a contact
    /// picked or a face tapped does not: the others stay one tap away.
    @State private var typed = ""

    var body: some View {
        VStack(spacing: 10) {
            HStack {
                Label(label, systemImage: symbol)
                    .foregroundStyle(.secondary)
                TextField("Nom", text: typing)
                    .textInputAutocapitalization(.words)
                    .multilineTextAlignment(.trailing)
                    .accessibilityIdentifier("\(identifier)-name")
                Button(action: onContacts) {
                    Image(systemName: "person.crop.circle")
                        .font(.title2)
                        .foregroundStyle(.tint)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text("Choisir dans les contacts"))
                .accessibilityIdentifier("\(identifier)-contacts")
            }
            if !shown.isEmpty {
                PersonShortcuts(people: shown, named: named, onTap: toggle)
                    // The faces scroll to the edges of the card.
                    .padding(.horizontal, -20)
            }
        }
        .onChange(of: name) { if typed != name { typed = "" } }
        .onAppear {
            settle()
            known?.refresh()
        }
        .onChange(of: known?.people) { withAnimation(.smooth) { settle() } }
    }

    /// Only a keystroke goes through here, never a name set from outside the field.
    private var typing: Binding<String> {
        Binding {
            name
        } set: { text in
            guard text != name else { return }
            typed = text
            name = text
        }
    }

    private var suggested: [KnownPerson] {
        (known?.people ?? []).suggested(as: role, naming: name)
    }

    private var shown: [KnownPerson] {
        let suggested = suggested
        let people = Dictionary(suggested.map { ($0.id, $0) }) { first, _ in first }
        return (order.isEmpty ? suggested : order.compactMap { people[$0] }).narrowed(by: typed)
    }

    /// Whoever the field names, among the faces drawn.
    private var named: String? {
        let key = KnownPerson.key(of: name)
        return shown.contains { $0.id == key } ? key : nil
    }

    private func toggle(_ person: KnownPerson) {
        name = named == person.id ? "" : person.name
        typed = ""
    }

    /// The people new to the row, after those already placed: whoever the field names leads.
    private func settle() {
        let new = suggested.map(\.id).filter { !order.contains($0) }
        let key = KnownPerson.key(of: name)
        order = new.filter { $0 == key } + order + new.filter { $0 != key }
    }
}

#if DEBUG
#Preview {
    @Previewable @State var name = ""
    Form {
        PersonNameRow(
            label: "Offert par", symbol: "gift", role: .giver, identifier: "gift", name: $name,
            onContacts: {}
        )
    }
    .environment(KnownPeople.preview())
}

#Preview("Nobody") {
    @Previewable @State var name = ""
    Form {
        PersonNameRow(
            label: "Offert par", symbol: "gift", role: .giver, identifier: "gift", name: $name,
            onContacts: {}
        )
    }
    .environment(KnownPeople.preview([]))
}
#endif
