import { describe, expect, test } from 'bun:test'
import {
  isLookupFresh,
  mostRatedOf,
  ratingKeyOf,
  searchWordsOf,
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
