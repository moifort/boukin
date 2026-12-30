import SwiftUI

/// A person and their words on a book, as `PersonWordsSheet` edits them.
struct PersonWords: Equatable {
    var name: String?
    var words: String?
}

/// The form behind « Conseillé par » and « Offert par »: a name, typed, tapped among
/// the people already named or picked from the contacts, and what they said. Filled
/// with what is recorded, so the reader corrects rather than retypes.
struct PersonWordsSheet: View {
    /// What the form says, and the prefix of its accessibility identifiers.
    struct Copy {
        let title: LocalizedStringKey
        let nameLabel: LocalizedStringKey
        let nameSymbol: String
        let wordsLabel: LocalizedStringKey
        let wordsPrompt: LocalizedStringKey
        let remove: LocalizedStringKey
        let role: PersonRole
        let identifier: String
    }

    let copy: Copy
    let current: PersonWords?
    /// The book is still to be saved: naming somebody on it records nothing yet.
    let isDraft: Bool
    /// Answers nil once saved, or the message to show when the save failed.
    /// Nil forgets the person and their words.
    let onSave: (PersonWords?) async -> String?
    @Environment(\.dismiss) private var dismiss
    @Environment(KnownPeople.self) private var known: KnownPeople?

    @State private var name: String
    @State private var words: String
    /// The contact picked last: their portrait goes with their name, on this iPhone only.
    @State private var picked: PickedContact?
    @State private var showContactPicker = false
    @State private var isSaving = false
    @State private var errorMessage: String?

    init(
        copy: Copy,
        current: PersonWords?,
        isDraft: Bool = false,
        onSave: @escaping (PersonWords?) async -> String?
    ) {
        self.copy = copy
        self.current = current
        self.isDraft = isDraft
        self.onSave = onSave
        _name = State(initialValue: current?.name ?? "")
        _words = State(initialValue: current?.words ?? "")
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    PersonNameRow(
                        label: copy.nameLabel,
                        symbol: copy.nameSymbol,
                        role: copy.role,
                        identifier: copy.identifier,
                        name: $name
                    ) {
                        showContactPicker = true
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        Label(copy.wordsLabel, systemImage: "text.quote")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        TextField(copy.wordsPrompt, text: $words, axis: .vertical)
                            .lineLimit(3...6)
                            .accessibilityIdentifier("\(copy.identifier)-comment")
                    }
                    .padding(.vertical, 4)
                }

                if current != nil {
                    Section {
                        Button(copy.remove, role: .destructive) {
                            Task { await save(nil) }
                        }
                        .accessibilityIdentifier("\(copy.identifier)-remove")
                    }
                }
            }
            .navigationTitle(copy.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: "Annuler", systemImage: "xmark", role: .cancel) { dismiss() }
                }
                ToolbarItem(placement: .confirmingAction) {
                    AsyncToolbarButton(title: "Enregistrer", systemImage: "checkmark") {
                        await save(edited)
                    }
                    .disabled(edited == current)
                    .accessibilityIdentifier("\(copy.identifier)-save")
                }
            }
            .allowsHitTesting(!isSaving)
            .alert(
                "Enregistrement impossible",
                isPresented: .init(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })
            ) {
                Button("OK", role: .cancel) { errorMessage = nil }
            } message: {
                Text(errorMessage ?? "")
            }
            .sheet(isPresented: $showContactPicker) {
                ContactPicker { contact in
                    picked = contact
                    name = contact.name
                }
            }
        }
        .presentationDetents([.medium, .large])
        .groupedSheet()
    }

    /// What the form says now. Nil when both halves are empty: naming nobody
    /// and saying nothing takes the record back.
    private var edited: PersonWords? {
        let name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let words = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty || !words.isEmpty else { return nil }
        return PersonWords(name: name.isEmpty ? nil : name, words: words.isEmpty ? nil : words)
    }

    private func save(_ edited: PersonWords?) async {
        isSaving = true
        defer { isSaving = false }
        if let failure = await onSave(edited) {
            errorMessage = failure
        } else {
            if let name = edited?.name {
                let portrait = picked?.name == name ? picked?.portrait : nil
                if !isDraft {
                    known?.remember(name, portrait: portrait, as: copy.role)
                } else if let portrait {
                    known?.hold(portrait, for: name)
                }
            }
            dismiss()
        }
    }
}

#if DEBUG
#Preview {
    PersonWordsSheet(copy: GiftSheet.copy, current: nil) { _ in nil }
        .environment(KnownPeople.preview())
}

#Preview("Nobody to offer") {
    PersonWordsSheet(copy: GiftSheet.copy, current: nil) { _ in nil }
}
#endif
