package com.polyforms.boukin.features.discover.components.organisms

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import com.polyforms.boukin.PreviewSurface
import com.polyforms.boukin.R
import com.polyforms.boukin.features.discover.components.pages.UnownedBookStore
import com.polyforms.boukin.shared.L
import com.polyforms.boukin.shared.components.styles.ActionButton
import com.polyforms.boukin.shared.components.styles.Boukin

/**
 * What the button that orders a book says: "Précommander" while it is to come, "Commander" once out,
 * then its store — Audible's or Amazon's logo, any other seller's name in the same words,
 * "Précommander Lizzie". Laid out by the button's own row. A long name shrinks the whole line rather
 * than push what stands beside the button off the edge.
 */
@Composable
fun StoreButtonLabel(
    seller: UnownedBookStore.Seller,
    style: TextStyle,
    isUpcoming: Boolean = true,
    /** The room a logo takes: both marks at the width Audible's takes at this height. */
    logo: DpSize = DpSize(26.dp, 16.dp),
    tint: ColorFilter? = null,
) {
    val mark = when (seller) {
        UnownedBookStore.Seller.Audible -> R.drawable.audible_logo
        UnownedBookStore.Seller.Amazon -> R.drawable.amazon_logo
        is UnownedBookStore.Seller.Named -> {
            BasicText(
                text = if (isUpcoming) L("Précommander %@", seller.name) else L("Commander %@", seller.name),
                style = style.copy(color = LocalContentColor.current),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                autoSize = TextAutoSize.StepBased(minFontSize = style.fontSize * 0.7f, maxFontSize = style.fontSize),
            )
            return
        }
    }
    Text(if (isUpcoming) L("Précommander") else L("Commander"), style = style, color = LocalContentColor.current, maxLines = 1)
    Image(painterResource(mark), null, Modifier.size(logo), colorFilter = tint)
}

@Preview(showBackground = true)
@Composable
private fun StoreButtonLabelPreview() = PreviewSurface(dark = true) {
    Column(Modifier.background(Color.Black).padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        val sellers = listOf(
            UnownedBookStore.Seller.Audible,
            UnownedBookStore.Seller.Amazon,
            UnownedBookStore.Seller.Named("Lizzie"),
            UnownedBookStore.Seller.Named("Au diable vauvert"),
        )
        for (seller in sellers) Row { ActionButton({}, height = 50.dp) { StoreButtonLabel(seller, Boukin.type.headline) } }
        Row { ActionButton({}, height = 50.dp) { StoreButtonLabel(UnownedBookStore.Seller.Named("Bragelonne"), Boukin.type.headline, isUpcoming = false) } }
    }
}
