package com.polyforms.shiori.features.influencers

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.authors.AuthorListOrder
import com.polyforms.shiori.features.authors.PersonListViewModel
import com.polyforms.shiori.features.authors.PortraitChoice
import com.polyforms.shiori.shared.ApiError
import com.polyforms.shiori.shared.CursorPage
import com.polyforms.shiori.shared.DataChanges
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError
import kotlinx.coroutines.CoroutineScope

/** An influencer's page: the reader's books they recommended, loaded by the name a recommendation gives them. */
class InfluencerViewModel(
    val name: String,
    private val client: InfluencersClient,
    /** Where a face the first lookup found is announced. */
    private val announcePortrait: (String?) -> Unit = DataChanges::portraitFound,
) {
    var page by mutableStateOf<InfluencerPage?>(null)
        private set
    var isLoading by mutableStateOf(true)
        private set

    /** The AI is looking them up on the web: the pill says so. */
    var isCataloguing by mutableStateOf(false)
        private set
    var errorMessage by mutableStateOf<String?>(null)

    /** The pictures the portrait picker offers: null while they are sought. */
    var portraitChoices by mutableStateOf<List<PortraitChoice>?>(null)
        private set
    var portraitChoicesFailed by mutableStateOf<String?>(null)
        private set

    val isFavorite: Boolean get() = page?.favorite ?: false

    /** Marks the latest load: an earlier one never lands over it. */
    private var generation = 0

    suspend fun load() {
        generation += 1
        val requested = generation
        isLoading = true
        try {
            val fresh = client.page(name)
            if (requested != generation) return
            page = fresh
            errorMessage = null
        } catch (error: Exception) {
            if (isCancellation(error) || requested != generation) return
            // Over the page on screen, a failed refresh says nothing.
            if (page == null) errorMessage = reportError(error) else reportError(error)
        } finally {
            if (requested == generation) isLoading = false
        }
    }

    /** Looks up an account the page found awaiting it: the books stay on screen while the AI searches. */
    suspend fun buildCatalogueIfAwaiting() {
        if (page?.isAwaitingCatalogue != true || isCataloguing) return
        isCataloguing = true
        try {
            // The server read the heart before the search: one given or taken back since is the page's.
            val built = client.catalogue(name) ?: return
            page = built.copy(favorite = isFavorite)
            announcePortrait(built.avatarURL)
        } catch (error: Exception) {
            if (!isCancellation(error)) reportError(error)
        } finally {
            isCataloguing = false
        }
    }

    /** Hearts the account, or takes the heart back: drawn at once, put back if the server refused. */
    suspend fun toggleFavorite() {
        val current = page ?: return
        val wanted = !current.favorite
        page = current.copy(favorite = wanted)
        try {
            val kept = client.setFavorite(name, wanted)
            page = page?.copy(favorite = kept)
        } catch (error: Exception) {
            page = page?.copy(favorite = !wanted)
            if (!isCancellation(error)) errorMessage = reportError(error)
        }
    }

    /** The account corrected from the edit form or the portrait picker. Answers the message to show, or null once saved. */
    suspend fun correct(correction: InfluencerCorrection): String? = try {
        client.correct(name, correction)?.let { page = it }
        null
    } catch (error: ApiError) {
        // The link to a page, pasted for its photo: the reader's slip, nothing for Sentry.
        if (error.domainCode == "PORTRAIT_NOT_AN_IMAGE") {
            L("Cette adresse mène à une page, pas à une image. Ouvrez la photo seule, puis copiez son adresse.")
        } else {
            reportError(error)
        }
    } catch (error: Exception) {
        reportError(error)
    }

    /** The pictures the portrait picker offers, sought when it opens. */
    suspend fun loadPortraitChoices() {
        portraitChoices = null
        portraitChoicesFailed = null
        try {
            portraitChoices = client.portraitChoices(name)
        } catch (error: Exception) {
            if (!isCancellation(error)) portraitChoicesFailed = reportError(error)
        }
    }
}

/**
 * The Library's list of influencers, on the view model the authors and the narrators share. The
 * server answers every account at once, each with its heart: "Préférés" keeps the hearted ones, the
 * one met last first.
 */
fun influencerListViewModel(
    client: InfluencersClient,
    scope: CoroutineScope,
    order: AuthorListOrder = AuthorListOrder.RECENT,
    caching: Boolean = true,
) = PersonListViewModel("influencers", FollowedInfluencer.serializer(), scope, caching, order) { _, _, asked ->
    val everyone = client.list(asked)
    val kept = if (asked == AuthorListOrder.LOVED) everyone.filter { it.favorite } else everyone
    CursorPage(kept, hasMore = false, endCursor = kept.lastOrNull()?.id)
}
