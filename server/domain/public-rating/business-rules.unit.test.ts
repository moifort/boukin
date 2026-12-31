import { describe, expect, test } from 'bun:test'
import {
  goodreadsWordsOf,
  isLookupFresh,
  mostRatedOf,
  namedInFull,
  ratingKeyOf,
  searchWordsOf,
  writtenBy,
} from '~/domain/public-rating/business-rules'

const day = (n: number) => new Date(Date.UTC(2026, 11, n))

describe('the most rated result of a search', () => {
  // Amazon pools every format of an edition: the most rated result is the
  // edition most readers bought.
  test('is the result of that title most readers rated', () => {
    expect(
      mostRatedOf(
        [
          { title: 'Project Hail Mary (Deluxe Edition): A Novel', stars: 4.4, count: 223 },
          { title: 'Project Hail Mary', stars: 4.7, count: 290_159 },
        ],
        'Project Hail Mary',
      ),
    ).toEqual({ stars: 4.7, count: 290_159 })
  })

  // A search of "Endymion" lists the next volume, better rated: a title
  // opening on the book's is the book, one holding it further on is not.
  test('is never the volume whose title only holds the book’s', () => {
    expect(
      mostRatedOf(
        [
          { title: 'The Rise of Endymion', stars: 4.5, count: 12_062 },
          { title: 'Endymion', stars: 4.6, count: 11_059 },
        ],
        'Endymion',
      ),
    ).toEqual({ stars: 4.6, count: 11_059 })
  })

  test('is never a boxed set, a collection or a study guide', () => {
    expect(
      mostRatedOf(
        [
          { title: 'Wool Trilogy 3 Books Collection Set By Hugh Howey', stars: 4.5, count: 34 },
          { title: 'The Silo Series Boxed Set: Wool, Shift, Dust', stars: 4.7, count: 5_919 },
          { title: 'Wool: The Silo Saga, Book 1', stars: 4.6, count: 54_005 },
        ],
        'Wool',
      ),
    ).toEqual({ stars: 4.6, count: 54_005 })
  })

  test('reads the book’s title without its subtitle or its article', () => {
    expect(
      mostRatedOf(
        [{ title: 'Dispossessed: A Novel', stars: 4.5, count: 9_274 }],
        'The Dispossessed: An Ambiguous Utopia',
      ),
    ).toEqual({ stars: 4.5, count: 9_274 })
  })

  // A volume listed under its saga's name first.
  test('takes a result holding the title when none opens on it', () => {
    expect(
      mostRatedOf(
        [{ title: 'Le Sablier Noir - Tome 1 Le Torque de Vezerim (1)', stars: 4.3, count: 31 }],
        'Le Torque de Vezerim',
      ),
    ).toEqual({ stars: 4.3, count: 31 })
  })

  // Amazon names no author beside a title: 4 readers of an art book once rated a comic.
  test('is not another book whose title holds it, told by too few readers', () => {
    const soulages = { title: 'Pierre Soulages, trois lumières', stars: 5, count: 4 }
    expect(mostRatedOf([soulages], 'Les Trois Lumières', 'Jean-Pierre Pécau')).toBeUndefined()
  })

  test('is told by its author when the store names one, however few rated it', () => {
    const held = { title: 'Le Sablier Noir - Le Torque de Vezerim', stars: 4, count: 3 }
    const ofAuthor = (author: string, count = 3) =>
      mostRatedOf([{ ...held, author, count }], 'Le Torque de Vezerim', 'Anne Martin')
    expect(ofAuthor('A. Martin')).toEqual({ stars: 4, count: 3 })
    expect(ofAuthor('Paul Durand', 5_000)).toBeUndefined()
  })

  test('is nothing when no result is the book', () => {
    expect(
      mostRatedOf([{ title: 'Artemis', stars: 4.2, count: 429 }], 'Project Hail Mary'),
    ).toBeUndefined()
  })
})

