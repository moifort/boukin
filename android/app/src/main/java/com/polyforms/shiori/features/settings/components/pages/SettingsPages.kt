package com.polyforms.shiori.features.settings.components.pages

import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.selection.toggleable
import androidx.compose.ui.platform.testTag
import com.polyforms.shiori.shared.components.styles.refusalShake
import com.polyforms.shiori.shared.markdown
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.polyforms.shiori.shared.platform.pageEndRoom
import androidx.compose.ui.graphics.graphicsLayer

import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.polyforms.shiori.features.import.ImportSource
import com.polyforms.shiori.features.settings.AlertKind
import com.polyforms.shiori.features.settings.ChangelogEntry
import com.polyforms.shiori.features.settings.LibraryExportState
import com.polyforms.shiori.features.settings.NotificationSettings
import com.polyforms.shiori.shared.NotificationAuthorization
import com.polyforms.shiori.shared.DateText
import com.polyforms.shiori.shared.FeedbackKind
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.atoms.WorkingRing
import com.polyforms.shiori.shared.components.atoms.WorkingAccessory
import com.polyforms.shiori.shared.account.AccountAvatar
import com.polyforms.shiori.shared.components.atoms.AccountAvatarView
import com.polyforms.shiori.shared.components.atoms.PremiumAvatar
import com.polyforms.shiori.shared.components.atoms.PremiumBadge
import com.polyforms.shiori.shared.components.atoms.PremiumGold
import com.polyforms.shiori.shared.components.atoms.PremiumMark
import androidx.compose.foundation.layout.offset
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import com.polyforms.shiori.shared.components.atoms.ToolbarIconButton
import com.polyforms.shiori.shared.components.molecules.FailureState
import com.polyforms.shiori.shared.components.molecules.LabeledInfoRow
import com.polyforms.shiori.features.settings.components.organisms.AppearanceRow
import com.polyforms.shiori.shared.components.AppAppearance
import com.polyforms.shiori.shared.components.LocalAppAppearance
import com.polyforms.shiori.shared.components.LocalCoverGridSize
import com.polyforms.shiori.shared.components.organisms.AvatarPickerSheet
import com.polyforms.shiori.shared.components.styles.FormRow
import com.polyforms.shiori.shared.components.styles.FormSection
import com.polyforms.shiori.shared.components.styles.PlainTextField
import com.polyforms.shiori.shared.components.styles.SegmentedControl
import com.polyforms.shiori.shared.components.styles.Shiori
import com.polyforms.shiori.shared.components.styles.ShioriSwitch
import com.polyforms.shiori.shared.components.styles.Symbol
import com.polyforms.shiori.shared.components.styles.plainClickable
import com.polyforms.shiori.shared.platform.ConfirmationChoice
import com.polyforms.shiori.shared.platform.ConfirmationSheet
import com.polyforms.shiori.shared.platform.SheetBar
import com.polyforms.shiori.shared.platform.ShioriSheet
import kotlinx.coroutines.delay
import androidx.compose.ui.tooling.preview.Preview
import com.polyforms.shiori.DebugFixtures
import com.polyforms.shiori.PreviewSurface

@Composable
private fun SettingsColumn(content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(top = 64.dp, bottom = pageEndRoom()), verticalArrangement = Arrangement.spacedBy(24.dp)) { content() }
}

/**
 * A settings line: a grey badge holding a glyph (or a service's logo) in the text's colour, a title
 * and a line under it. The subscription's row ([isGold]) wears the badge in Premium gold and the
 * glyph in its ink, the same pair as `PremiumBadge`, the one coloured mark of the app.
 */
