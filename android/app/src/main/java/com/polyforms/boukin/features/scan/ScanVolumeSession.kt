package com.polyforms.boukin.features.scan

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.polyforms.boukin.features.book.BookDraft
import com.polyforms.boukin.features.discover.DiscoverClient
import com.polyforms.boukin.features.discover.DiscoveryVolume
import com.polyforms.boukin.features.discover.ReleaseDescriber
import com.polyforms.boukin.features.discover.ReleaseItem
import com.polyforms.boukin.features.discover.book
import com.polyforms.boukin.features.discover.draft
import com.polyforms.boukin.features.discover.release
import com.polyforms.boukin.shared.SeriesMembership
import com.polyforms.boukin.shared.VolumeKind

/**
 * A volume of the scanned book's saga under review, opened from its row, and the next one opened
 * from it. Held by the scan: put away and taken up again, the reader finds it as they left it.
 */
@Stable
class ScanVolumeSession(
    private val lacking: DiscoveryVolume,
    /** The book scanned: its edition is the one the volume is reviewed in. */
    private val scanned: BookDraft,
    private val client: ScanClient,
    private val discover: DiscoverClient = DiscoverClient.live,
) {
    val describer = ReleaseDescriber(lacking.release) { discover.describe(ReleaseItem.SagaVolume(lacking.saga.series.seriesId, lacking.volume.number)) }
    var openLacking by mutableStateOf<ScanVolumeSession?>(null)
    private var edits: ScanReviewEdits? = null
    private var editsDescribed = false

    /** The volume as the catalogue or its description says it, in the scanned book's edition and saga, at its own number. */
    val draft: BookDraft
        get() {
            val drawn = lacking.draft(lacking.book(describer.release))
            return drawn.copy(
                authors = drawn.authors.ifEmpty { scanned.authors },
                format = scanned.format,
                media = scanned.media,
                language = scanned.language,
                series = scanned.series?.let { SeriesMembership(it.id, it.name, lacking.volume.number, VolumeKind.MAIN) } ?: drawn.series,
            )
        }

    val viewModel = ScanViewModel(client).also { it.review(draft, emptyList()) }

    /** The reader's corrections, begun again once the volume is described. */
    fun currentEdits(): ScanReviewEdits {
        val described = describer.release.described
        edits?.let { if (editsDescribed == described) return it }
        editsDescribed = described
        return ScanReviewEdits(draft).also { edits = it }
    }

    fun open(next: DiscoveryVolume): ScanVolumeSession = ScanVolumeSession(next, scanned, client, discover).also { openLacking = it }
}
