import { describe, expect, test } from 'bun:test'
import type { Book } from '~/domain/book/types'
import {
  accountsAfter,
  accountsShown,
  avatarSourcesOf,
  isWorthCataloguing,
  linksOfAccounts,
  networkPhotosOf,
  platformsAfter,
  profileLinkOf,
  profileLinksOf,
  recommendationsRead,
  withCorrection,
} from '~/domain/influencer/business-rules'
import type { InfluencerAccount, InfluencerCatalogue } from '~/domain/influencer/types'

const aBook = (overrides: Record<string, unknown> = {}): Book =>
  ({
    id: 'book-1',
    userId: 'reader-1',
    title: 'Dune',
    authors: ['Frank Herbert'],
    format: 'book',
    subgenres: [],
    status: 'to-read',
    hidden: false,
    addedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }) as unknown as Book

describe('the address of an account', () => {
  test('is built per network from the handle, with or without its @', () => {
    expect(profileLinkOf('tiktok', '@lecturesdelea')).toBe('https://www.tiktok.com/@lecturesdelea')
    expect(profileLinkOf('instagram', 'lecturesdelea')).toBe(
      'https://www.instagram.com/lecturesdelea/',
    )
    expect(profileLinkOf('youtube', '@lea')).toBe('https://www.youtube.com/@lea')
    expect(profileLinkOf('bluesky', '@lea.bsky.social')).toBe(
      'https://bsky.app/profile/lea.bsky.social',
    )
  })

  test('is none for a display name, an empty handle or an unknown network', () => {
    expect(profileLinkOf('youtube', 'Les lectures de Léa')).toBeUndefined()
    expect(profileLinkOf('tiktok', '@')).toBeUndefined()
    expect(profileLinkOf('other', '@lea')).toBeUndefined()
  })

  test('lists only the networks that have one, in the order they were met', () => {
    expect(profileLinksOf(['instagram', 'other', 'tiktok'], '@lea')).toEqual([
      { platform: 'instagram', url: 'https://www.instagram.com/lea/' },
      { platform: 'tiktok', url: 'https://www.tiktok.com/@lea' },
    ])
  })
})

describe('the networks an account is known on', () => {
  test('grow by the one it is seen on, once, and keep their order', () => {
    expect(platformsAfter([], 'tiktok')).toEqual(['tiktok'])
    expect(platformsAfter(['tiktok'], 'instagram')).toEqual(['tiktok', 'instagram'])
    expect(platformsAfter(['tiktok', 'instagram'], 'tiktok')).toEqual(['tiktok', 'instagram'])
    expect(platformsAfter(['tiktok'], undefined)).toEqual(['tiktok'])
  })
})

describe('the recommended books as the page reads them', () => {
  test('splits what is still to come from what was finished, latest first', () => {
    const books = [
      aBook({ id: 'old-pile', addedAt: new Date('2026-01-01') }),
      aBook({ id: 'open', status: 'reading', addedAt: new Date('2026-03-01') }),
      aBook({ id: 'read-1', status: 'read', finishedAt: new Date('2026-02-01') }),
      aBook({ id: 'read-2', status: 'read', finishedAt: new Date('2026-04-01') }),
      aBook({ id: 'dropped', status: 'dropped', statusChangedAt: new Date('2026-02-01') }),
      aBook({ id: 'dropped-2', status: 'dropped', statusChangedAt: new Date('2026-05-01') }),
    ]

    const { toRead, read, dropped } = recommendationsRead(books)

    expect(toRead.map((book) => String(book.id))).toEqual(['open', 'old-pile'])
    expect(read.map((book) => String(book.id))).toEqual(['read-2', 'read-1'])
    expect(dropped.map((book) => String(book.id))).toEqual(['dropped-2', 'dropped'])
  })

  test('averages the ratings to one decimal, dropped books included, and none without any', () => {
    const books = [
      aBook({ status: 'read', rating: 5 }),
      aBook({ status: 'read', rating: 4 }),
      aBook({ status: 'dropped', rating: 2 }),
      aBook(),
    ]

    expect(recommendationsRead(books).averageRating).toBe(3.7)
    expect(recommendationsRead([aBook()]).averageRating).toBeUndefined()
  })
})

const lea = (platform: 'tiktok' | 'instagram' | 'youtube', handle: string) =>
  ({ platform, handle }) as InfluencerAccount

