package com.polyforms.shiori.features.influencers

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.shiori.features.authors.PortraitChoice
import com.polyforms.shiori.shared.ApiError
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.isCancellation
import com.polyforms.shiori.shared.reportError

/** An influencer's page: the reader's books they recommended, loaded by the name a recommendation gives them. */
class InfluencerViewModel(val name: String, private val client: InfluencersClient) {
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

    suspend fun load() {
        isLoading = true
        try {
            page = client.page(name)
            errorMessage = null
        } catch (error: Exception) {
            if (isCancellation(error)) return
            // Over the page on screen, a failed refresh says nothing.
            if (page == null) errorMessage = reportError(error) else reportError(error)
        } finally {
            isLoading = false
        }
    }

    /** Looks up an account the page found awaiting it: the books stay on screen while the AI searches. */
    suspend fun buildCatalogueIfAwaiting() {
        if (page?.isAwaitingCatalogue != true || isCataloguing) return
        isCataloguing = true
        try {
            // The server read the heart before the search: one given or taken back since is the page's.
            client.catalogue(name)?.let { page = it.copy(favorite = isFavorite) }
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

/** The Library's list of influencers, in the order the pills chose. */
class InfluencerListViewModel(private val client: InfluencersClient, order: InfluencerListOrder = InfluencerListOrder.RECENT) {
    var influencers by mutableStateOf<List<FollowedInfluencer>>(emptyList())
        private set
    var order by mutableStateOf(order)
        private set
    var isLoading by mutableStateOf(true)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set

    suspend fun load() {
        isLoading = true
        val asked = order
        try {
            val fresh = client.list(asked)
            // A pill tapped meanwhile wins: its own load draws its rows.
            if (asked != order) return
            influencers = fresh
            errorMessage = null
        } catch (error: Exception) {
            if (isCancellation(error)) return
            if (influencers.isEmpty()) errorMessage = reportError(error) else reportError(error)
        } finally {
            if (asked == order) isLoading = false
        }
    }

    suspend fun show(order: InfluencerListOrder) {
        if (order == this.order) return
        this.order = order
        load()
    }
}
