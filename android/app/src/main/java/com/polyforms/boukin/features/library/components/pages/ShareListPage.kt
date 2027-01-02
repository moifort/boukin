package com.polyforms.boukin.features.library.components.pages

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.DebugFixtures
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.features.library.ShareList
import com.polyforms.boukin.features.library.ShareMessage
import com.polyforms.boukin.features.library.components.organisms.ShareMessageCard
import com.polyforms.boukin.features.library.emptyTitle
import com.polyforms.boukin.features.library.symbol
import com.polyforms.boukin.features.library.title
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.molecules.EmptyState
import com.polyforms.boukin.shared.components.molecules.FailureState
import com.polyforms.boukin.shared.components.styles.ActionButton
import com.polyforms.boukin.shared.components.styles.ActionLabel
import com.polyforms.boukin.shared.components.styles.ActionSize
import com.polyforms.boukin.shared.components.styles.Boukin
import kotlinx.coroutines.launch

/** Everything the share sheet can ask for. */
enum class ShareListAction { SHARE, RETRY }

/** The share sheet of one list: its name, its message as the friend gets it, and one button. */
@Composable
fun ShareListPage(
    list: ShareList,
    /** Null while it is read. */
    message: ShareMessage?,
    modifier: Modifier = Modifier,
    /** The list could not be read. */
    failed: Boolean = false,
    onAction: suspend (ShareListAction) -> Unit,
) {
    val scope = rememberCoroutineScope()
    Column(modifier.padding(top = 28.dp, bottom = 8.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(
            list.title,
            Modifier.padding(horizontal = 20.dp).semantics { heading() },
            style = Boukin.type.headline,
            color = Boukin.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Crossfade(message to failed, Modifier.weight(1f).fillMaxWidth(), tween(250), label = "shareList") { (written, hasFailed) ->
            when {
                written != null && !written.isEmpty -> Column(Modifier.fillMaxSize().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    ShareMessageCard(written, Modifier.weight(1f))
                    ActionButton({ scope.launch { onAction(ShareListAction.SHARE) } }, Modifier.fillMaxWidth().testTag("share-list-send"), size = ActionSize.LARGE, spansWidth = true) {
                        ActionLabel(L("Partager"), null, ActionSize.LARGE.side)
                    }
                }
                else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    when {
                        written != null -> EmptyState(list.symbol, list.emptyTitle, L("Rien à partager pour l'instant."))
                        hasFailed -> FailureState(L("Partage impossible"), L("La liste n'a pas pu être lue. Réessayez dans un instant.")) { onAction(ShareListAction.RETRY) }
                        else -> CircularProgressIndicator()
                    }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun ShareListPagePreview() = PreviewSurface {
    ShareListPage(ShareList.LOVED, ShareMessage.loved(DebugFixtures.reading, emptyList()), Modifier.height(560.dp)) {}
}

@Preview(showBackground = true)
@Composable
private fun ShareListPageFailurePreview() = PreviewSurface {
    ShareListPage(ShareList.WISHLIST, null, Modifier.height(560.dp), failed = true) {}
}
