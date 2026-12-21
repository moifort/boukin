import { AWARD_LANGUAGES } from '~/domain/award/business-rules'
import { type Award, AWARDS } from '~/domain/award/types'
import { askWikidata } from '~/system/wikidata'

/** Each award's Wikidata item: querying via the MediaWiki Action API
 *  (`list=search` + `wbgetentities`) avoids Wikidata's Blazegraph SPARQL
 *  endpoint, which routinely timed out at 20 s per award. */
export const AWARD_ITEMS: Record<Award, string> = {
  hugo: 'Q255032',
  nebula: 'Q266012',
  'locus-sf': 'Q2576795',
  'locus-fantasy': 'Q607354',
  clarke: 'Q708830',
  'world-fantasy': 'Q898527',
  goncourt: 'Q187300',
}

/** How long a MediaWiki API call may take. The full 7-award pass runs in ~1.5 s. */
const WINNERS_TIMEOUT_MS = 10_000

const SEARCH_LIMIT = 500
/** The pages read at most: a bound, far above any award's works. */
const SEARCH_PAGES = 4

type SearchAnswer = {
  query?: { search?: Array<{ title?: string }> }
  continue?: { sroffset?: number | string }
}
const ENTITIES_PER_CALL = 50

export type WikidataClaim = {
  mainsnak?: { datavalue?: { value?: { id?: string } } }
  qualifiers?: {
    P585?: Array<{ datavalue?: { value?: { time?: string } } }>
  }
}

export type WikidataEntity = {
  labels?: Partial<Record<string, { value: string }>>
  claims?: {
    P166?: WikidataClaim[]
    P50?: WikidataClaim[]
  }
}

export type WikidataWinner = {
  year: number
  title: string
  authors: string[]
  /** French title from Wikidata when the work won in another language and has
   *  a distinct French label: lets French readers see the translation even
   *  before the BnF indexes it. */
  titleFr?: string
}

/** Wikidata stores proper names (and some recent novels) under `mul` rather
 *  than repeating them under `en` and `fr`; falling back to `mul` keeps those
 *  winners from vanishing. */
const workTitleOf = (entity: WikidataEntity | undefined, lang: string): string | undefined =>
  (entity?.labels?.[lang]?.value ?? entity?.labels?.mul?.value)?.trim() || undefined

const authorNameOf = (entity: WikidataEntity | undefined, lang: string): string | undefined =>
  (
    entity?.labels?.[lang]?.value ??
    entity?.labels?.mul?.value ??
    entity?.labels?.en?.value ??
    entity?.labels?.fr?.value
  )?.trim() || undefined

const yearOfTime = (time: string | undefined): number | undefined => {
  if (!time) return undefined
  const match = /^[+-]?(\d{4})-/.exec(time)
  if (!match?.[1]) return undefined
  const year = Number(match[1])
  return Number.isInteger(year) ? year : undefined
}

type PendingWinner = {
  award: Award
  year: number
  title: string
  titleFr?: string
  authorIds: string[]
}

/** Extracts works awarded `award` after `after` from fetched Wikidata entities,
 *  returning the matched works together with the author Q-ids whose labels must
 *  be resolved. Exported for its tests. */
