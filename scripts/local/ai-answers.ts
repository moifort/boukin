/**
 * What the simulated models answer (scripts/local/ai.ts): the shape the server asked for, filled with
 * books that exist, and the title, author or series named in the prompt when it names one. It tells
 * nothing of the quality of a real answer; it runs everything the server and the apps do with one.
 */

export type Schema = {
  type?: string
  enum?: readonly string[]
  nullable?: boolean
  properties?: Record<string, Schema>
  items?: Schema
}

type Asked = { title?: string; author?: string; series?: string }

/** Out of copyright, so their covers and pages are found in the free catalogues. */
const SHELF = [
  { title: 'Bel-Ami', author: 'Guy de Maupassant', year: 1885 },
  { title: 'Germinal', author: 'Émile Zola', year: 1885 },
  { title: 'Le Comte de Monte-Cristo', author: 'Alexandre Dumas', year: 1844 },
  { title: 'Vingt mille lieues sous les mers', author: 'Jules Verne', year: 1870 },
  { title: 'Les Misérables', author: 'Victor Hugo', year: 1862 },
]
const PROSE = 'Texte écrit par l’IA simulée du serveur local.'
const inDays = (days: number, today: Date) =>
  new Date(today.getTime() + days * 86_400_000).toISOString().slice(0, 10)

/** What the prompt is about, as the server's own prompts write it. */
export const askedIn = (prompt: string): Asked => {
  const book = prompt.match(/^Livre : « (.+?) »(?: de (.+))?$/m)
  const series = prompt.match(/^Série : « (.+?) »(?: de (.+))?/m)
  const person = prompt.match(/^(?:Auteur|Narrateur) : (.+)$/m)
  const typed = prompt.match(/ce texte pour retrouver un livre : « (.+?) »/)
  const authors = book?.[2] ?? series?.[2]
  return {
    title: book?.[1] ?? typed?.[1],
    author: authors?.split(', ')[0] ?? person?.[1],
    series: series?.[1],
  }
}

/** One value of the shape asked for. A field nobody can invent safely (an ISBN, an address, a store's
 *  id) is left null, as the prompts tell the real models to. */
const valueOf = (
  name: string,
  schema: Schema,
  asked: Asked,
  index: number,
  today: Date,
): unknown => {
  const others = SHELF.filter(({ title }) => title !== asked.title)
  const book =
    SHELF.find(({ title }) => title === asked.title) ??
    (others[index % others.length] as (typeof SHELF)[number])
  if (schema.type === 'object')
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([key, property]) => [
        key,
        valueOf(key, property, asked, index, today),
      ]),
    )
  if (name === 'authors') return [asked.author ?? book.author]
  if (name === 'subgenres') return ['classique']
  if (name === 'box_2d') return [100, 100 + index * 200, 900, 280 + index * 200]
  if (schema.type === 'array')
    return [0, 1, 2].map((item) => {
      // A list names other books than the one asked about, its first apart.
      const other = SHELF.filter(({ title }) => title !== asked.title)[item]?.title
      // Each simulated saga in an author's bibliography gets its own name so its
      // catalogue key stays unique.
      const series = name === 'series' ? `Série simulée ${item + 1}` : asked.series
      const about =
        item === 0 ? { ...asked, series } : { title: other, author: asked.author, series }
      return valueOf('', schema.items ?? {}, about, item, today)
    })
  if (schema.type === 'boolean') return true
  if (name === 'kind' || name === 'volumeKind') return 'main'
  // A cover is a plain photo, not a screenshot of a network.
  if (name === 'postedOn') return null
  if (schema.enum)
    return (
      ['fr', 'literary-fiction'].find((usual) => schema.enum?.includes(usual)) ?? schema.enum[0]
    )
  switch (name) {
    case 'title':
    case 'originalTitle':
    case 'firstVolumeTitle':
    case 'firstVolumeOriginalTitle':
      return asked.title ?? book.title
    case 'author':
      return asked.author ?? book.author
    case 'name':
      return asked.series ?? asked.author ?? `Série simulée ${index + 1}`
    case 'biography':
    case 'description':
    case 'synopsis':
      return PROSE
    case 'nationality':
      return 'Française'
    case 'publisher':
      return 'Le Livre de Poche'
    case 'language':
      return 'fr'
    case 'handle':
      return '@lecteur.simule'
    case 'date':
      return inDays(30 * (index + 1), today)
    case 'number':
      return index + 1
    case 'volumeCount':
      return 3
    case 'edition':
      return 0
    case 'pageCount':
      return 320
    case 'birthYear':
      return 1850
    case 'publishedIn':
    case 'firstPublishedIn':
      return book.year
    default:
      return schema.nullable ? null : schema.type === 'string' ? PROSE : index + 1
  }
}

/** The Kindle titles to read come as JSON at the end of the prompt: each keeps its own. */
const kindleTitlesIn = (prompt: string): { asin: string; title: string }[] | undefined => {
  const start = prompt.lastIndexOf('\n[{"asin"')
  return start < 0 ? undefined : JSON.parse(prompt.slice(start))
}

/** Découvrir's discoveries ask for a list in words, without a schema. */
const discoveries = () =>
  SHELF.map(({ title, author }) => ({
    title,
    originalTitle: title,
    author,
    language: 'fr',
    kind: 'novel',
    reason: PROSE,
    short: 'comme une découverte simulée',
    references: [],
  }))

export const answerTo = (
  prompt: string,
  schema: Schema | undefined,
  today = new Date(),
): unknown => {
  if (!schema) return discoveries()
  const titles = kindleTitlesIn(prompt)
  if (titles)
    return {
      books: titles.map(({ asin, title }) => ({
        asin,
        title,
        seriesName: null,
        volumeNumber: null,
        format: 'book',
      })),
    }
  return valueOf('', schema, askedIn(prompt), 0, today)
}

/** A step that searches the web gets no schema of the API: it is written at the end of its prompt. */
export const schemaIn = (prompt: string): Schema | undefined => {
  const start = prompt.lastIndexOf('\n{"type":"object"')
  return start < 0 ? undefined : (JSON.parse(prompt.slice(start)) as Schema)
}
