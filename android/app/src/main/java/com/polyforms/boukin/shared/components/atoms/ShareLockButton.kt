package com.polyforms.boukin.shared.components.atoms

import androidx.compose.animation.Crossfade
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.shared.DiscoveryTip
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.Boukin
import com.polyforms.boukin.shared.components.styles.Symbol
import com.polyforms.boukin.shared.components.styles.plainClickable
import com.polyforms.boukin.shared.discoveryTipTarget

/**
 * The lock of a book about to be added: closed and filled, the book is not shared with friends from
 * the moment it lands. One symbol for both states, only its fill changes. Used by every list a
 * library comes in through. [showsTip]: the one lock of the list the "Ne pas partager" bubble points
 * at. The iOS `ShareLockButton`.
 */
@Composable
fun ShareLockButton(isHidden: Boolean, modifier: Modifier = Modifier, showsTip: Boolean = false, action: () -> Unit) {
    val colors = Boukin.colors
    val label = L("Ne pas partager")
    Crossfade(
        isHidden,
        // The others measure nothing.
        modifier
            .then(if (showsTip) Modifier.discoveryTipTarget(listOf(DiscoveryTip.HIDE_IMPORTED)) else Modifier)
            .plainClickable(onClick = action)
            .semantics(mergeDescendants = true) {
                contentDescription = label
                selected = isHidden
            }
            .size(28.dp)
            .padding(3.dp),
        label = "lock",
    ) { closed ->
        Icon(Symbol(if (closed) "lock.fill" else "lock"), null, Modifier.size(22.dp), tint = if (closed) colors.label else colors.secondaryLabel)
    }
}

@Preview(showBackground = true)
@Composable
private fun ShareLockButtonPreview() = PreviewSurface {
    Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
        ShareLockButton(isHidden = false) {}
        ShareLockButton(isHidden = true) {}
    }
}
