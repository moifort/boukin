package com.polyforms.shiori.features.book.components.pages

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.people.PersonRole
import com.polyforms.shiori.shared.BookRecommendation
import com.polyforms.shiori.shared.L

/**
 * Who recommended the book, and what they said of it. Opened from the book's menu, or from the
 * recommendation itself once there is one.
 */
@Composable
fun RecommendationSheet(
    current: BookRecommendation?,
    onDismiss: () -> Unit,
    /** The book is still to be saved: a scan's review. */
    isDraft: Boolean = false,
    onSave: suspend (BookRecommendation?) -> String?,
) {
    val copy = PersonWordsCopy(
        title = L("Conseillé par un ami"),
        nameLabel = L("Conseillé par"),
        nameSymbol = "person.badge.plus",
        wordsLabel = L("Pourquoi ce conseil ?"),
        wordsPrompt = L("Ce qu'on vous en a dit…"),
        remove = L("Retirer le conseil"),
        role = PersonRole.RECOMMENDER,
        identifier = "recommendation",
    )
    PersonWordsSheet(copy, current?.let { PersonWords(it.recommenderName, it.comment) }, onDismiss, isDraft) { edited ->
        onSave(edited?.let { BookRecommendation(it.name, it.words) })
    }
}

@Preview(showBackground = true)
@Composable
private fun RecommendationSheetPreview() = PreviewSurface {
    RecommendationSheet(BookRecommendation("Léa", "Lis-le !"), onDismiss = {}) { null }
}
