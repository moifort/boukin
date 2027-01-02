package com.polyforms.boukin

import androidx.compose.runtime.Composable
import com.polyforms.boukin.features.auth.AuthRoot

/** The app: the update gate, the sign-in, the onboarding, then the tabs. */
@Composable
fun BoukinRoot() = AuthRoot()
