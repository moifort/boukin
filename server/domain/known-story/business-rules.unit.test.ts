import { describe, expect, test } from 'bun:test'
import { knownStoryKeyOf, standInsOf, volumesKnownIn } from '~/domain/known-story/business-rules'
import type { KnownStory, Story } from '~/domain/known-story/types'
import { SeriesName, VolumeNumber } from '~/domain/series/primitives'
import { AuthorName, BookTitle, UserId } from '~/domain/shared/primitives'

const howey = [AuthorName('Hugh Howey')]

const known = (title: string, more: Partial<Story> = {}): KnownStory => {
  const story = { title: BookTitle(title), authors: howey, ...more }
  return {
    ...story,
    userId: UserId('reader'),
    key: knownStoryKeyOf(story),
    how: 'watched',
    knownAt: new Date('2027-01-01'),
  }
}

describe('the key of a known story', () => {
  test('is its title and first author, folded', () => {
    expect(String(knownStoryKeyOf(known('Silo')))).toBe('silo--hugh-howey')
  })

  test('tells apart two titles a slug keeps nothing of, without a separator of ids', () => {
    const keys = ['火花', '人間失格', 'a/b~c'].map((title) => String(knownStoryKeyOf(known(title))))

    expect(new Set(keys).size).toBe(3)
    expect(keys.some((key) => /[/~]/.test(key))).toBe(false)
  })
})

describe('the books a known story stands for', () => {
  test('are one for each of its titles', () => {
    const titles = standInsOf([
      known('Silo', { originalTitle: BookTitle('Wool') }),
      known('Outresable'),
    ])
    expect(titles.map(({ title }) => String(title))).toEqual(['Silo', 'Wool', 'Outresable'])
  })

  test('are one when both titles fold alike, none for a title folding to nothing', () => {
    expect(standInsOf([known('Silo', { originalTitle: BookTitle('SILO') })])).toHaveLength(1)
    expect(standInsOf([known('火花')])).toEqual([])
  })
})

describe('the volumes known in a saga', () => {
  const listed = [
    { number: VolumeNumber(1), title: 'Silo' },
    { number: VolumeNumber(2), title: 'Silo : Origines' },
  ]
  const saga = { name: 'Silo', author: 'Hugh Howey' }

  test('are told by the saga and the number, or by the title', () => {
    const numbered = known('Tome deux', {
      series: { name: SeriesName('Silo'), volume: VolumeNumber(2) },
    })

    expect(volumesKnownIn(saga, [], standInsOf([numbered])).map(Number)).toEqual([2])
    expect(volumesKnownIn(saga, listed, standInsOf([known('Silo')])).map(Number)).toEqual([1])
  })

  test('are none for another author of the same title', () => {
    const other = { name: 'Silo', author: 'Someone Else' }
    expect(volumesKnownIn(other, listed, standInsOf([known('Silo')]))).toEqual([])
  })
})
