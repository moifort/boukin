package com.polyforms.boukin.features.discover

import com.polyforms.boukin.features.series.NextVolume
import com.polyforms.boukin.features.series.UpNextTarget
import com.polyforms.boukin.features.series.target
import com.polyforms.boukin.shared.DiscoveredVolume
import com.polyforms.boukin.shared.FollowedSeries
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** A volume the saga lists as out is never drawn as announced, though nobody knows its day. */
class OutUndatedVolumeTest {
    private val saga = FollowedSeries(
        seriesId = "sorceleur", name = "Le Sorceleur", isAudio = false, author = "Andrzej Sapkowski", language = null,
        state = null, genre = null, ownedCount = 3,
    )

    private fun opened(date: String?, isOut: Boolean) = DiscoveryVolume(
        SagaDiscovery(saga, SagaReleases(true, null)),
        DiscoveredVolume(4, "Le Château spectral", date, null, null, isOut = isOut),
    )

    @Test
    fun onlyAVolumeOutWithNoDateIsOutUndated() {
        assertTrue(opened(null, isOut = true).isOutUndated)
        assertFalse(opened(null, isOut = false).isOutUndated)
        assertFalse(opened("2019-05-02", isOut = true).isOutUndated)
    }

    @Test
    fun theDateTellsByItselfAndTheListsWordStandsWithoutOne() {
        assertEquals(AwaitedState.AVAILABLE, opened("2019-05-02", isOut = false).release.state)
        assertEquals(AwaitedState.ANNOUNCED, opened(null, isOut = false).release.state)
        assertEquals(AwaitedState.AVAILABLE, opened(null, isOut = true).release.state)
    }

    @Test
    fun theShelfsNextVolumeLackingOpensAsOut() {
        val target = saga.target(NextVolume.Missing(4, "Le Château spectral", null, null))
        assertTrue((target as UpNextTarget.Volume).volume.isOutUndated)
    }
}