@Composable
fun SettingsRow(
    icon: String,
    title: String,
    subtitle: String?,
    divider: Boolean = true,
    logo: Int? = null,
    isGold: Boolean = false,
    /** Out of reach for now: the icon and the title fade, while the subtitle, which says why, reads as on any other row. */
    isUnavailable: Boolean = false,
    /** What stands at the row's end, in place of the chevron of a row that opens a page. */
    trailing: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)?,
) {
    val colors = Shiori.colors
    val ink = if (isUnavailable) colors.tertiaryLabel else colors.label
    FormRow(divider = divider, onClick = onClick) {
        val badge = if (isGold) Modifier.background(PremiumGold.gradient, RoundedCornerShape(6.dp)) else Modifier.background(colors.tertiaryFill, RoundedCornerShape(6.dp))
        // The badge stays level with the top of a subtitle that wraps, not with the middle of the row.
        val level = if (subtitle != null) Modifier.align(Alignment.Top).padding(top = 12.dp) else Modifier
        Box(level.size(28.dp).then(badge), contentAlignment = Alignment.Center) {
            // Monochrome like every icon, the glyph in the text's colour, but for the subscription's gold.
            if (logo != null) {
                Icon(painterResource(logo), null, Modifier.size(17.dp), tint = ink)
            } else {
                Icon(Symbol(icon), null, Modifier.size(14.dp), tint = if (isGold) PremiumGold.ink else ink)
            }
        }
        Column(Modifier.weight(1f).padding(start = 14.dp, top = 6.dp, bottom = 6.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = Shiori.type.body, color = ink)
            subtitle?.let { Text(it, style = Shiori.type.footnote, color = colors.secondaryLabel) }
        }
        if (trailing != null) trailing() else Icon(Symbol("chevron.right"), null, Modifier.size(12.dp), tint = colors.tertiaryLabel)
    }
}

/**
 * The reader's face and name, and, once the store says so, that they are Premium: a gold ring and
 * a gold badge, the one coloured mark of the app, so a subscriber never has to guess.
 */
@Composable
private fun ProfileRow(firstName: String?, avatar: AccountAvatar, subtitle: String?, isPremium: Boolean, onClick: () -> Unit) {
    val colors = Shiori.colors
    FormRow(onClick = onClick) {
        PremiumAvatar(avatar, firstName, isPremium, size = 40.dp)
        Column(Modifier.weight(1f).padding(start = 14.dp, top = 6.dp, bottom = 6.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(firstName?.takeIf { it.isNotEmpty() } ?: L("Profil"), style = Shiori.type.body, color = colors.label)
                AnimatedVisibility(isPremium, enter = fadeIn() + scaleIn(initialScale = 0.6f), exit = fadeOut() + scaleOut(targetScale = 0.6f)) {
                    PremiumBadge()
                }
            }
            subtitle?.let { Text(it, style = Shiori.type.footnote, color = colors.secondaryLabel) }
        }
        Icon(Symbol("chevron.right"), null, Modifier.size(12.dp), tint = colors.tertiaryLabel)
    }
}

enum class SettingsDestination { PROFILE, NOTIFICATIONS, GRID_SIZE, CHANGELOG }

sealed interface SettingsHomeAction {
    data class Open(val destination: SettingsDestination) : SettingsHomeAction
    data class SetAudibleOnly(val enabled: Boolean) : SettingsHomeAction
    data class SetAppearance(val appearance: AppAppearance) : SettingsHomeAction
    data object ShowFeedback : SettingsHomeAction
    data class OpenSource(val source: ImportSource) : SettingsHomeAction
    data object OpenGoodreads : SettingsHomeAction
    data object ExportLibrary : SettingsHomeAction
}

/**
 * The settings: profile (the subscription lives on its page), notifications, Audible as the only
 * proof a recording is out, the app's appearance, the size of the grids of covers, the sources, the reader's data, the version, a word to us.
 */
