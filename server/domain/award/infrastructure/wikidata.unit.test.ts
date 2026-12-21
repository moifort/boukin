import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import {
  allWinnersAfter,
  AWARD_ITEMS,
  extractAwardWinners,
  resolveWinners,
  type WikidataEntity,
  winnersAfter,
} from '~/domain/award/infrastructure/wikidata'
import { AWARDS } from '~/domain/award/types'
import { isTimeout } from '~/utils/fetch'

const awardWork = (
  awardQid: string,
  year: string,
  authorIds: string[],
  labels: Record<string, string>,
): WikidataEntity => ({
  labels: Object.fromEntries(Object.entries(labels).map(([k, value]) => [k, { value }])),
  claims: {
    P166: [
      {
        mainsnak: { datavalue: { value: { id: awardQid } } },
        qualifiers: { P585: [{ datavalue: { value: { time: `+${year}-00-00T00:00:00Z` } } }] },
      },
    ],
    P50: authorIds.map((id) => ({ mainsnak: { datavalue: { value: { id } } } })),
  },
})

describe('extractAwardWinners & resolveWinners', () => {
  test('reads works after the given year, their authors and distinct French labels', () => {
    const workEntities: Record<string, WikidataEntity> = {
      Q1: awardWork(AWARD_ITEMS.hugo, '2026', ['Q10'], {
        en: 'The Everlasting',
        fr: "Les Mille Morts d'Una l'éternelle",
      }),
      Q2: awardWork(AWARD_ITEMS.hugo, '2024', ['Q11', 'Q12'], {
        mul: 'Some Desperate Glory',
        fr: 'La Gloire à tout prix',
      }),
      Q3: awardWork(AWARD_ITEMS.hugo, '2020', ['Q11'], { en: 'Old Winner' }),
    }
    const pending = extractAwardWinners('hugo', 2023, ['Q1', 'Q2', 'Q3'], workEntities)
    const resolved = resolveWinners(pending, {
      Q10: { labels: { mul: { value: 'Alix E. Harrow' } } },
      Q11: { labels: { en: { value: 'Emily Tesh' } } },
      Q12: { labels: { en: { value: 'Co-Author' } } },
    })

    expect(resolved.get('hugo')).toEqual([
      {
        year: 2026,
        title: 'The Everlasting',
        authors: ['Alix E. Harrow'],
        titleFr: "Les Mille Morts d'Una l'éternelle",
      },
      {
        year: 2024,
        title: 'Some Desperate Glory',
        authors: ['Emily Tesh', 'Co-Author'],
        titleFr: 'La Gloire à tout prix',
      },
    ])
  })

  test('drops works with no author or no matching title', () => {
    const pending = extractAwardWinners('hugo', 2023, ['Q1', 'Q2'], {
      Q1: awardWork(AWARD_ITEMS.hugo, '2026', [], { en: 'No Author' }),
      Q2: awardWork(AWARD_ITEMS.hugo, '2026', ['Q10'], {}),
    })
    expect(pending).toEqual([])
  })
})

describe('AWARD_ITEMS', () => {
  test('maps every award to a Wikidata Q-id', () => {
    for (const award of AWARDS) expect(AWARD_ITEMS[award]).toMatch(/^Q\d+$/)
  })
})

describe('winnersAfter & allWinnersAfter', () => {
  afterEach(() => {
    ;(globalThis.fetch as unknown as { mockRestore?: () => void }).mockRestore?.()
  })

  test('skips wbgetentities when MediaWiki search returns no candidates', async () => {
    const urls: string[] = []
    spyOn(globalThis, 'fetch').mockImplementation((async (url: string) => {
      urls.push(String(url))
      return new Response(JSON.stringify({ query: { search: [] } }), { status: 200 })
    }) as unknown as typeof fetch)

    const result = await allWinnersAfter({
      hugo: 2026,
      nebula: 2026,
      'locus-sf': 2026,
      'locus-fantasy': 2026,
      clarke: 2026,
      'world-fantasy': 2026,
      goncourt: 2025,
    })

    expect(result.size).toBe(0)
    expect(urls.every((url) => url.includes('www.wikidata.org/w/api.php'))).toBe(true)
    expect(urls.every((url) => !url.includes('wbgetentities'))).toBe(true)
  })

  test('reads the search through to its last page, so no winner is left out', async () => {
    const offsets: string[] = []
    spyOn(globalThis, 'fetch').mockImplementation((async (url: string) => {
      const params = new URL(String(url)).searchParams
      if (params.get('list') === 'search') {
        const offset = params.get('sroffset') ?? '0'
        offsets.push(offset)
        const page =
          offset === '0'
            ? { query: { search: [{ title: 'Q1' }] }, continue: { sroffset: 500 } }
            : { query: { search: [{ title: 'Q2' }] } }
        return new Response(JSON.stringify(page), { status: 200 })
      }
      const works: Record<string, WikidataEntity> = {
        Q1: awardWork(AWARD_ITEMS.goncourt, '2001', ['Q9'], { fr: 'Premier' }),
        Q2: awardWork(AWARD_ITEMS.goncourt, '2011', ['Q9'], { fr: 'Second' }),
        Q9: { labels: { fr: { value: 'Une autrice' } } },
      }
      const ids = params.get('ids')?.split('|') ?? []
      const entities = Object.fromEntries(ids.map((id) => [id, works[id]]))
      return new Response(JSON.stringify({ entities }), { status: 200 })
    }) as unknown as typeof fetch)

    const winners = await winnersAfter('goncourt', 1990)

    expect(offsets).toEqual(['0', '500'])
    expect(winners.map(({ title }) => title).sort()).toEqual(['Premier', 'Second'])
  })

  test('gives up on a query that outlasts its timeout', async () => {
    spyOn(globalThis, 'fetch').mockImplementation(
      ((_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        })) as unknown as typeof fetch,
    )
    const error = await winnersAfter('hugo', 2025, 20).catch((caught: unknown) => caught)
    expect(isTimeout(error)).toBe(true)
  })
})