describe('a lookup kept', () => {
  // A book is looked up once: what was found stands for good.
  test('answers for good once a store was reached', () => {
    const lookup = { key: 'k', lookedUpAt: day(1) }
    expect(isLookupFresh(lookup, new Date(Date.UTC(2030, 0, 1)))).toBe(true)
  })

  test('that reached no store is tried again the next day', () => {
    const lookup = { key: 'k', lookedUpAt: day(1), unreachable: true as const }
    expect(isLookupFresh(lookup, new Date(day(1).getTime() + 3_600_000))).toBe(true)
    expect(isLookupFresh(lookup, day(2))).toBe(false)
  })
})

test('a book is keyed on its title, first author and language', () => {
  expect(ratingKeyOf({ title: 'Le Nom du vent', author: 'Patrick Rothfuss', language: 'fr' })).toBe(
    'nom-du-vent--patrick-rothfuss--fr',
  )
})

describe('the books Goodreads finds', () => {
  const found = (title: string, author: string, count = 1_000) => ({
    title,
    author,
    stars: 4,
    count,
  })

  test('are searched by title and author, then by title alone', () => {
    expect(goodreadsWordsOf({ title: 'Malice - Tome 1', author: 'John Gwynne' })).toEqual([
      'Malice - Tome 1 John Gwynne',
      'Malice John Gwynne',
      'Malice',
    ])
  })

  test('are those its author wrote, however the name is ordered or shortened', () => {
    const solaris = found('Solaris', 'Lem Stanislas')
    const guide = found('Solaris by Stanislaw Lem', 'BookRags')
    expect(writtenBy([guide, solaris], 'Stanislas Lem')).toEqual([solaris])
    const hobbit = found('The Hobbit', 'J.R.R. Tolkien')
    expect(writtenBy([hobbit], 'John Ronald Reuel Tolkien')).toEqual([hobbit])
  })

  test('are told by the surname, not by a suffix or an initial', () => {
    const leibowitz = found('A Canticle for Leibowitz', 'Walter M. Miller')
    expect(writtenBy([leibowitz], 'Walter M. Miller Jr.')).toEqual([leibowitz])
    expect(writtenBy([found('Fevre Dream', 'George R. R. Martin')], 'Tolkien, J.R.R.')).toEqual([])
  })

  test('are no boxed set, nor a title that only begins alike', () => {
    const set = found('Mistborn: The Final Empire — 3 Books Collection', 'Brandon Sanderson')
    const novel = found('The Final Empire (Mistborn, #1)', 'Brandon Sanderson')
    expect(namedInFull([set, novel], 'Mistborn: The Final Empire')).toEqual([set, novel])
    const mist = found('Mist', 'Brandon Sanderson', 30)
    const mistborn = found('Mistborn', 'Brandon Sanderson')
    expect(namedInFull([mistborn, mist], 'Mist')).toEqual([mist])
    expect(mostRatedOf([mistborn, mist], 'Mist')?.count).toBe(30)
  })

  test('are none when the author is unknown, or in an alphabet that is not read', () => {
    const book = found('Solaris', 'Stanisław Lem')
    expect(writtenBy([book], undefined)).toEqual([])
    expect(writtenBy([book], '村上春樹')).toEqual([])
  })

  test('are itself before the saga it belongs to, unless too few rated it', () => {
    const saga = found('Sweet Tooth, Volume 1', 'Jeff Lemire', 18_939)
    const itself = found('Sweet Tooth: The Return', 'Jeff Lemire', 1_232)
    expect(namedInFull([saga, itself], 'Sweet Tooth: The Return')).toEqual([itself])
    const stray = { ...itself, count: 3 }
    expect(namedInFull([saga, stray], 'Sweet Tooth: The Return')).toEqual([saga, stray])
  })
})

describe('the words a store is searched with', () => {
  // A store finds nothing for a saga's name and volume appended to the title.
  test('are the whole title, then its main title alone', () => {
    expect(
      searchWordsOf({
        title: 'Malice - Le Livre des Terres Bannies - Tome 1',
        author: 'John Gwynne',
      }),
    ).toEqual(['Malice - Le Livre des Terres Bannies - Tome 1 John Gwynne', 'Malice John Gwynne'])
  })

  test('are searched once for a title with no subtitle', () => {
    expect(searchWordsOf({ title: 'Project Hail Mary', author: 'Andy Weir' })).toEqual([
      'Project Hail Mary Andy Weir',
    ])
  })
})