@Composable
fun SettingsHomePage(
    firstName: String?,
    avatar: AccountAvatar,
    profileSubtitle: String?,
    isPremium: Boolean?,
    /** Whether Android lets notifications through: refused, or never asked. */
    notifications: NotificationAuthorization,
    /** Whether a recording is said out only once Audible sells it. */
    audibleOnly: Boolean,
    export: LibraryExportState,
    appVersion: String,
    buildNumber: String,
    /** Shakes the Audible row each time the server turned its choice down. */
    audibleOnlyRefusals: Int = 0,
    /** The phone's own appearance, or the one the reader gave the app. */
    appearance: AppAppearance = LocalAppAppearance.current,
    onAction: (SettingsHomeAction) -> Unit,
) {
    SettingsColumn {
        FormSection {
            ProfileRow(firstName, avatar, profileSubtitle, isPremium == true) { onAction(SettingsHomeAction.Open(SettingsDestination.PROFILE)) }
            SettingsRow(
                if (notifications == NotificationAuthorization.AUTHORIZED) "bell.badge.fill" else "bell.slash.fill",
                L("Notifications"),
                when (notifications) {
                    NotificationAuthorization.DENIED -> L("Désactivées dans les réglages du téléphone")
                    NotificationAuthorization.NOT_DETERMINED -> L("Pas encore activées sur ce téléphone")
                    NotificationAuthorization.AUTHORIZED -> L("Prochaine sortie et nouvelle disponibilité")
                },
            ) { onAction(SettingsHomeAction.Open(SettingsDestination.NOTIFICATIONS)) }
            // The whole row is the switch, as TalkBack reads it.
            Box(
                Modifier
                    .refusalShake(audibleOnlyRefusals)
                    .testTag("settings-audible-only")
                    .toggleable(audibleOnly, role = Role.Switch) { onAction(SettingsHomeAction.SetAudibleOnly(it)) },
            ) {
                SettingsRow(
                    "headphones",
                    L("Audible uniquement"),
                    L("Pour les livres audio disponibles"),
                    trailing = { ShioriSwitch(audibleOnly, null) },
                    onClick = null,
                )
            }
            AppearanceRow(appearance) { onAction(SettingsHomeAction.SetAppearance(it)) }
            Box(Modifier.testTag("settings-grid-size")) {
                SettingsRow("square.grid.2x2.fill", L("Taille des grilles"), LocalCoverGridSize.current.label, divider = false) {
                    onAction(SettingsHomeAction.Open(SettingsDestination.GRID_SIZE))
                }
            }
        }
        FormSection(L("Sources")) {
            ImportSource.entries.forEach { source ->
                SettingsRow("", source.label, source.subtitle, logo = source.logo) { onAction(SettingsHomeAction.OpenSource(source)) }
            }
            // A file, not a connection: its own row after the two Amazon ones.
            SettingsRow("", "Goodreads", L("Import d'un fichier d'export"), divider = false, logo = com.polyforms.shiori.R.drawable.logo_goodreads) { onAction(SettingsHomeAction.OpenGoodreads) }
        }
        FormSection(
            L("Vos données"),
            footer = if (export == LibraryExportState.FAILED) L("Le fichier n'a pas pu être préparé. Réessayez.") else null,
            footerIsError = true,
        ) {
            // One tap, no option: the file is prepared, then the share sheet opens. With nothing to
            // export, the row only says what to do first; at work, it keeps its colours and ignores taps.
            SettingsRow(
                "square.and.arrow.up",
                L("Exporter ma bibliothèque"),
                when (export) {
                    LibraryExportState.READY, LibraryExportState.FAILED -> L("Fichier CSV, pour tableur ou autre app")
                    LibraryExportState.EMPTY -> L("Ajoutez un premier livre pour l'exporter")
                    LibraryExportState.PREPARING -> L("Préparation du fichier…")
                },
                divider = false,
                isUnavailable = export == LibraryExportState.EMPTY,
                trailing = { WorkingAccessory(export == LibraryExportState.PREPARING) },
                onClick = if (export == LibraryExportState.EMPTY || export == LibraryExportState.PREPARING) null else ({ onAction(SettingsHomeAction.ExportLibrary) }),
            )
        }
        FormSection(L("Application")) {
            SettingsRow("doc.text.fill", L("Version et nouveautés"), "v$appVersion ($buildNumber)") { onAction(SettingsHomeAction.Open(SettingsDestination.CHANGELOG)) }
            SettingsRow("envelope.fill", L("Nous écrire"), L("Signaler un problème ou proposer une idée")) { onAction(SettingsHomeAction.ShowFeedback) }
            // Amazon's own wording, which its Associates programme requires wherever tagged links
            // are shown: never reworded.
            SettingsRow(
                "cart.fill",
                L("Partenaire Amazon"),
                L("En tant que Partenaire Amazon, je réalise un bénéfice sur les achats remplissant les conditions requises."),
                divider = false,
                trailing = {},
                onClick = null,
            )
        }
    }
}

sealed interface ProfileSettingsAction {
    data class ChangeAvatar(val avatar: AccountAvatar) : ProfileSettingsAction
    data object ShowPremium : ProfileSettingsAction
    data object SignOut : ProfileSettingsAction
    data object DeleteAccount : ProfileSettingsAction
}

