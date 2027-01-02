package com.polyforms.boukin.features.book.components.pages

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.people.PersonRole
import com.polyforms.boukin.shared.BookGift
import com.polyforms.boukin.shared.L

internal fun giftCopy() = PersonWordsCopy(
    title = L("Livre offert"),
    nameLabel = L("Offert par"),
    nameSymbol = "gift",
    wordsLabel = L("Un mot avec le cadeau ?"),
    wordsPrompt = L("Ce qu'on vous a écrit ou dit…"),
    remove = L("Retirer le cadeau"),
    role = PersonRole.GIVER,
    identifier = "gift",
)

/**
 * Who gave the book, and the words that came with it. Opened from the book's menu, or from the gift
 * itself among the comments once there is one.
 */
@Composable
fun GiftSheet(current: BookGift?, onDismiss: () -> Unit, onSave: suspend (BookGift?) -> String?) {
    PersonWordsSheet(giftCopy(), current?.let { PersonWords(it.giverName, it.message) }, onDismiss) { edited ->
        onSave(edited?.let { BookGift(it.name, it.words) })
    }
}

@Preview(showBackground = true)
@Composable
private fun GiftSheetPreview() = PreviewSurface {
    GiftSheet(BookGift("Camille", "Joyeux anniversaire !"), onDismiss = {}) { null }
}
