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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.features.people.ContactPortrait
import com.polyforms.shiori.features.people.LocalKnownPeople
import com.polyforms.shiori.features.people.PersonRole
import com.polyforms.shiori.features.people.components.organisms.PersonNameRow
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.AsyncToolbarButton
import com.polyforms.shiori.shared.components.atoms.ToolbarIconButton
import com.polyforms.shiori.shared.components.styles.FormRow
import com.polyforms.shiori.shared.components.styles.FormSection
import com.polyforms.shiori.shared.components.styles.PlainTextField
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.platform.PickedContact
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
    /** The part the person played for the book. */
    val role: PersonRole,
    /** The prefix of the form's test tags. */
    val identifier: String,
)

/** What the form holds. Null when both halves are empty: naming nobody and saying nothing takes the record back. */
internal fun typedPersonWords(name: String, words: String): PersonWords? {
    val typedName = name.trim().ifEmpty { null }
    val typedWords = words.trim().ifEmpty { null }
    return if (typedName == null && typedWords == null) null else PersonWords(typedName, typedWords)
}

/**
 * The form behind « Conseillé par » and « Offert par »: a name, typed, tapped among the people already
 * named or picked from the contacts, and what they said. Filled with what is recorded, so the reader corrects rather than retypes.
 */
@Composable
fun PersonWordsSheet(
    copy: PersonWordsCopy,
    current: PersonWords?,
    onDismiss: () -> Unit,
    /** The book is still to be saved: naming somebody on it records nothing yet. */
    isDraft: Boolean = false,
    /** Answers null once saved, or the message to show when the save failed. Null forgets the person and their words. */
    onSave: suspend (PersonWords?) -> String?,
) {
    var name by remember { mutableStateOf(current?.name ?: "") }
    var words by remember { mutableStateOf(current?.words ?: "") }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // The contact picked last: their portrait goes with their name, on this phone only.
    var picked by remember { mutableStateOf<PickedContact?>(null) }
    val pickContact = rememberContactPicker {
        picked = it
        name = it.name
    }
    val known = LocalKnownPeople.current
    LaunchedEffect(Unit) { known?.refresh() }
    val scope = rememberCoroutineScope()
    val colors = Shiori.colors
    val edited = typedPersonWords(name, words)
    ShioriSheet(onDismiss) { dismiss ->
        suspend fun save(person: PersonWords?) {
            saving = true
            val failure = onSave(person)
            saving = false
            if (failure != null) {
                error = failure
                return
            }
            person?.name?.let { named ->
                val portrait = picked?.takeIf { it.name == named }?.portrait?.let(::ContactPortrait)
                if (!isDraft) known?.remember(named, portrait, copy.role) else if (portrait != null) known?.hold(portrait, named)
            }
            dismiss()
        }
        SheetBar(
            copy.title,
            leading = { ToolbarIconButton(L("Annuler"), "xmark") { dismiss() } },
            trailing = { AsyncToolbarButton(L("Enregistrer"), "checkmark", prominent = true, enabled = edited != current) { save(edited) } },
        )
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            FormSection {
                PersonNameRow(copy.nameLabel, copy.nameSymbol, copy.role, copy.identifier, name, { name = it }, known?.people.orEmpty(), pickContact)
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