describe('whether an account is looked up on the web', () => {
  const now = new Date('2026-12-24T00:00:00.000Z')
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000)
  const known = (overrides: Partial<InfluencerCatalogue>) =>
    ({ key: '@lea', language: 'fr', accounts: [], ...overrides }) as InfluencerCatalogue

  test('when nobody asked yet', () => {
    expect(isWorthCataloguing(undefined, now)).toBe(true)
  })

  test('never again once described', () => {
    expect(isWorthCataloguing(known({ cataloguedAt: daysAgo(400) }), now)).toBe(false)
  })

  test('a month after a lookup that found nothing', () => {
    expect(isWorthCataloguing(known({ missedAt: daysAgo(29) }), now)).toBe(false)
    expect(isWorthCataloguing(known({ missedAt: daysAgo(30) }), now)).toBe(true)
  })
})

describe('the accounts of one person', () => {
  test('keep what the screenshots showed, then one more per network the web linked', () => {
    const seen = [lea('tiktok', '@lecturesdelea')]
    const found = [
      lea('tiktok', '@someone-else'),
      lea('instagram', '@lea.lit'),
      lea('instagram', '@lea.again'),
      lea('youtube', 'Les lectures de Léa'),
    ]

    expect(accountsAfter(seen, found)).toEqual([
      lea('tiktok', '@lecturesdelea'),
      lea('instagram', '@lea.lit'),
    ])
  })

  test('link each network to its own handle', () => {
    expect(
      linksOfAccounts([lea('tiktok', '@lecturesdelea'), lea('instagram', '@lea.lit')]),
    ).toEqual([
      { platform: 'tiktok', url: 'https://www.tiktok.com/@lecturesdelea' },
      { platform: 'instagram', url: 'https://www.instagram.com/lea.lit/' },
    ])
  })
})

describe('where a profile picture is fetched', () => {
  test('unavatar.io per network it reads first, then the address the web gave', () => {
    expect(
      avatarSourcesOf('https://cdn.example/lea.jpg', [
        lea('tiktok', '@lecturesdelea'),
        { platform: 'threads', handle: '@lea' } as InfluencerAccount,
      ]),
    ).toEqual([
      'https://unavatar.io/tiktok/lecturesdelea?fallback=false',
      'https://cdn.example/lea.jpg',
    ])
  })

  test('never a link-in-bio page, whose picture is a card with text on it', () => {
    expect(avatarSourcesOf('https://ugc.production.linktr.ee/altharic.png', [])).toEqual([])
    expect(avatarSourcesOf('https://beacons.ai/lea/og.png', [])).toEqual([])
  })

  test('never an address that is not https', () => {
    expect(avatarSourcesOf('http://cdn.example/lea.jpg', [])).toEqual([])
  })
})

describe('a reader’s correction', () => {
  const at = new Date('2026-12-24')
  const missed: InfluencerCatalogue = {
    key: 'lea' as InfluencerCatalogue['key'],
    language: 'fr' as InfluencerCatalogue['language'],
    accounts: [lea('tiktok', '@lea')],
    missedAt: new Date('2026-12-01'),
  }

  test('counts as looked up, the miss forgotten, the fields named marked', () => {
    const corrected = withCorrection(
      missed,
      { biography: 'Polars.' as never, accounts: [lea('youtube', '@lealit')] },
      at,
    )

    expect(corrected.cataloguedAt).toEqual(at)
    expect(corrected.missedAt).toBeUndefined()
    expect(corrected.corrected).toEqual(['biography', 'accounts'])
    expect(corrected.accounts).toEqual([lea('youtube', '@lealit')])
    expect(String(corrected.biography)).toBe('Polars.')
  })

  test('clears a biography set to undefined, and leaves what it does not name', () => {
    const described = withCorrection(missed, { biography: 'Polars.' as never }, at)

    const cleared = withCorrection(described, { biography: undefined }, at)

    expect(cleared.biography).toBeUndefined()
    expect(cleared.accounts).toEqual(missed.accounts)
    expect(cleared.cataloguedAt).toEqual(at)
  })

  test('corrected accounts stand alone; otherwise the screenshots come first', () => {
    const seen = [lea('tiktok', '@lecturesdelea')]
    const found = { ...missed, accounts: [lea('tiktok', '@lea'), lea('instagram', '@lea.lit')] }

    expect(accountsShown(seen, found)).toEqual([
      lea('tiktok', '@lecturesdelea'),
      lea('instagram', '@lea.lit'),
    ])
    expect(accountsShown(seen, { ...found, corrected: ['accounts'] })).toEqual(found.accounts)
  })

  test('offers unavatar.io’s photo of each network it reads', () => {
    expect(networkPhotosOf([lea('tiktok', '@Lea'), lea('instagram', 'Les lectures')])).toEqual([
      {
        platform: 'tiktok',
        url: 'https://unavatar.io/tiktok/Lea?fallback=false',
        isCurrent: false,
      },
    ])
  })
})
