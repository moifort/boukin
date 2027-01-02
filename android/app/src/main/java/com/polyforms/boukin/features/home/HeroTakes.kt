package com.polyforms.boukin.features.home

import androidx.compose.runtime.mutableStateMapOf
import com.polyforms.boukin.features.home.components.organisms.RecommendationTake
import com.polyforms.boukin.shared.WriteQueue
import com.polyforms.boukin.shared.components.molecules.ADD_MENU_FOLD_MS
import com.polyforms.boukin.shared.components.molecules.TakenState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Optional

/**
 * What the reader made of the hero's releases and recommendations from their "+ Ajouter", by page:
 * the button says the choice at once, once the menu has folded, and the call goes out behind it
 * without a ring; refused, the button goes back and shakes.
 */
class HeroTakes(private val scope: CoroutineScope = MainScope()) {
    /** The choices made here; an empty value is one taken back, over what the server says of the book. */
    private val states = mutableStateMapOf<String, Optional<TakenState>>()

    /** Bumped each time the server refused a choice. */
    val refusals = mutableStateMapOf<String, Int>()
    private val writes = WriteQueue(scope)

    /** The page's button: the choice made here, else what the server says. */
    fun state(id: String, server: TakenState?): TakenState? {
        val local = states[id] ?: return server
        return local.orElse(null)
    }

    /** A choice was made here and stands: the page is on its way out. */
    fun isTakenHere(id: String): Boolean = states[id]?.isPresent == true

    /** A page put forward anew after it had left: what was made of it then no longer stands. */
    fun forget(id: String) {
        if (!writes.isBusy(id)) states.remove(id)
    }

    /**
     * `choice` is what the menu chose, or null to take the last one back; `send` asks the server, and
     * says whether it took it.
     */
    fun take(id: String, choice: RecommendationTake?, send: suspend (RecommendationTake?) -> Boolean): Job {
        val before = states[id]
        val sent = writes.send(id, undoes = choice == null) { send(choice) }
        if (choice == null) states[id] = Optional.empty()
        return scope.launch {
            if (choice != null) {
                // Drawn while the menu folds back into the button, it went unseen.
                delay(ADD_MENU_FOLD_MS)
                states[id] = Optional.of(choice.taken)
            }
            if (!writes.isRefused(sent, id)) return@launch
            if (before == null) states.remove(id) else states[id] = before
            refusals[id] = (refusals[id] ?: 0) + 1
        }
    }
}
