package com.polyforms.boukin.features.book.components.pages

import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.book.*
import com.polyforms.boukin.shared.Book
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.platform.MenuEntry
import com.polyforms.boukin.shared.platform.BoukinSheet
import kotlinx.coroutines.launch

val LocalReporter = staticCompositionLocalOf<suspend (DataReport) -> String?> { { null } }

@Composable
fun reportEntry(
    book: Book,
    place: ReportPlace,
    /** « Signaler une erreur » opened, or closed. */
    onReporting: (Boolean) -> Unit = {},
): MenuEntry {
    var open by remember(book.id) { mutableStateOf(false) }
    val told by rememberUpdatedState(onReporting)
    LaunchedEffect(open) { told(open) }
    val reporter = LocalReporter.current
    if (open) BoukinSheet({ open = false }) { dismiss ->
        DataReportSheet(dismiss) { problem, note -> reporter(DataReport(book, place, problem, note)) }
    }
    return MenuEntry.Item(L("Signaler une erreur"), "exclamationmark.bubble") { open = true }
}

internal fun reportHeight(current: Int, locked: Int?): Int = locked ?: current

@Composable
private fun DataReportSheet(close: () -> Unit, send: suspend (Problem, String) -> String?) {
    val scope = rememberCoroutineScope()
    var problem by remember { mutableStateOf<Problem?>(null) }
    var note by remember { mutableStateOf("") }
    var failure by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var sent by remember { mutableStateOf(false) }
    val scroll = rememberScrollState()
    val focus = LocalFocusManager.current
    var writing by remember { mutableStateOf(false) }
    var measured by remember { mutableIntStateOf(0) }
    var locked by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(writing, note, scroll.maxValue) {
        if (writing && scroll.maxValue != Int.MAX_VALUE) scroll.animateScrollTo(scroll.maxValue)
    }
    val size = with(LocalDensity.current) { locked?.let { Modifier.height(it.toDp()) } ?: Modifier }
    Column(Modifier.fillMaxWidth().then(size).onSizeChanged { measured = reportHeight(it.height, locked) }
        .verticalScroll(scroll).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(L(if (sent) "Signalement envoyé" else "Signaler une erreur"), Modifier.weight(1f), style = Boukin.type.title3)
            TextButton(onClick = close, enabled = !busy) { Text(L(if (sent) "Terminé" else "Annuler")) }
        }
        if (sent) {
            Text(L("Merci, la fiche sera vérifiée et corrigée sous 24 heures."))
        } else {
            Problem.entries.forEach { option ->
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp)
                    .selectable(problem == option, enabled = !busy, role = Role.RadioButton) { problem = option },
                    verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(problem == option, null)
                    Text(L(option.label), Modifier.padding(start = 12.dp))
                }
            }
            if (problem == Problem.OTHER) OutlinedTextField(note, { note = it }, Modifier.fillMaxWidth().onFocusChanged { writing = it.isFocused },
                enabled = !busy, label = { Text(L("Dites-nous ce qui ne va pas")) }, isError = note.trim().length > 1000)
            failure?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            Button(enabled = !busy && problem?.accepts(note) == true, onClick = {
                val selected = problem ?: return@Button
                locked = measured.takeIf { it > 0 }
                focus.clearFocus()
                busy = true
                scope.launch {
                    try {
                        failure = send(selected, note)
                        sent = failure == null
                    } finally {
                        if (!sent) locked = null
                        busy = false
                    }
                }
            }) { Text(L("Envoyer")) }
        }
    }
}

@Preview
@Composable
private fun ReportPreview() = PreviewSurface { DataReportSheet({}) { _, _ -> null } }
