package com.polyforms.boukin.features.book.components.pages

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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.features.book.BookCorrection
import com.polyforms.boukin.features.book.BookVocabulary
import com.polyforms.boukin.features.book.Change
import com.polyforms.boukin.features.book.SeriesPlacement
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.atoms.AsyncToolbarButton
import com.polyforms.boukin.shared.components.atoms.ToolbarIconButton
import com.polyforms.boukin.shared.components.molecules.RowLabel
import com.polyforms.boukin.shared.components.molecules.SeriesNameField
import com.polyforms.boukin.shared.components.styles.FormRow
import com.polyforms.boukin.shared.components.styles.FormSection
import com.polyforms.boukin.shared.components.styles.PlainTextField
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.platform.SheetBar
import com.polyforms.boukin.shared.platform.BoukinAlert
import com.polyforms.boukin.shared.platform.BoukinSheet
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface

/** File a standalone book in a saga: one of the reader's, or a new one. */
@Composable
fun SeriesJoinSheet(book: Book, loadVocabulary: suspend () -> BookVocabulary?, onDismiss: () -> Unit, onSave: suspend (BookCorrection) -> String?) {
    var name by remember { mutableStateOf(book.series?.name ?: "") }
    var volume by remember { mutableStateOf(book.series?.volume?.toString() ?: "") }
    var suggestions by remember { mutableStateOf(emptyList<String>()) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { suggestions = loadVocabulary()?.sagas.orEmpty() }
    val typedName = name.trim()
    val typedVolume = volume.trim()
    val problem = when {
        typedName.isEmpty() -> null
        typedVolume.isNotEmpty() && (typedVolume.toIntOrNull() ?: 0) !in 1..200 -> L("Le tome doit être un nombre entre 1 et 200.")
        book.authors.isEmpty() && suggestions.none { it.equals(typedName, ignoreCase = true) } -> L("Ajoutez un auteur pour créer une nouvelle série.")
        else -> null
    }
    val colors = Boukin.colors
    BoukinSheet(onDismiss) { dismiss ->
        SheetBar(
            L("Série"),
            leading = { ToolbarIconButton(L("Annuler"), "xmark") { dismiss() } },
            trailing = {
                AsyncToolbarButton(L("Enregistrer"), "checkmark", prominent = true, enabled = typedName.isNotEmpty() && problem == null) {
                    val failure = onSave(BookCorrection(series = Change.Set(SeriesPlacement(typedName, typedVolume.toIntOrNull()))))
                    if (failure != null) error = failure else dismiss()
                }
            },
        )
        FormSection(
            footer = problem ?: L("Choisissez une série de votre bibliothèque pour y ranger ce livre avec les autres tomes, ou nommez-en une nouvelle."),
            modifier = Modifier.verticalScroll(rememberScrollState()).padding(vertical = 12.dp),
        ) {
            Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                Icon(Symbol("square.stack"), null, Modifier.size(22.dp), tint = colors.secondaryLabel)
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(L("Nom"), style = Boukin.type.body, color = colors.label)
                    SeriesNameField(name, { name = it }, suggestions)
                }
            }
            if (typedName.isNotEmpty()) {
                FormRow(divider = false) {
                    RowLabel(L("Tome"), "number")
                    PlainTextField(volume, { volume = it }, L("Sans numéro"), Modifier.weight(1f), keyboardType = KeyboardType.Number, textAlign = TextAlign.End)
                }
            }
        }
    }
    error?.let { BoukinAlert(L("Enregistrement impossible"), it, onDismiss = { error = null }) }
}

@Preview(showBackground = true)
@Composable
private fun SeriesJoinSheetPreview() = PreviewSurface {
    SeriesJoinSheet(DebugFixtures.toRead[0], loadVocabulary = { null }, onDismiss = {}) { null }
}
