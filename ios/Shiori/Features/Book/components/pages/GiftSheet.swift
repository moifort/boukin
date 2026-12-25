import SwiftUI

/// Who gave the book, and the words that came with it. Opened from the book's
/// menu, or from the gift itself among the comments once there is one.
struct GiftSheet: View {
    let current: BookGift?
    /// Answers nil once saved, or the message to show when the save failed.
    /// Nil forgets the gift.
    let onSave: (BookGift?) async -> String?

    static let copy = PersonWordsSheet.Copy(
        title: "Livre offert",
        nameLabel: "Offert par",
        nameSymbol: "gift",
        wordsLabel: "Un mot avec le cadeau ?",
        wordsPrompt: "Ce qu'on vous a écrit ou dit…",
        remove: "Retirer le cadeau",
        role: .giver,
        identifier: "gift"
    )

    var body: some View {
        PersonWordsSheet(
            copy: Self.copy,
            current: current.map { PersonWords(name: $0.giverName, words: $0.message) }
        ) { edited in
            await onSave(edited.map { BookGift(giverName: $0.name, message: $0.words) })
        }
    }
}

#Preview("New") {
    GiftSheet(current: nil) { _ in nil }
}

#Preview("Existing") {
    GiftSheet(current: BookGift(giverName: "Camille", message: "Joyeux anniversaire !")) { _ in nil }
}