/** The account: the face, the subscription, the name, the identifier, signing out and deleting it. */
@Composable
fun ProfileSettingsPage(
    firstName: String?,
    avatar: AccountAvatar,
    isSavingAvatar: Boolean,
    /** Null until the store answered. */
    isPremium: Boolean?,
    displayName: String?,
    shortUid: String,
    isDeletingAccount: Boolean,
    errorMessage: String?,
    onAction: (ProfileSettingsAction) -> Unit,
) {
    val colors = Shiori.colors
    var picking by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var showsUid by remember { mutableStateOf(false) }
    val name = listOfNotNull(displayName, firstName).firstOrNull { it.isNotEmpty() }
    SettingsColumn {
        Column(
            Modifier.fillMaxWidth().padding(vertical = 8.dp).plainClickable(enabled = !isSavingAvatar) { picking = true },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(contentAlignment = Alignment.Center) {
                AccountAvatarView(avatar, firstName, 96.dp, Modifier.graphicsLayer { alpha = if (isSavingAvatar) 0.5f else 1f })
                if (isSavingAvatar) WorkingRing(size = 28.dp)
                // Premium, said on the face as the settings row says it.
                androidx.compose.animation.AnimatedVisibility(
                    isPremium == true,
                    Modifier.align(Alignment.BottomEnd).offset(2.dp, 2.dp),
                    enter = fadeIn() + scaleIn(initialScale = 0.6f),
                    exit = fadeOut() + scaleOut(targetScale = 0.6f),
                ) {
                    PremiumMark()
                }
            }
            Text(L("Modifier"), style = Shiori.type.subheadline.copy(fontWeight = FontWeight.SemiBold), color = colors.accent)
        }
        FormSection(L("Abonnement")) {
            // What Premium brings, whatever the state: no trial to promise, the subscription is
            // required to get past the wall.
            SettingsRow(
                "sparkles",
                if (isPremium == true) L("Boukin Premium") else L("Découvrir Premium"),
                L("Import IA illimité"),
                divider = false,
                isGold = true,
            ) { onAction(ProfileSettingsAction.ShowPremium) }
        }
        FormSection(L("Compte")) {
            name?.let { LabeledInfoRow(L("Nom"), it, "person.fill") }
            if (showsUid) {
                LabeledInfoRow(L("Identifiant"), shortUid, "key.fill")
            } else {
                FormRow(divider = false, onClick = { showsUid = true }) {
                    Icon(Symbol("key.fill"), null, Modifier.size(18.dp), tint = colors.accent)
                    Text(L("Afficher l'identifiant"), style = Shiori.type.body, color = colors.accent, modifier = Modifier.padding(start = 12.dp))
                }
            }
        }
        FormSection(footer = errorMessage) {
            FormRow(onClick = { onAction(ProfileSettingsAction.SignOut) }) {
                Icon(Symbol("rectangle.portrait.and.arrow.right"), null, Modifier.size(18.dp), tint = colors.red)
                Text(L("Se déconnecter"), style = Shiori.type.body, color = colors.red, modifier = Modifier.padding(start = 12.dp))
            }
            FormRow(divider = false, onClick = if (isDeletingAccount) null else ({ confirmDelete = true })) {
                Icon(Symbol("trash"), null, Modifier.size(18.dp), tint = colors.red)
                Text(L("Supprimer mon compte"), style = Shiori.type.body, color = colors.red, modifier = Modifier.padding(start = 12.dp).weight(1f))
                WorkingAccessory(isDeletingAccount)
            }
        }
    }
    if (picking) AvatarPickerSheet(avatar, firstName, { picking = false }) { onAction(ProfileSettingsAction.ChangeAvatar(it)) }
    if (confirmDelete) {
        ConfirmationSheet(
            L("Supprimer définitivement le compte ?"),
            listOf(ConfirmationChoice(L("Supprimer mon compte"), destructive = true) { onAction(ProfileSettingsAction.DeleteAccount) }),
            L("Votre bibliothèque, vos notes et vos séries seront effacées sans possibilité de récupération. Un abonnement Premium éventuel n'est pas résilié et reste à annuler dans Google Play."),
        ) { confirmDelete = false }
    }
}

sealed interface NotificationSettingsAction {
    data class Set(val kind: AlertKind, val enabled: Boolean) : NotificationSettingsAction
    data class SilenceAll(val silenced: Boolean) : NotificationSettingsAction
    /** Android never asked: its prompt, from the page's own button. */
    data object Allow : NotificationSettingsAction
    data object OpenSystemSettings : NotificationSettingsAction
}

