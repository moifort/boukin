package com.polyforms.shiori.features.influencers.components.pages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.PreviewSurface
import com.polyforms.shiori.features.book.Change
import com.polyforms.shiori.features.influencers.InfluencerAccount
import com.polyforms.shiori.features.influencers.InfluencerCorrection
import com.polyforms.shiori.features.influencers.InfluencerFixtures
import com.polyforms.shiori.features.influencers.SocialPlatform
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.AsyncToolbarButton
import com.polyforms.shiori.shared.components.atoms.ToolbarIconButton
import com.polyforms.shiori.shared.components.styles.FormRow
import com.polyforms.shiori.shared.components.styles.FormSection
import com.polyforms.shiori.shared.components.styles.PlainTextField
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.platform.SheetBar
import com.polyforms.shiori.shared.platform.ShioriAlert
import com.polyforms.shiori.shared.platform.ShioriSheet

/** The server's bound on the biography, said in the form rather than after a round trip. */
private const val LONGEST_BIOGRAPHY = 400

/** The networks a handle builds an address on, in the order the page's buttons take. */
private val networks = SocialPlatform.entries.filter { it != SocialPlatform.OTHER }

/**
 * What the form changed: a biography left alone is never sent, one emptied is cleared, and the handles
 * are sent whole once one of them changed. A handle emptied drops its network.
 */
internal fun influencerCorrection(
    biography: String?,
    accounts: List<InfluencerAccount>,
    typedBiography: String,
    typedHandles: Map<SocialPlatform, String>,
): InfluencerCorrection {
    val typed = typedBiography.trim().ifEmpty { null }
    val typedAccounts = networks.mapNotNull { platform ->
        typedHandles[platform]?.trim()?.takeIf { it.isNotEmpty() }?.let { InfluencerAccount(platform, it) }
    }
    val known = accounts.filter { it.platform in networks }
    return InfluencerCorrection(
        biography = if (typed == biography) null else if (typed == null) Change.Clear else Change.Set(typed),
        accounts = if (typedAccounts.toSet() == known.toSet()) null else typedAccounts,
    )
}

/**
 * Correcting what the web says of an account: the two sentences on them, then their handle on each
 * network, each under the network's mark. Written into the shared catalogue, so every reader sees the
 * correction.
 */
@Composable
fun InfluencerEditSheet(
    biography: String?,
    accounts: List<InfluencerAccount>,
    onDismiss: () -> Unit,
    /** Answers null once saved, or the message to show when the save failed. */
    onSave: suspend (InfluencerCorrection) -> String?,
) {
    var text by remember { mutableStateOf(biography ?: "") }
    var handles by remember { mutableStateOf(accounts.reversed().associate { it.platform to it.handle }) }
    var error by remember { mutableStateOf<String?>(null) }
    val isTooLong = text.trim().length > LONGEST_BIOGRAPHY
    val correction = influencerCorrection(biography, accounts, text, handles)

    ShioriSheet(onDismiss) { dismiss ->
        SheetBar(
            L("Modifier"),
            leading = { ToolbarIconButton(L("Annuler"), "xmark") { dismiss() } },
            trailing = {
                AsyncToolbarButton(L("Enregistrer"), "checkmark", prominent = true, enabled = !isTooLong && !correction.isEmpty) {
                    val failure = onSave(correction)
                    if (failure != null) error = failure else dismiss()
                }
            },
        )
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            FormSection(L("Biographie"), footer = if (isTooLong) L("La biographie compte au plus 400 caractères.") else null) {
                PlainTextField(text, { text = it }, L("Biographie"), Modifier.padding(16.dp), singleLine = false, minLines = 3, maxLines = 8)
            }
            FormSection(L("Comptes")) {
                networks.forEach { platform ->
                    val logo = platform.logo ?: return@forEach
                    FormRow(divider = platform != networks.last()) {
                        Icon(painterResource(logo), null, Modifier.size(20.dp), tint = Shiori.colors.secondaryLabel)
                        Text(platform.label ?: "", style = Shiori.type.body, color = Shiori.colors.label)
                        PlainTextField(
                            handles[platform] ?: "",
                            { handles = handles + (platform to it) },
                            L("@pseudo"),
                            Modifier.weight(1f),
                            capitalization = KeyboardCapitalization.None,
                            textAlign = TextAlign.End,
                        )
                    }
                }
            }
        }
    }
    error?.let { ShioriAlert(L("Impossible d'enregistrer"), it, onDismiss = { error = null }) }
}

@Preview(showBackground = true)
@Composable
private fun InfluencerEditSheetPreview() = PreviewSurface {
    InfluencerEditSheet(InfluencerFixtures.page.biography, InfluencerFixtures.page.accounts, onDismiss = {}) { null }
}
