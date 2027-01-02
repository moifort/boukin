import SwiftUI

/// What a "+ Ajouter" asks before a story the reader knows already leaves the
/// lists: a book read goes to the library or not, a story seen on a screen was
/// liked or not.
struct HowKnownQuestion {
    enum Kind: Equatable {
        /// "Déjà lu", "Déjà écouté".
        case read(isAudio: Bool)
        /// "Déjà vu": nothing to add.
        case seen
    }

    let kind: Kind
    /// "Ajouter": the book goes among the books read.
    var onAdd: () -> Void = {}
    let onKnown: (KnownAs) -> Void
}

/// Asks a question over the button whose menu was just folded.
struct HowKnownAsk {
    let ask: @MainActor (HowKnownQuestion) -> Void
}

extension EnvironmentValues {
    /// Set by `asksHowKnown()` for the rows of the menu under it. A row cannot
    /// hold the dialog itself: it is gone once the menu folds.
    @Entry var howKnownAsk: HowKnownAsk?
}

extension View {
    /// Hangs on a "+ Ajouter" the questions its menu's "Déjà lu" and "Déjà vu"
    /// ask.
    func asksHowKnown() -> some View { modifier(HowKnownDialog()) }
}

private struct HowKnownDialog: ViewModifier {
    /// Kept as the dialog leaves: emptied with it, its words would change
    /// under the reader's eyes.
    @State private var question: HowKnownQuestion?
    @State private var isAsking = false

    func body(content: Content) -> some View {
        content
            .environment(\.howKnownAsk, HowKnownAsk { asked in
                question = asked
                isAsking = true
            })
            .confirmationDialog(title, isPresented: $isAsking, titleVisibility: .visible, presenting: question) { question in
                switch question.kind {
                case let .read(isAudio):
                    Button("Ajouter") { question.onAdd() }
                        .accessibilityIdentifier("known-add")
                    Button("Ne pas ajouter") { question.onKnown(KnownAs(how: isAudio ? .listened : .read)) }
                        .accessibilityIdentifier("known-leave-out")
                case .seen:
                    Button("Aimée") { question.onKnown(KnownAs(how: .watched, liked: true)) }
                        .accessibilityIdentifier("known-liked")
                    Button("Pas aimée") { question.onKnown(KnownAs(how: .watched, liked: false)) }
                        .accessibilityIdentifier("known-disliked")
                }
                Button("Annuler", role: .cancel) {}
            } message: { question in
                switch question.kind {
                case .read: Text("Dans les deux cas, ce livre ne sera plus proposé.")
                case .seen: Text("Ce livre ne sera plus proposé. L'avis guide les prochaines découvertes.")
                }
            }
    }

    private var title: LocalizedStringKey {
        question?.kind == .seen ? "Histoire aimée ?" : "Ajouter à la bibliothèque ?"
    }
}

#Preview("Les questions de « + Ajouter »") {
    Menu("Ajouter") {
        AddMenuSections(
            sections: AddMenuSection.of(taken: [.book], wishable: [.book], awaitable: [], takesEveryFormat: true),
            hidden: .constant(false),
            identifier: { _, _ in "" },
            onChoose: { _, _ in },
            onKnown: { _ in }
        )
    }
    .asksHowKnown()
    .padding()
}