/** What Android withholds, said first, with the one way to change it. */
@Composable
private fun PermissionSection(title: String, message: String, button: String, onClick: () -> Unit) {
    val colors = Shiori.colors
    FormSection {
        FormRow {
            Icon(Symbol("bell.slash.fill"), null, Modifier.size(20.dp), tint = colors.red)
            Column(Modifier.padding(start = 12.dp, top = 6.dp, bottom = 6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = Shiori.type.headline, color = colors.label)
                Text(message, style = Shiori.type.subheadline, color = colors.secondaryLabel)
            }
        }
        FormRow(divider = false, onClick = onClick) {
            Text(button, style = Shiori.type.body, color = colors.accent)
        }
    }
}

/**
 * The alerts to receive, each switched on or off, and a way to silence them all. When Android lets
 * nothing through, the page says so first: never asked, its button brings up the prompt; refused, it
 * leads to the phone's settings. Either way the switches stay in sight, greyed.
 */
@Composable
fun NotificationSettingsPage(
    settings: NotificationSettings?,
    permission: NotificationAuthorization,
    errorMessage: String?,
    saving: Boolean,
    onAction: (NotificationSettingsAction) -> Unit,
) {
    val colors = Shiori.colors
    val withheld = permission != NotificationAuthorization.AUTHORIZED
    Box(Modifier.fillMaxSize()) {
        SettingsColumn {
            when (permission) {
                NotificationAuthorization.AUTHORIZED -> Unit
                NotificationAuthorization.NOT_DETERMINED -> PermissionSection(
                    L("Notifications pas encore activées"),
                    L("Ce téléphone n'autorise pas encore les notifications : aucune de ces alertes ne peut arriver."),
                    L("Activer les notifications"),
                ) { onAction(NotificationSettingsAction.Allow) }
                NotificationAuthorization.DENIED -> PermissionSection(
                    L("Notifications désactivées"),
                    L("Boukin n'est pas autorisé à vous prévenir. Activez ses notifications dans les réglages du téléphone pour recevoir ces alertes."),
                    L("Ouvrir les réglages du téléphone"),
                ) { onAction(NotificationSettingsAction.OpenSystemSettings) }
            }
            if (settings != null) {
                FormSection(L("Me prévenir"), modifier = Modifier.graphicsLayer { alpha = if (withheld) 0.5f else 1f }) {
                    val kinds = listOf(AlertKind.DIGEST, AlertKind.TRANSLATION, AlertKind.DISCOVERIES, AlertKind.RECOMMENDATION, AlertKind.INVITATION)
                    kinds.forEachIndexed { index, kind ->
                        FormRow(divider = index < kinds.lastIndex) {
                            Icon(Symbol(kind.symbol), null, Modifier.size(18.dp), tint = colors.accent)
                            Text(kind.title, style = Shiori.type.body, color = colors.label, modifier = Modifier.weight(1f).padding(start = 12.dp))
                            ShioriSwitch(kind in settings.enabled, { onAction(NotificationSettingsAction.Set(kind, it)) }, enabled = !withheld && !saving)
                        }
                    }
                }
                FormSection(modifier = Modifier.graphicsLayer { alpha = if (withheld) 0.5f else 1f }) {
                    FormRow(divider = false) {
                        Icon(Symbol("bell.slash"), null, Modifier.size(18.dp), tint = colors.accent)
                        Text(L("Tout désactiver"), style = Shiori.type.body, color = colors.label, modifier = Modifier.weight(1f).padding(start = 12.dp))
                        ShioriSwitch(settings.enabled.isEmpty(), { onAction(NotificationSettingsAction.SilenceAll(it)) }, enabled = !withheld && !saving)
                    }
                }
            }
        }
        if (settings == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                if (errorMessage != null) {
                    Text(errorMessage, style = Shiori.type.body, color = colors.secondaryLabel, textAlign = TextAlign.Center, modifier = Modifier.padding(horizontal = 40.dp))
                } else {
                    CircularProgressIndicator()
                }
            }
        }
    }
}

