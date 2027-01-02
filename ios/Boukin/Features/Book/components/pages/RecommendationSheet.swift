import SwiftUI

/// Who recommended the book, as in Vinarium's "Conseillé par un ami", and what
/// they said of it. Opened from the book's menu, or from the recommendation
/// itself once there is one.
struct RecommendationSheet: View {
    let current: BookRecommendation?
    /// The book is still to be saved, as in a scan's review.
    var isDraft = false
    /// Answers nil once saved, or the message to show when the save failed.
    /// Nil forgets the recommendation.
    let onSave: (BookRecommendation?) async -> String?

    static let copy = PersonWordsSheet.Copy(
        title: "Conseillé par un ami",
        nameLabel: "Conseillé par",
        nameSymbol: "person.badge.plus",
        wordsLabel: "Pourquoi ce conseil ?",
        wordsPrompt: "Ce qu'on vous en a dit…",
        remove: "Retirer le conseil",
        role: .recommender,
        identifier: "recommendation"
    )

    var body: some View {
        PersonWordsSheet(
            copy: Self.copy,
            current: current.map { PersonWords(name: $0.recommenderName, words: $0.comment) },
            isDraft: isDraft
        ) { edited in
            await onSave(edited.map { BookRecommendation(recommenderName: $0.name, comment: $0.words) })
        }
    }
}

#Preview("New") {
    RecommendationSheet(current: nil) { _ in nil }
}

#Preview("Existing") {
    RecommendationSheet(
        current: BookRecommendation(recommenderName: "Marie Curie", comment: "Lis-le cet été.")
    ) { _ in nil }
}
