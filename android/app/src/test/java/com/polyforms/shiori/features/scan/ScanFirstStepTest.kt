package com.polyforms.shiori.features.scan

import com.polyforms.shiori.shared.ApiError
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScanFirstStepTest {
    private val spent = object : ScanClient by ScanClient.live {
        override suspend fun scan(jpeg: ByteArray): ScannedBook = throw ApiError.Domain("QUOTA_EXHAUSTED", emptyList())
        override suspend fun lookUpLink(link: String): ScannedBook = throw ApiError.Domain("QUOTA_EXHAUSTED", emptyList())
        override suspend fun lookUpTitle(title: String): ScannedBook = throw ApiError.Domain("QUOTA_EXHAUSTED", emptyList())
    }

    // A screenshot shared from TikTok drew the viewfinder before the analysis.
    @Test
    fun `what is shared or typed never opens the camera, nor behind the paywall`() = runBlocking {
        for (start in listOf(ScanStart.Photo { byteArrayOf(1) }, ScanStart.Link("https://example.com"), ScanStart.Title("Dune"))) {
            assertFalse(start.opensCamera)
            val model = ScanViewModel(spent, start.origin, start.opensCamera)
            assertEquals(ScanViewModel.Step.ANALYZING, model.step)
            when (start) {
                is ScanStart.Photo -> model.capture(start.jpeg()!!)
                is ScanStart.Link -> model.lookUp(start.link)
                is ScanStart.Title -> model.lookUpTitle(start.title)
                ScanStart.Camera -> error("the camera is not among them")
            }
            assertTrue(model.paywallShown)
            assertEquals(ScanViewModel.Step.ANALYZING, model.step)
        }
    }

    @Test
    fun `another photo asked from a share opens the camera and stays there behind the paywall`() = runBlocking {
        val model = ScanViewModel(spent, opensCamera = false)
        model.retake()
        assertEquals(ScanViewModel.Step.CAMERA, model.step)
        model.capture(byteArrayOf(1))
        assertTrue(model.paywallShown)
        assertEquals(ScanViewModel.Step.CAMERA, model.step)
    }

    @Test
    fun `the scanner still opens on the camera`() {
        assertTrue(ScanStart.Camera.opensCamera)
        assertEquals(ScanViewModel.Step.CAMERA, ScanViewModel(spent).step)
    }

    @Test
    fun `an unreadable photo is said rather than analysed forever`() {
        val model = ScanViewModel(spent, opensCamera = false)
        model.photoIsUnreadable()
        assertEquals(ScanViewModel.Step.NO_RESULT, model.step)
    }
}