/** The versions and what each brought, the coming one first. */
@Composable
fun ChangelogPage(entries: List<ChangelogEntry>, isLoading: Boolean, errorMessage: String?, onRefresh: suspend () -> Unit) {
    val colors = Shiori.colors
    when {
        isLoading && entries.isEmpty() -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        errorMessage != null && entries.isEmpty() -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            FailureState(L("Notes de version indisponibles"), errorMessage, retry = onRefresh)
        }
        // Laid out as a rendered markdown document: a heading per version, its date beside it, its
        // notes a tight bulleted list.
        else -> SettingsColumn {
            entries.forEach { entry ->
                Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        Modifier.semantics(mergeDescendants = true) { heading() },
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.Bottom,
                    ) {
                        Text(entry.version, style = Shiori.type.title3.copy(fontWeight = FontWeight.SemiBold), color = colors.label, modifier = Modifier.alignByBaseline())
                        Text(entry.date?.let { DateText.dayMonthShortYear(DateText.local(it)) } ?: L("À venir"), style = Shiori.type.subheadline, color = colors.secondaryLabel, modifier = Modifier.alignByBaseline())
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        entry.notes.forEach { note ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("•", style = Shiori.type.subheadline, color = colors.secondaryLabel, modifier = Modifier.alignByBaseline().clearAndSetSemantics {})
                                // A note's inline markdown (bold) rendered.
                                Text(markdown(note), style = Shiori.type.subheadline, color = colors.label, modifier = Modifier.alignByBaseline())
                            }
                        }
                    }
                }
            }
        }
    }
}

/** "Nous écrire": a problem or an idea, sent with nothing but the account's id. */
@Composable
fun FeedbackSheet(onDismiss: () -> Unit, onSend: (FeedbackKind, String) -> Unit) {
    var kind by remember { mutableStateOf(FeedbackKind.BUG) }
    var message by remember { mutableStateOf("") }
    var sent by remember { mutableStateOf(false) }
    val colors = Shiori.colors
    ShioriSheet(onDismiss) { dismiss ->
        LaunchedEffect(sent) {
            if (!sent) return@LaunchedEffect
            delay(2000)
            dismiss()
        }
        SheetBar(
            L("Nous écrire"),
            leading = { ToolbarIconButton(if (sent) L("Terminé") else L("Annuler"), "xmark") { dismiss() } },
            trailing = {
                if (!sent) {
                    ToolbarIconButton(L("Envoyer"), "paperplane.fill", prominent = true, enabled = message.isNotBlank()) {
                        onSend(kind, message.trim())
                        sent = true
                    }
                }
            },
        )
        AnimatedContent(sent, label = "feedback") { done ->
            if (done) {
                Column(Modifier.fillMaxWidth().padding(horizontal = 40.dp, vertical = 48.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Icon(Symbol("checkmark.circle.fill"), null, Modifier.size(76.dp), tint = colors.green)
                    Text(L("Message envoyé"), style = Shiori.type.title3.copy(fontWeight = FontWeight.SemiBold), color = colors.label)
                    Text(L("Merci, votre message nous aide à améliorer l'application."), style = Shiori.type.subheadline, color = colors.secondaryLabel, textAlign = TextAlign.Center)
                }
            } else {
                Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    SegmentedControl(FeedbackKind.entries, kind, { if (it == FeedbackKind.BUG) L("Problème") else L("Suggestion") }, { kind = it }, Modifier.padding(horizontal = 16.dp))
                    FormSection {
                        PlainTextField(
                            message,
                            { message = it },
                            if (kind == FeedbackKind.BUG) L("Décrivez ce que vous faisiez et ce qui s'est passé.") else L("Dites-nous ce qui manque ou ce qui gagnerait à changer."),
                            Modifier.padding(16.dp),
                            singleLine = false,
                            minLines = 5,
                            maxLines = 12,
                        )
                    }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun SettingsPagesPreview() = PreviewSurface {
    SettingsHomePage("Camille", AccountAvatar.Initials, "camille@example.com", isPremium = false, NotificationAuthorization.AUTHORIZED, audibleOnly = false, LibraryExportState.READY, appVersion = "1.2", buildNumber = "412") {}
}

@Preview(showBackground = true)
@Composable
private fun SettingsNothingToExportPreview() = PreviewSurface {
    SettingsHomePage("Camille", AccountAvatar.Initials, null, isPremium = true, NotificationAuthorization.NOT_DETERMINED, audibleOnly = true, LibraryExportState.EMPTY, appVersion = "1.2", buildNumber = "412") {}
}

@Preview(showBackground = true)
@Composable
private fun SettingsExportFailedPreview() = PreviewSurface {
    SettingsHomePage("Camille", AccountAvatar.Initials, null, isPremium = false, NotificationAuthorization.DENIED, audibleOnly = false, LibraryExportState.FAILED, appVersion = "1.2", buildNumber = "412") {}
}

@Preview(showBackground = true)
@Composable
private fun NotificationsNeverAskedPreview() = PreviewSurface {
    NotificationSettingsPage(NotificationSettings(AlertKind.entries.toSet(), 0), NotificationAuthorization.NOT_DETERMINED, null, false) {}
}
