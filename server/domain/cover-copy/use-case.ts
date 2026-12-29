import { setTimeout } from 'node:timers/promises'
import { countBy, partition, shuffle, sumBy } from 'lodash-es'
import { AuthorQuery } from '~/domain/author/query'
import { AwaitedEditionQuery } from '~/domain/awaited-edition/query'
import { BookQuery } from '~/domain/book/query'
import {
  afterUse,
  copyBehind,
  copyIdOf,
  isAskedSlowly,
  isLost,
} from '~/domain/cover-copy/business-rules'
import { CoverCopyCommand } from '~/domain/cover-copy/command'
import { CoverCopyQuery, serverUrl } from '~/domain/cover-copy/query'
import type { CoverCopy, CoverCopyId, SourceUrl } from '~/domain/cover-copy/types'
import { NarratorQuery } from '~/domain/narrator/query'
import { ReleaseQuery } from '~/domain/release/query'
import { SeriesQuery } from '~/domain/series/query'
import { WishQuery } from '~/domain/wish/query'
import { createLogger } from '~/system/logger'
import { eachWithAtMostInFlight } from '~/utils/concurrency'
import { passOverReaders } from '~/utils/nightly-pass'

const logger = createLogger('cover-copy')

/** How many images are asked for at once: nearly all of Amazon. */
const CONCURRENCY = 8

/** The pause after each image of a source that refuses several at once
 *  (`isAskedSlowly`), which is asked for one image at a time. */
const SLOW_SOURCE_PAUSE_MS = 1_000

/** When a pass stops copying, then checking, from its start: within the
 *  service's 180 s with a slow answer to spare. What is left waits a night. */
const COPYING_UNTIL_MS = 80_000
const CHECKING_UNTIL_MS = 140_000

/** From this many images lost in one night, a source is gone rather than a few
 *  of its images. */
const SOURCE_GONE = 20

/** Every image the app draws from an address it keeps: the libraries', the
 *  wishlists', the shared catalogues'. What Découvrir proposes is left out: it
 *  is looked up again within weeks, and kept once a reader takes it. */
const imagesDrawn = async (): Promise<SourceUrl[]> =>
  (
    await Promise.all([
      BookQuery.coversKept(),
      WishQuery.coversKept(),
      AwaitedEditionQuery.coversKept(),
      SeriesQuery.coversKept(),
      ReleaseQuery.coversKept(),
      AuthorQuery.imagesKept(),
      NarratorQuery.imagesKept(),
    ])
  ).flat()

export namespace CoverCopyUseCase {
  /** The nightly pass over the images the app draws by their address alone:
   *  each new one is copied, each copied one is asked of its source again, and
   *  those whose source has failed three nights are drawn from their copy until
   *  it answers. Free: no model, no paid search. Idempotent. */
  export const keepCopies = async (now = new Date(), startedAt = Date.now()) => {
    const [drawn, stored, lostBefore] = await Promise.all([
      imagesDrawn(),
      CoverCopyQuery.all(),
      CoverCopyQuery.lostAtLastPass(),
    ])

    const sources = new Map<CoverCopyId, SourceUrl>()
    const used = new Set<CoverCopyId>()
    for (const url of drawn) {
      // An app handed back the server's own address: it stands for its copy.
      const own = copyBehind(serverUrl(), url)
      const id = own ?? copyIdOf(url)
      used.add(id)
      if (!own) sources.set(id, url)
    }

    const copies = new Map<CoverCopyId, CoverCopy>(stored.map((copy) => [copy.id, copy]))
    let discarded = 0
    await eachWithAtMostInFlight(stored, CONCURRENCY, async (copy) => {
      const kept = afterUse(copy, used.has(copy.id), now)
      if (kept === copy) return
      if (kept === 'expired') {
        await CoverCopyCommand.discard(copy)
        copies.delete(copy.id)
        discarded += 1
      } else copies.set(copy.id, await CoverCopyCommand.save(kept))
    })

    const missing = [...sources].flatMap(([id, url]) => (copies.has(id) ? [] : [url]))
    const toCheck = stored
      .flatMap(({ id }) => copies.get(id) ?? [])
      .filter((copy) => !copy.unusedSince)

    const copyThenCheck = async (
      urls: readonly SourceUrl[],
      kept: readonly CoverCopy[],
      { concurrency, pauseMs }: { concurrency: number; pauseMs: number },
    ) => {
      // In no order, so a pass too short for them all leaves different ones each night.
      const copied = await passOverReaders(shuffle(urls), {
        syncOne: async (url) => {
          const copy = await CoverCopyCommand.keep(url, now)
          if (pauseMs > 0) await setTimeout(pauseMs)
          if (copy === 'no-image') return false
          copies.set(copy.id, copy)
          return true
        },
        onFailure: (url, error) =>
          logger.warn('cover copy failed', { error, host: new URL(url).host }),
        budgetMs: COPYING_UNTIL_MS,
        startedAt,
        concurrency,
      })
      // The failing ones first, so three nights decide; the others in no order too.
      const [failing, answering] = partition(shuffle(kept), (copy) => copy.failingSince)
      const checked = await passOverReaders([...failing, ...answering], {
        syncOne: async (copy) => {
          copies.set(copy.id, await CoverCopyCommand.check(copy, now))
          if (pauseMs > 0) await setTimeout(pauseMs)
          return true
        },
        onFailure: (copy, error) =>
          logger.warn('cover check failed', { error, host: new URL(copy.url).host }),
        budgetMs: CHECKING_UNTIL_MS,
        startedAt,
        concurrency,
      })
      return { copied, checked }
    }

    // Side by side: the slow source takes its time without holding up the others.
    const [slowUrls, urls] = partition(missing, isAskedSlowly)
    const [slowCopies, otherCopies] = partition(toCheck, (copy) => isAskedSlowly(copy.url))
    const runs = await Promise.all([
      copyThenCheck(urls, otherCopies, { concurrency: CONCURRENCY, pauseMs: 0 }),
      copyThenCheck(slowUrls, slowCopies, { concurrency: 1, pauseMs: SLOW_SOURCE_PAUSE_MS }),
    ])
    const copied = sumBy(runs, (run) => run.copied.synced)
    const notStarted = sumBy(runs, (run) => run.copied.deferred)

    const lost = [...copies.values()].filter((copy) => isLost(copy, now))
    const lostNow = new Set(lost.map((copy) => copy.id))
    if (lostNow.symmetricDifference(lostBefore).size > 0)
      await CoverCopyCommand.drawFromCopies(lostNow, now)

    const newlyLost = lost.filter((copy) => !lostBefore.has(copy.id))
    if (newlyLost.length > 0) {
      const found = {
        count: newlyLost.length,
        hosts: countBy(newlyLost, (copy) => new URL(copy.url).host),
      }
      if (newlyLost.length >= SOURCE_GONE) logger.warn('a cover source stopped answering', found)
      else logger.info('covers drawn from their copies', found)
    }

    const run = {
      drawn: used.size,
      copies: copies.size,
      copied,
      notServed: missing.length - copied - sumBy(runs, (run) => run.copied.failed) - notStarted,
      discarded,
      checked: sumBy(runs, (run) => run.checked.synced),
      deferred: notStarted + sumBy(runs, (run) => run.checked.deferred),
      failing: [...copies.values()].filter((copy) => copy.failingSince).length,
      lost: lostNow.size,
    }
    logger.info('cover copies kept', run)
    return run
  }
}
