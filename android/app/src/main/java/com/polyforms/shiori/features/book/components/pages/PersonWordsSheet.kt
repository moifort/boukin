package com.polyforms.shiori.features.book.components.pages

import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.AsyncToolbarButton
import com.polyforms.shiori.shared.components.atoms.ToolbarIconButton
import com.polyforms.shiori.shared.components.styles.FormRow
import com.polyforms.shiori.shared.components.styles.FormSection
import com.polyforms.shiori.shared.components.styles.PlainTextField
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.plainClickable
import com.polyforms.shiori.shared.platform.SheetBar
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.ShioriSheet
import com.polyforms.shiori.shared.platform.rememberContactPicker
import kotlinx.coroutines.launch
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.PreviewSurface

/** A person and their words on a book, as `PersonWordsSheet` edits them. */
data class PersonWords(val name: String?, val words: String?)

/** What the form says. */
class PersonWordsCopy(
    val title: String,
    val nameLabel: String,
    val nameSymbol: String,
    val wordsLabel: String,
    val wordsPrompt: String,
    val remove: String,
)

/** What the form holds. Null when both halves are empty: naming nobody and saying nothing takes the record back. */
internal fun typedPersonWords(name: String, words: String): PersonWords? {
    val typedName = name.trim().ifEmpty { null }
    val typedWords = words.trim().ifEmpty { null }
    return if (typedName == null && typedWords == null) null else PersonWords(typedName, typedWords)
}

/**
 * The form behind « Conseillé par » and « Offert par »: a name, typed or picked from the contacts, and
 * what they said. Filled with what is recorded, so the reader corrects rather than retypes.
 */
@Composable
fun PersonWordsSheet(
    copy: PersonWordsCopy,
    current: PersonWords?,
    onDismiss: () -> Unit,
    /** Answers null once saved, or the message to show when the save failed. Null forgets the person and their words. */
    onSave: suspend (PersonWords?) -> String?,
) {
    var name by remember { mutableStateOf(current?.name ?: "") }
    var words by remember { mutableStateOf(current?.words ?: "") }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val pickContact = rememberContactPicker { name = it }
    val scope = rememberCoroutineScope()
    val colors = Shiori.colors
    val edited = typedPersonWords(name, words)
    ShioriSheet(onDismiss) { dismiss ->
        suspend fun save(person: PersonWords?) {
            saving = true
            val failure = onSave(person)
            saving = false
            if (failure != null) error = failure else dismiss()
        }
        SheetBar(
            copy.title,
            leading = { ToolbarIconButton(L("Annuler"), "xmark") { dismiss() } },
            trailing = { AsyncToolbarButton(L("Enregistrer"), "checkmark", prominent = true, enabled = edited != current) { save(edited) } },
        )
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            FormSection {
                FormRow {
                    Icon(Symbol(copy.nameSymbol), null, Modifier.size(20.dp), tint = colors.secondaryLabel)
                    Text(copy.nameLabel, style = Shiori.type.body, color = colors.secondaryLabel)
                    PlainTextField(name, { name = it }, L("Nom"), Modifier.weight(1f), capitalization = KeyboardCapitalization.Words, textAlign = TextAlign.End)
                    Icon(Symbol("person.crop.circle"), L("Choisir dans les contacts"), Modifier.size(28.dp).plainClickable(onClick = pickContact), tint = colors.accent)
                }
                Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Symbol("text.quote"), null, Modifier.size(16.dp), tint = colors.secondaryLabel)
                        Text(copy.wordsLabel, style = Shiori.type.subheadline, color = colors.secondaryLabel)
                    }
                    PlainTextField(words, { words = it }, copy.wordsPrompt, singleLine = false, minLines = 3, maxLines = 6)
                }
            }
            if (current != null) {
                FormSection {
                    FormRow(divider = false, onClick = { scope.launch { save(null) } }) {
                        Text(copy.remove, style = Shiori.type.body, color = colors.red)
                    }
                }
            }
        }
    }
    error?.let { ShioriAlert(L("Enregistrement impossible"), it, onDismiss = { error = null }) }
}

@Preview(showBackground = true)
@Composable
private fun PersonWordsSheetPreview() = PreviewSurface {
    PersonWordsSheet(giftCopy(), current = null, onDismiss = {}) { null }
}
