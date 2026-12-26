package com.polyforms.shiori.features.people.components.organisms

import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.people.KnownPerson
import com.polyforms.shiori.features.people.PeopleFixtures
import com.polyforms.shiori.features.people.PersonRole
import com.polyforms.shiori.features.people.narrowed
import com.polyforms.shiori.features.people.suggested
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.styles.FormRow
import com.polyforms.shiori.shared.components.styles.PlainTextField
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.ShioriDivider
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.plainClickable

/** The ids once people arrive: those already placed stay where they are, whoever the field names leads the new ones, the rest follow. */
internal fun settledOrder(order: List<String>, suggested: List<KnownPerson>, name: String): List<String> {
    val new = suggested.map { it.id }.filter { it !in order }
    val key = KnownPerson.key(name)
    return new.filter { it == key } + order + new.filter { it != key }
}

/**
 * The form row that asks who: a name to type, the contacts, and under them the people the reader may
 * mean, whoever is likeliest for this part first. Typing narrows them. With nobody to offer, the row
 * is its field alone.
 */
@Composable
fun PersonNameRow(
    label: String,
    symbol: String,
    role: PersonRole,
    /** The prefix of the field's and the button's test tags. */
    identifier: String,
    name: String,
    onName: (String) -> Unit,
    people: List<KnownPerson>,
    onContacts: () -> Unit,
) {
    val colors = Shiori.colors
    // The ids in the order the row opened on, so nobody moves under the finger.
    var order by remember { mutableStateOf(settledOrder(emptyList(), people.suggested(role, name), name)) }
    LaunchedEffect(people) { order = settledOrder(order, people.suggested(role, name), name) }
    // What the reader is typing narrows the faces. A name the field opened on, a contact picked or a
    // face tapped does not: the others stay one tap away.
    var typed by remember { mutableStateOf("") }
    val placed = people.suggested(role, name).associateBy { it.id }
    val shown = order.mapNotNull(placed::get).narrowed(if (typed == name) typed else "")
    val key = KnownPerson.key(name)
    val named = key.takeIf { shown.any { person -> person.id == key } }
    Column {
        FormRow(divider = false) {
            Icon(Symbol(symbol), null, Modifier.size(20.dp), tint = colors.secondaryLabel)
            Text(label, style = Shiori.type.body, color = colors.secondaryLabel)
            PlainTextField(
                name,
                {
                    typed = it
                    onName(it)
                },
                L("Nom"),
                Modifier.weight(1f).testTag("$identifier-name"),
                capitalization = KeyboardCapitalization.Words,
                textAlign = TextAlign.End,
            )
            Icon(
                Symbol("person.crop.circle"),
                L("Choisir dans les contacts"),
                Modifier.size(28.dp).plainClickable(onClick = onContacts).testTag("$identifier-contacts"),
                tint = colors.accent,
            )
        }
        if (shown.isNotEmpty()) {
            PersonShortcuts(shown, named) { person ->
                typed = ""
                onName(if (named == person.id) "" else person.name)
            }
        }
        ShioriDivider(Modifier.padding(start = 16.dp, top = if (shown.isEmpty()) 0.dp else 10.dp))
    }
}

@Preview(showBackground = true)
@Composable
private fun PersonNameRowPreview() = PreviewSurface {
    var name by remember { mutableStateOf("") }
    Column(Modifier.fillMaxWidth()) {
        PersonNameRow("Offert par", "gift", PersonRole.GIVER, "gift", name, { name = it }, PeopleFixtures.people) {}
        PersonNameRow("Offert par", "gift", PersonRole.GIVER, "gift", "", {}, emptyList()) {}
    }
}
