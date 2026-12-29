import { describe, expect, test } from 'bun:test'
import { Isbn13 } from '~/domain/book/primitives'
import { releaseKeyOf } from '~/domain/release/business-rules'
import { AuthorName, BookTitle, PersonName } from '~/domain/shared/primitives'
import type { UserId } from '~/domain/shared/types'
import {
  isHeldFormat,
  recommendationOf,
  recommendedAs,
  releaseIdentityOf,
  releaseShownOf,
  rewishedOf,
  sharedWishOf,
  wishedFormatOf,
  wishIdOf,
} from '~/domain/wish/business-rules'
import type { Wish, WishOrigin } from '~/domain/wish/types'

const wished = (overrides: Partial<Wish> = {}): Wish => {
  const book = { title: BookTitle('Piranesi'), authors: [AuthorName('Susanna Clarke')] }
  return {
    ...book,
    id: wishIdOf('bob' as UserId, book),
    userId: 'bob' as UserId,
    format: 'book',
    origin: { kind: 'friend', label: 'Camille' },
    wishedAt: new Date('2026-11-01'),
    ...overrides,
  }
}

describe('a wish described for its page', () => {
  test('shares the release of its edition, as any list showing it', () => {
    expect(releaseIdentityOf(wished({ language: 'fr' }), 'en').key).toBe(
      releaseKeyOf('Piranesi', 'Susanna Clarke', 'book', 'fr'),
    )
  })

  test('is described in the app’s language when it was wished in none', () => {
    expect(releaseIdentityOf(wished(), 'fr').language).toBe('fr')
  })

  test('is a recording’s release when a recording was wished for', () => {
    expect(releaseIdentityOf(wished({ format: 'audiobook' }), 'fr').format).toBe('audiobook')
  })

  test('is shown out, never looked for', () => {
    const shown = releaseShownOf(wished(), 'fr')
    expect(shown.state).toBe('available')
    expect(shown.watched).toBe(false)
  })

  test('is found as it was wished, for its store link', () => {
    expect(
      releaseShownOf(wished({ isbn13: '9782221251776' as Wish['isbn13'] }), 'fr').found,
    ).toEqual({
      title: BookTitle('Piranesi'),
      isbn13: '9782221251776' as Wish['isbn13'],
    })
  })
})

describe('a story wished for again', () => {
  const now = new Date('2026-12-22')
  const scan = { kind: 'scan', label: 'Altharic' } as const

  test('comes back to the top, credited to where it came from this time', () => {
    const rewished = rewishedOf(wished(), wished(), scan, now)
    expect(rewished.origin).toEqual(scan)
    expect(rewished.wishedAt).toEqual(now)
    expect(rewished.format).toBe('book')
  })

  test('in the other format, takes the recording and drops the printed edition’s ISBN', () => {
    const known = wished({ isbn13: Isbn13('9782070612758') })
    const rewished = rewishedOf(
      known,
      { ...known, format: 'audiobook', isbn13: undefined },
      scan,
      now,
    )
    expect(rewished.format).toBe('audiobook')
    expect(rewished.isbn13).toBeUndefined()
  })

  test('in the same format, keeps its edition, a manga counting as the book', () => {
    const known = wished({ isbn13: Isbn13('9782070612758') })
    const rewished = rewishedOf(known, wished({ format: 'manga' }), scan, now)
    expect(rewished.format).toBe('book')
    expect(rewished.isbn13).toEqual(known.isbn13)
  })
})

describe('who recommended a book wished for', () => {
  const now = new Date('2026-12-26')
  const marie = { recommenderName: PersonName('Marie') }

  test('stays the reader’s word when the story is wished for again', () => {
    const known = wished({ recommendation: marie })
    const again = rewishedOf(known, wished(), { kind: 'scan', label: 'Altharic' }, now)
    expect(again.recommendation).toEqual(marie)
  })

  test('stays whom the first origin named when the new one names nobody', () => {
    const scanned = wished({ origin: { kind: 'scan', label: 'Altharic' } })
    const again = rewishedOf(scanned, wished(), { kind: 'award', label: 'Hugo 2022' }, now)
    expect(again.recommendation).toEqual({ recommenderName: PersonName('Altharic') })
  })

  test('keeps the first friend’s name beside the reader’s words alone', () => {
    const comment = 'Lis-le.' as never
    const again = rewishedOf(
      wished({ recommendation: { comment } }),
      wished(),
      { kind: 'discovery' },
      now,
    )
    expect(again.recommendation).toEqual({ recommenderName: PersonName('Camille'), comment })
  })

  test('signs the words about a friend before another is behind the book', () => {
    const comment = 'Lis-le.' as never
    const known = wished({ recommendation: { comment } })
    const recommendedOnceFrom = (origin: WishOrigin) =>
      rewishedOf(known, wished(), origin, now).recommendation
    expect(recommendedOnceFrom({ kind: 'scan', label: 'Altharic' })).toEqual({
      recommenderName: PersonName('Camille'),
      comment,
    })
    expect(recommendedOnceFrom({ kind: 'friend', label: 'Camille' })).toEqual({ comment })
  })

  test('says whom a scan named beside the reader’s words, and nobody for a blank', () => {
    const comment = 'Lis-le.' as never
    const scanned = (label: string) =>
      wished({ origin: { kind: 'scan', label }, recommendation: { comment } })
    expect(recommendationOf(scanned('Altharic'))).toEqual({
      recommenderName: PersonName('Altharic'),
      comment,
    })
    expect(recommendationOf(scanned('   '))).toEqual({ comment })
  })

  test('is not an award', () => {
    const known = wished({ origin: { kind: 'award', label: 'Hugo 2022' } })
    expect(rewishedOf(known, wished(), { kind: 'discovery' }, now).recommendation).toBeUndefined()
  })

  test('taken back, takes the scan’s name with it and leaves the friend’s', () => {
    const scanned = wished({ origin: { kind: 'scan', label: 'Altharic' } })
    expect(recommendedAs(scanned, undefined).origin).toEqual({ kind: 'scan' })
    const shared = wished({ origin: { kind: 'scan', label: 'Altharic', sharedOn: 'tiktok' } })
    expect(recommendedAs(shared, marie).origin).toEqual({ kind: 'scan', sharedOn: 'tiktok' })
    const friends = recommendedAs(wished({ recommendation: marie }), undefined)
    expect(friends.recommendation).toBeUndefined()
    expect(friends.origin.label).toBe('Camille')
  })

  test('never reaches a friend', () => {
    expect(sharedWishOf(wished({ recommendation: marie }))).not.toHaveProperty('recommendation')
  })
})

describe('a friend’s book wished for from a section of the "+ Ajouter"', () => {
  test('keeps the friend’s format when nothing, or that section, is asked', () => {
    expect(wishedFormatOf('manga')).toBe('manga')
    expect(wishedFormatOf('manga', 'book')).toBe('manga')
    expect(isHeldFormat('manga', 'book')).toBe(true)
  })

  test('takes the other format when the other section is chosen', () => {
    expect(wishedFormatOf('book', 'audiobook')).toBe('audiobook')
    expect(wishedFormatOf('audiobook', 'book')).toBe('book')
    expect(isHeldFormat('book', 'audiobook')).toBe(false)
  })
})
