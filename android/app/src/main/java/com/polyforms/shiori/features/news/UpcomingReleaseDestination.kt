package com.polyforms.shiori.features.news

import com.polyforms.shiori.features.authors.AuthorDestination
import com.polyforms.shiori.features.authors.AuthorWork
import com.polyforms.shiori.features.authors.WorkPeople
import com.polyforms.shiori.features.discover.AwaitedApi
import com.polyforms.shiori.features.discover.AwaitedEdition
import com.polyforms.shiori.features.discover.DiscoverApi
import com.polyforms.shiori.features.discover.DiscoveryPage
import com.polyforms.shiori.features.discover.DiscoveryVolume
import com.polyforms.shiori.features.discover.ReleaseFormat
import com.polyforms.shiori.features.narrators.NarratorDestination
import com.polyforms.shiori.shared.BookFormat

/**
 * What a release of "À venir" opens: a saga's next volume on its announced page, an edition
 * awaited on its page, an author's work on its own page (the author when the work has no title yet),
 * a narrator's recording on its own page too (the narrator when it has no title yet).
 *
 * Never awaited before a push: a tap pushes `UpcomingReleaseScreen`, which looks the release up
 * behind its loader.
 */
sealed interface UpcomingReleaseDestination {
    data class Announced(val volume: DiscoveryVolume) : UpcomingReleaseDestination
    data class Awaited(val edition: AwaitedEdition) : UpcomingReleaseDestination
    data class Author(val author: AuthorDestination) : UpcomingReleaseDestination

    /** A work an author's watch announced, on the page any of the author's works opens on. */
    data class Work(val work: AuthorWork, val author: AuthorDestination) : UpcomingReleaseDestination

    /** A recording a narrator's watch found, on the page any of the narrator's recordings opens on. */
    data class Recording(val work: AuthorWork, val narratorKey: String, val author: String) : UpcomingReleaseDestination

    /** The narrator of a recording announced without its title. */
    data class Narrator(val narrator: NarratorDestination) : UpcomingReleaseDestination

    /** What the release watches hold, looked up without any web search. */
    interface Lookup {
        suspend fun discovery(format: ReleaseFormat): DiscoveryPage
        suspend fun awaited(format: ReleaseFormat): List<AwaitedEdition>

        companion object {
            val live: Lookup = object : Lookup {
                override suspend fun discovery(format: ReleaseFormat) = DiscoverApi.discovery(format)
                override suspend fun awaited(format: ReleaseFormat) = AwaitedApi.awaited(format)
            }
        }
    }

    companion object {
        /** The author a release names, as its pill opens them. Null for a release that names no author's page. */
        fun author(release: UpcomingRelease): AuthorDestination? = release.author?.let { AuthorDestination(it.key, it.name) }

        /** The narrator a release was found for, as its pill opens them. */
        fun narrator(release: UpcomingRelease): NarratorDestination? {
            // "narrator~<narrator key>~<title>".
            val parts = release.id.split("~")
            val name = release.narrator
            return if (release.source != ReleaseSource.NARRATOR || parts.size < 2 || name == null) null else NarratorDestination(parts[1], name)
        }

        /** Who wrote it and who reads it, as the list it was tapped in draws them. */
        private fun people(release: UpcomingRelease): WorkPeople =
            release.cover.let { WorkPeople(it.authors, it.authorKeys, it.narrators, it.narratorKeys) }

        /**
         * What the release itself names, with nothing to fetch: an author's work, a narrator's recording.
         * Null for a volume or an edition, which the release watches hold.
         */
        fun immediate(release: UpcomingRelease): UpcomingReleaseDestination? = when (release.source) {
            ReleaseSource.SAGA, ReleaseSource.AWAITED -> null
            ReleaseSource.AUTHOR -> author(release)?.let { author ->
                val title = release.title ?: return@let Author(author)
                val isHeard = release.format == BookFormat.AUDIOBOOK
                Work(
                    AuthorWork(
                        title = title,
                        // A recording's year is not its book's, which its page brings.
                        publishedIn = if (isHeard) null else release.date?.take(4)?.toIntOrNull(),
                        coverURL = release.coverURL,
                        language = release.language,
                        format = if (isHeard) ReleaseFormat.AUDIOBOOK else null,
                        date = release.date,
                        drawnFormat = release.format.takeIf { it.isDrawn },
                        people = people(release),
                    ),
                    author,
                )
            }
            ReleaseSource.NARRATOR -> narrator(release)?.let { narrator ->
                val title = release.title ?: return@let Narrator(narrator)
                Recording(
                    AuthorWork(
                        title = title,
                        publishedIn = null,
                        coverURL = release.coverURL,
                        language = release.language,
                        author = release.authors.firstOrNull(),
                        format = ReleaseFormat.AUDIOBOOK,
                        date = release.date,
                        narrator = narrator.name,
                        people = people(release),
                    ),
                    narrator.key,
                    release.authors.firstOrNull().orEmpty(),
                )
            }
        }

        /**
         * Looks the release up among what the release watches already hold. Null when the watch no
         * longer lists it; throws when the watch could not be read.
         */
        suspend fun of(release: UpcomingRelease, lookup: Lookup = Lookup.live): UpcomingReleaseDestination? {
            val format = if (release.format == BookFormat.AUDIOBOOK) ReleaseFormat.AUDIOBOOK else ReleaseFormat.BOOK
            return when (release.source) {
                ReleaseSource.SAGA -> {
                    val row = lookup.discovery(format).rows.firstOrNull {
                        it.series.name == release.seriesName && it.releases.next?.number == release.volume &&
                            (release.language == null || it.series.language == release.language)
                    } ?: return null
                    val next = row.releases.next ?: return null
                    Announced(DiscoveryVolume(row, next))
                }
                ReleaseSource.AWAITED -> {
                    // "awaited~<edition id>", the server's id for a wait.
                    val id = release.id.removePrefix("awaited~")
                    lookup.awaited(format).firstOrNull { it.id == id }?.let(::Awaited)
                }
                ReleaseSource.AUTHOR, ReleaseSource.NARRATOR -> immediate(release)
            }
        }
    }
}