export const extractAwardWinners = (
  award: Award,
  after: number,
  workIds: readonly string[],
  entities: Readonly<Record<string, WikidataEntity | undefined>>,
): PendingWinner[] => {
  const awardQid = AWARD_ITEMS[award]
  const lang = AWARD_LANGUAGES[award]
  const seen = new Set<string>()
  const pending: PendingWinner[] = []

  for (const workId of workIds) {
    const entity = entities[workId]
    if (!entity?.claims) continue
    const authorIds = [
      ...new Set(
        (entity.claims.P50 ?? [])
          .map((claim) => claim.mainsnak?.datavalue?.value?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    ]
    if (authorIds.length === 0) continue

    const title = workTitleOf(entity, lang)
    if (!title) continue
    const frLabel = lang !== 'fr' ? entity.labels?.fr?.value?.trim() : undefined
    const titleFr = frLabel && frLabel.toLowerCase() !== title.toLowerCase() ? frLabel : undefined

    for (const stmt of entity.claims.P166 ?? []) {
      if (stmt.mainsnak?.datavalue?.value?.id !== awardQid) continue
      for (const date of stmt.qualifiers?.P585 ?? []) {
        const year = yearOfTime(date.datavalue?.value?.time)
        if (year === undefined || year <= after) continue
        const key = `${year}~${workId}`
        if (seen.has(key)) continue
        seen.add(key)
        pending.push({
          award,
          year,
          title,
          ...(titleFr ? { titleFr } : {}),
          authorIds,
        })
      }
    }
  }
  return pending
}

/** Resolves pending winners' author Q-ids against author label entities.
 *  Exported for its tests. */
export const resolveWinners = (
  pending: readonly PendingWinner[],
  authorEntities: Readonly<Record<string, WikidataEntity | undefined>>,
): Map<Award, WikidataWinner[]> => {
  const byAward = new Map<Award, WikidataWinner[]>()
  for (const entry of pending) {
    const lang = AWARD_LANGUAGES[entry.award]
    const authors = entry.authorIds
      .map((id) => authorNameOf(authorEntities[id], lang))
      .filter((name): name is string => Boolean(name))
    if (authors.length === 0) continue
    const list = byAward.get(entry.award) ?? []
    list.push({
      year: entry.year,
      title: entry.title,
      authors,
      ...(entry.titleFr ? { titleFr: entry.titleFr } : {}),
    })
    byAward.set(entry.award, list)
  }
  return byAward
}

/** Every work Wikidata records with the award and an author. A search answers
 *  at most a page at a time, so it is read through to its last page: an award
 *  with more works than one page — the Goncourt holds well over a hundred —
 *  otherwise loses the winners its page leaves out. */
const searchCandidateWorks = async (award: Award, timeoutMs: number): Promise<string[]> => {
  const srsearch = `haswbstatement:P166=${AWARD_ITEMS[award]} haswbstatement:P50`
  const ids: string[] = []
  let offset: string | undefined = '0'
  for (let page = 0; offset !== undefined && page < SEARCH_PAGES; page += 1) {
    const answer: SearchAnswer = await askWikidata<SearchAnswer>(
      {
        action: 'query',
        list: 'search',
        srsearch,
        srlimit: String(SEARCH_LIMIT),
        sroffset: offset,
        format: 'json',
      },
      AbortSignal.timeout(timeoutMs),
    )
    for (const item of answer.query?.search ?? []) if (item.title) ids.push(item.title)
    offset = answer.continue?.sroffset === undefined ? undefined : String(answer.continue.sroffset)
  }
  return [...new Set(ids)]
}

const fetchEntities = async (
  ids: readonly string[],
  props: 'labels' | 'labels|claims',
  timeoutMs: number,
): Promise<Record<string, WikidataEntity>> => {
  const chunks: string[][] = []
  for (let start = 0; start < ids.length; start += ENTITIES_PER_CALL) {
    chunks.push(ids.slice(start, start + ENTITIES_PER_CALL))
  }
  const entities: Record<string, WikidataEntity> = {}
  await Promise.all(
    chunks.map(async (chunk) => {
      const answer = await askWikidata<{ entities?: Record<string, WikidataEntity> }>(
        {
          action: 'wbgetentities',
          ids: chunk.join('|'),
          props,
          languages: 'en|fr|mul',
          format: 'json',
        },
        AbortSignal.timeout(timeoutMs),
      )
      Object.assign(entities, answer.entities ?? {})
    }),
  )
  return entities
}

/** Every award's winners Wikidata records after each award's latest known year,
 *  using parallel MediaWiki searches + batched `wbgetentities` (~1.5 s total,
 *  zero SPARQL). */
export const allWinnersAfter = async (
  afterByAward: Readonly<Record<Award, number>>,
  timeoutMs = WINNERS_TIMEOUT_MS,
): Promise<Map<Award, WikidataWinner[]>> => {
  const candidateLists = await Promise.all(
    AWARDS.map(async (award) => ({
      award,
      ids: await searchCandidateWorks(award, timeoutMs),
    })),
  )
  const allWorkIds = [...new Set(candidateLists.flatMap((entry) => entry.ids))]
  if (allWorkIds.length === 0) return new Map()
  const workEntities = await fetchEntities(allWorkIds, 'labels|claims', timeoutMs)

  const pending = candidateLists.flatMap(({ award, ids }) =>
    extractAwardWinners(award, afterByAward[award], ids, workEntities),
  )
  if (pending.length === 0) return new Map()

  const authorIds = [...new Set(pending.flatMap((entry) => entry.authorIds))]
  const authorEntities = await fetchEntities(authorIds, 'labels', timeoutMs)
  return resolveWinners(pending, authorEntities)
}

/** One award's winners Wikidata records after a year, used as a per-award
 *  fallback if the full pass fails. Throws on an error or timeout. */
export const winnersAfter = async (
  award: Award,
  after: number,
  timeoutMs = WINNERS_TIMEOUT_MS,
): Promise<WikidataWinner[]> => {
  const workIds = await searchCandidateWorks(award, timeoutMs)
  if (workIds.length === 0) return []
  const workEntities = await fetchEntities(workIds, 'labels|claims', timeoutMs)
  const pending = extractAwardWinners(award, after, workIds, workEntities)
  if (pending.length === 0) return []
  const authorIds = [...new Set(pending.flatMap((entry) => entry.authorIds))]
  const authorEntities = await fetchEntities(authorIds, 'labels', timeoutMs)
  return resolveWinners(pending, authorEntities).get(award) ?? []
}
