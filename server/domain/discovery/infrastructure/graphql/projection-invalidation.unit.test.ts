import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { buildSchema, parse } from 'graphql'
import type { UserId } from '~/domain/shared/types'

const stamped: UserId[][] = []
mock.module('~/domain/discovery/command', () => ({
  DiscoveryCommand: {
    recordLibraryChange: async (userIds: UserId[]) => {
      stamped.push(userIds)
    },
  },
}))

const refreshed: UserId[] = []
mock.module('~/domain/discovery/infrastructure/reader-refresh', () => ({
  queueReaderRefresh: async (userId: UserId) => {
    refreshed.push(userId)
  },
}))

const { discoveryProjectionInvalidation } =
  await import('~/domain/discovery/infrastructure/graphql/projection-invalidation')

const userId = 'bob' as UserId

/** The plugin's answer hook run on one operation, as Apollo would. */
const answered = async (
  source: string,
  contextUserId: UserId | undefined = userId,
  userAgent?: string,
) => {
  const operation = parse(source).definitions[0]
  const listener = await discoveryProjectionInvalidation.requestDidStart?.({} as never)
  const event = userAgent ? { node: { req: { headers: { 'user-agent': userAgent } } } } : undefined
  await listener?.willSendResponse?.({
    operation,
    contextValue: { userId: contextUserId, event },
  } as never)
}

/** The mutations after which the tab may be drawn otherwise. */
const REDRAW_DISCOVERY = [
  'addAudibleSeriesVolume',
  'addBook',
  'addDetectedBook',
  'addDetectedBooks',
  'addFriendBook',
  'awaitBookEdition',
  'awaitFriendBookEdition',
  'awaitScannedEdition',
  'chooseBookCover',
  'chooseReleaseCover',
  'correctAuthor',
  'correctNarrator',
  'correctSeries',
  'declareSeriesVolumeCount',
  'deleteBook',
  'deleteSeries',
  'describeBook',
  'dismissAcclaimedBook',
  'dismissAwardWinner',
  'dismissSuggestion',
  'forgetKnownStory',
  'importAudibleBooks',
  'importGoodreadsExport',
  'importKindleLibrary',
  'lookUpSagaReleases',
  'mergeSeries',
  'orderListening',
  'queueListeningNext',
  'rateBook',
  'rateSeries',
  'reconsiderAcclaimedBook',
  'reconsiderAwardWinner',
  'reconsiderSuggestion',
  'recordReadingPage',
  'refreshAuthor',
  'refreshBook',
  'refreshSeries',
  'removeBookRating',
  'removeSeriesRating',
  'removeWish',
  'seekGoodreadsCovers',
  'setAudibleOnly',
  'setAuthorFavorite',
  'setAwaitedEditionRecommendation',
  'setBookFavorite',
  'setBookHidden',
  'setBookNote',
  'setBookRecommendation',
  'setNarratorFavorite',
  'setReadingStatus',
  'setSeriesFavorite',
  'setSeriesFollowed',
  'stopAwaitingEdition',
  'syncAudibleNow',
  'syncKindleNow',
  'tellStoryKnown',
  'updateBook',
  'wishBook',
  'wishFriendBook',
]

beforeEach(() => {
  stamped.length = 0
  refreshed.length = 0
})

