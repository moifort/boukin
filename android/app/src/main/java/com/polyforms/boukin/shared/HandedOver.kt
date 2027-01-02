package com.polyforms.boukin.shared

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow

/**
 * Takes what arrived from outside the app — a tapped alert, a shared page — each value once. The
 * flow replays its last value so one that came before the signed-in screen waits for it; forgotten
 * once taken, it is not handed again to the screen the next rotation or sign-in builds.
 */
@OptIn(ExperimentalCoroutinesApi::class)
suspend fun <T> MutableSharedFlow<T>.collectOnce(take: suspend (T) -> Unit): Nothing = collect {
    resetReplayCache()
    take(it)
}
