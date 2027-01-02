package com.polyforms.boukin.features.scan

import com.polyforms.boukin.features.influencers.SocialPlatform
import com.polyforms.boukin.shared.BookOrigin
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** What was shared to the app says so, even when no network was read off it. */
class ScanSharedOriginTest {
    private fun client(postedOn: SocialPlatform? = null) = object : ScanClient by ScanClient.live {
        override suspend fun scan(jpeg: ByteArray) = ScannedBook(recognized = true, title = "Dune", authors = listOf("Frank Herbert"), postedOn = postedOn)
    }

    @Test
    fun `a share with no network read is shared from elsewhere, until the camera is taken up`() = runBlocking {
        val model = ScanViewModel(client(), BookOrigin.Kind.SHARE, opensCamera = false)
        model.capture(ByteArray(0))
        assertEquals(SocialPlatform.OTHER, model.draft?.sharedOn)
        model.retake()
        model.capture(ByteArray(0))
        assertNull(model.draft?.sharedOn)
    }

    @Test
    fun `a cover photographed was shared from nowhere`() = runBlocking {
        val model = ScanViewModel(client())
        model.capture(ByteArray(0))
        assertNull(model.draft?.sharedOn)
    }

    @Test
    fun `the network read wins, its account legible or not`() = runBlocking {
        val model = ScanViewModel(client(SocialPlatform.TIKTOK), BookOrigin.Kind.SHARE, opensCamera = false)
        model.capture(ByteArray(0))
        assertEquals(SocialPlatform.TIKTOK, model.draft?.sharedOn)
        assertNull(model.draft?.recommendedOn)
    }
}