describe('the Découvrir projection after a mutation', () => {
  test('goes stale after a mutation of the library', async () => {
    await answered('mutation { rateBook(id: "1", rating: 5) { id } }')

    expect(stamped).toEqual([[userId]])
    expect(refreshed).toEqual([userId])
  })

  test('goes stale when a mutation mixes a library change with one that leaves it alone', async () => {
    await answered('mutation { registerDevice(token: "t") deleteBook(id: "1") }')

    expect(stamped).toEqual([[userId]])
  })

  test('stays fresh after a query, a mutation that leaves it alone, or the account deleted', async () => {
    await answered('query { dashboard { total } }')
    await answered('mutation { registerDevice(token: "t") }')
    await answered('mutation { deleteAccount }')
    await answered('mutation { lookUpDiscovery(format: BOOK) { unwatched } }')

    expect(stamped).toEqual([])
    expect(refreshed).toEqual([])
  })

  // The player sends a position about every minute; the use case tells
  // Découvrir itself when one moves a status.
  test('stays fresh while the Audible player plays', async () => {
    await answered('mutation { startAudiblePlayback(asin: "B0") { url } }')
    await answered('mutation { audibleFairPlayKey(asin: "B0", spc: "s") }')
    await answered('mutation { audibleWidevineKey(asin: "B0", challenge: "c") }')
    await answered(
      'mutation { saveAudiblePosition(asin: "B0", contentReference: "CR", positionMs: 1) }',
    )

    expect(stamped).toEqual([])
  })

  test('stays fresh after Android entitlement sync, read-only scans, and account settings', async () => {
    await answered('mutation { syncPlayEntitlement(purchaseToken: "tok") { plan } }')
    await answered('mutation { scanBook(image: "x") { recognized } }')
    await answered('mutation { scanLink(url: "https://example.com") { recognized } }')
    await answered(
      'mutation { scanSeriesVolume(seriesId: "s", volume: 1, format: BOOK) { recognized } }',
    )
    await answered('mutation { describeDetectedBook(book: { title: "Dune" }) { recognized } }')
    await answered('mutation { previewGoodreadsExport(csv: "a") { bookCount } }')
    await answered('mutation { setAlert(kind: RELEASES, enabled: false) { releases } }')
    await answered('mutation { dismissHomePrompt(prompt: AUDIBLE) { id } }')
    await answered('mutation { reportDataError(bookId: "b", reason: WRONG_COVER) }')
    await answered('mutation { inviteFriendOfFriend(friendId: "f", targetId: "t") }')
    await answered('mutation { recommendBook(bookId: "b", friendIds: ["f"]) }')
    await answered('mutation { dismissRecommendation(id: "r") }')
    await answered('mutation { completeAudibleLogin(code: "c") { connected } }')
    await answered('mutation { setAudibleAutoSync(enabled: true) { connected } }')
    await answered('mutation { disconnectAudible }')
    await answered('mutation { completeKindleLogin(authorizationCode: "c") { connected } }')
    await answered('mutation { setKindleAutoSync(enabled: true) { connected } }')
    await answered('mutation { disconnectKindle }')
    await answered(
      'mutation { releaseOfEdition(edition: { title: "Dune", format: BOOK, language: FR }) }',
    )

    expect(stamped).toEqual([])
    expect(refreshed).toEqual([])
  })

  test('stays fresh after a release described, an account hearted or corrected', async () => {
    await answered('mutation { describeReleaseOf(item: { wishId: "w" }) { title } }')
    await answered('mutation { setInfluencerFavorite(name: "@lea", favorite: true) }')
    await answered('mutation { correctInfluencer(name: "@lea", biography: "b") { handle } }')

    expect(stamped).toEqual([])
    expect(refreshed).toEqual([])
  })

  // A mutation in neither list marks the tab stale without anybody having
  // decided it: each one added to the schema is put on one side.
  test('is decided for every mutation of the schema', async () => {
    const mutation = buildSchema(await Bun.file('shared/schema.graphql').text()).getMutationType()
    const names = Object.keys(mutation?.getFields() ?? {})
    const redrawing: string[] = []
    for (const name of names) {
      stamped.length = 0
      await answered(`mutation { ${name} }`)
      if (stamped.length > 0) redrawing.push(name)
    }

    expect(redrawing.sort()).toEqual([...REDRAW_DISCOVERY].sort())
  })

  test('marks stale without queuing a background refresh on an E2E build', async () => {
    await answered(
      'mutation { rateBook(id: "1", rating: 5) { id } }',
      userId,
      'Boukin-E2E/1 (Android 17; com.polyforms.shiori.app.e2e)',
    )
    await answered(
      'mutation { rateBook(id: "2", rating: 4) { id } }',
      userId,
      'Boukin-E2E/1 (iOS 27.3; com.polyforms.shiori.app)',
    )

    expect(stamped).toEqual([[userId], [userId]])
    expect(refreshed).toEqual([])
  })

  test('queues a background refresh for a reader build', async () => {
    await answered(
      'mutation { rateBook(id: "1", rating: 5) { id } }',
      userId,
      'Boukin/2415 CFNetwork/3896.200.61 Darwin/27.2.0',
    )

    expect(stamped).toEqual([[userId]])
    expect(refreshed).toEqual([userId])
  })

  test('marks nothing without a reader', async () => {
    await answered('mutation { rateBook(id: "1", rating: 5) { id } }', '' as UserId)

    expect(stamped).toEqual([])
  })
})
