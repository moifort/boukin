package com.polyforms.shiori.features.home

import com.polyforms.shiori.features.book.BookDraft
import com.polyforms.shiori.features.discover.book
import com.polyforms.shiori.features.discover.draft
import com.polyforms.shiori.features.series.components.pages.takenAs
import com.polyforms.shiori.shared.BookFormat
import com.polyforms.shiori.shared.ReadingStatus
import com.polyforms.shiori.shared.components.molecules.TakenState

// What the hero's "+ Ajouter" makes of a release: the same menu as every book the reader does not
// hold, in print or as a recording.

/**
 * What an addition or a wish sends: the volume as its page drafts it, the news as Actualités drafts
 * it. Null for an edition awaited, on the wish list already, and for news that names no title yet.
 */
val HomeRelease.draft: BookDraft?
    get() = when (this) {
        is HomeRelease.Volume -> release.draft(release.book)
        is HomeRelease.Awaited -> null
        is HomeRelease.Announced -> release.title?.let { title ->
            BookDraft(
                title = title,
                authors = release.authors,
                format = release.format,
                media = if (release.format == BookFormat.AUDIOBOOK) emptyList() else BookDraft(title).media,
                language = release.language,
                coverURL = release.coverURL,
                status = ReadingStatus.TO_READ,
            )
        }
    }

/** The menu's sections: in print and as a recording. */
val HomeRelease.takenFormats: List<BookFormat> get() = releaseTile(this).format.takenAs

/** What the button says before any choice is made here: an edition awaited says so, and a tap offers to stop awaiting it. */
val HomeRelease.awaitedState: TakenState? get() = (this as? HomeRelease.Awaited)?.let { TakenState.Awaited(it.edition.format) }
