package com.polyforms.shiori.shared.platform

import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId

/**
 * Hands every `testTag` beneath to Android as a view identifier, which the end-to-end flows tap.
 * It stops at the window: the activity, a sheet and a full-screen cover each say it at their root.
 */
@OptIn(ExperimentalComposeUiApi::class)
fun Modifier.tagsAreIdentifiers(): Modifier = semantics { testTagsAsResourceId = true }
