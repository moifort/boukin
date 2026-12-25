import { describe, expect, test } from 'bun:test'
import { recommenderKeyOf } from '~/domain/book/primitives'
import type { Book, RecommenderKey } from '~/domain/book/types'
import { peopleNamedIn, withPictures } from '~/domain/person/business-rules'
import type { ObjectPath } from '~/system/object-store/types'

type Named = Pick<Book, 'recommendation' | 'gift'>

const recommendedBy = (name: string) => ({ recommendation: { recommenderName: name } }) as Named
const givenBy = (name: string) => ({ gift: { giverName: name } }) as Named

const named = (given: Partial<Parameters<typeof peopleNamedIn>[0]>) =>
  peopleNamedIn({
    books: [],
    wishlistRecommenders: [],
    accountKeys: new Set<RecommenderKey>(),
    friends: [],
    ...given,
  }).map(({ key: _, ...person }) => person)

describe('the people the reader may name', () => {
  test('are counted for each part, the most named first', () => {
    expect(
      named({
        books: [
          recommendedBy('Marc Dubois'),
          { ...recommendedBy('Sophie'), ...givenBy('Marc Dubois') },
          givenBy('Marc Dubois'),
        ],
      }),
    ).toEqual([
      { name: 'Marc Dubois', recommended: 1, gave: 2, isAccount: false },
      { name: 'Sophie', recommended: 1, gave: 0, isAccount: false },
    ] as never)
  })

  test('count the wishlist with the shelf', () => {
    expect(
      named({ books: [recommendedBy('@lea')], wishlistRecommenders: ['@lea', '@marc'] }),
    ).toMatchObject([
      { name: '@lea', recommended: 2, isAccount: true },
      { name: '@marc', recommended: 1, isAccount: true },
    ])
  })

  test('are one whatever the accents and the case, under the usual spelling', () => {
    expect(
      named({ books: [recommendedBy('lea'), recommendedBy('Léa'), givenBy('Léa')] }),
    ).toMatchObject([{ name: 'Léa', recommended: 2, gave: 1 }])
  })

  test('leave out a recommendation or a gift that names nobody', () => {
    const wordsAlone = { recommendation: { comment: 'Lis-le' }, gift: { message: 'Bravo' } }
    expect(named({ books: [wordsAlone as Named, {}] })).toEqual([])
  })

  test('hold every friend, the ones never named last', () => {
    const alice = { kind: 'hero', hero: 'alice' } as const
    expect(
      named({
        books: [recommendedBy('Marc Dubois'), givenBy('camille')],
        friends: [{ firstName: 'Hugo' }, { firstName: 'Camille', avatar: alice }],
      }),
    ).toEqual([
      { name: 'Camille', recommended: 0, gave: 1, isAccount: false, avatar: alice },
      { name: 'Marc Dubois', recommended: 1, gave: 0, isAccount: false },
      { name: 'Hugo', recommended: 0, gave: 0, isAccount: false },
    ] as never)
  })

  test('never lend a friend’s avatar to a fuller name', () => {
    const people = named({
      books: [recommendedBy('Camille Martin')],
      friends: [{ firstName: 'Camille', avatar: { kind: 'hero', hero: 'alice' } }],
    })
    expect(people.find(({ name }) => String(name) === 'Camille Martin')?.avatar).toBeUndefined()
  })

  test('draw two friends of one first name once, with neither avatar', () => {
    expect(
      named({
        friends: [
          { firstName: 'Camille', avatar: { kind: 'hero', hero: 'alice' } },
          { firstName: 'Camille', avatar: { kind: 'hero', hero: 'merlin' } },
          { firstName: ' ' },
        ],
      }),
    ).toEqual([{ name: 'Camille', recommended: 0, gave: 0, isAccount: false }] as never)
  })

  test('tell an account met on a screenshot from a person', () => {
    expect(
      named({
        books: [recommendedBy('Bookish Léa'), recommendedBy('Marc')],
        accountKeys: new Set([recommenderKeyOf('Bookish Léa')]),
      }),
    ).toMatchObject([
      { name: 'Bookish Léa', isAccount: true },
      { name: 'Marc', isAccount: false },
    ])
  })

  test('are friends rather than an account, even two of one first name', () => {
    expect(
      named({
        friends: [{ firstName: 'Camille' }, { firstName: 'Camille' }],
        accountKeys: new Set([recommenderKeyOf('Camille')]),
      }),
    ).toMatchObject([{ name: 'Camille', isAccount: false }])
  })

  test('wear the picture their account was found to have, a person never', () => {
    const people = peopleNamedIn({
      books: [recommendedBy('@lea'), recommendedBy('Marc')],
      wishlistRecommenders: [],
      accountKeys: new Set(),
      friends: [],
    })
    const catalogues = ['@lea', 'Marc'].map((name) => ({
      key: recommenderKeyOf(name),
      avatarPath: `influencers/${name}` as ObjectPath,
    }))
    expect(withPictures(people, catalogues)).toEqual([
      {
        name: '@lea',
        recommended: 1,
        gave: 0,
        isAccount: true,
        picturePath: 'influencers/@lea',
      },
      { name: 'Marc', recommended: 1, gave: 0, isAccount: false },
    ] as never)
  })
})
