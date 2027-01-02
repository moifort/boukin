import { describe, expect, test } from 'bun:test'
import {
  isPutForward,
  isRecommendable,
  recommendationAlertOf,
} from '~/domain/recommendation/business-rules'
import type { Language } from '~/domain/shared/language'
import { AuthorName, BookTitle } from '~/domain/shared/primitives'

const now = new Date('2026-11-30T12:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000)

describe('a book that may be recommended', () => {
  test('is read and shared', () => {
    expect(isRecommendable({ status: 'read', hidden: false })).toBe(true)
    expect(isRecommendable({ status: 'reading', hidden: false })).toBe(false)
    expect(isRecommendable({ status: 'read', hidden: true })).toBe(false)
  })
})

describe('a recommendation put forward', () => {
  test('stays thirty days, until taken up or turned down', () => {
    const open = {
      sentAt: daysAgo(1),
      inLibrary: false,
      known: false,
      wished: false,
      awaited: false,
    }
    expect(isPutForward({ ...open, sentAt: daysAgo(29) }, now)).toBe(true)
    expect(isPutForward({ ...open, sentAt: daysAgo(31) }, now)).toBe(false)
    expect(isPutForward({ ...open, inLibrary: true }, now)).toBe(false)
    expect(isPutForward({ ...open, known: true }, now)).toBe(false)
    expect(isPutForward({ ...open, wished: true }, now)).toBe(false)
    expect(isPutForward({ ...open, awaited: true }, now)).toBe(false)
    expect(isPutForward({ ...open, dismissedAt: now }, now)).toBe(false)
  })
})

describe('the push', () => {
  const book = (author: string) => ({
    title: BookTitle('Projet Dernière Chance'),
    authors: [AuthorName(author)],
  })

  test('names the sender and elides before a vowel', () => {
    expect(recommendationAlertOf('fr', 'Sophie', book('Andy Weir'))).toEqual({
      title: 'Sophie',
      body: "Je te conseille Projet Dernière Chance, d'Andy Weir.",
    })
    expect(recommendationAlertOf('fr', 'Sophie', book('Hugh Howey')).body).toBe(
      'Je te conseille Projet Dernière Chance, de Hugh Howey.',
    )
    expect(recommendationAlertOf('en', undefined, book('Andy Weir'))).toEqual({
      title: 'A friend',
      body: 'I recommend Projet Dernière Chance, by Andy Weir.',
    })
  })

  test('is written in each language, with the author or without', () => {
    const bodyIn = (language: Language) =>
      recommendationAlertOf(language, 'Sophie', book('Andy Weir')).body
    expect(bodyIn('de')).toBe('Ich empfehle dir Projet Dernière Chance von Andy Weir.')
    expect(bodyIn('es')).toBe('Te recomiendo Projet Dernière Chance, de Andy Weir.')
    expect(bodyIn('it')).toBe('Ti consiglio Projet Dernière Chance, di Andy Weir.')
    expect(bodyIn('pt')).toBe('Recomendo para você: Projet Dernière Chance, de Andy Weir.')
    const unsigned = { title: BookTitle('Projet Dernière Chance'), authors: [] }
    expect(recommendationAlertOf('de', undefined, unsigned)).toEqual({
      title: 'Ein Freund',
      body: 'Ich empfehle dir Projet Dernière Chance.',
    })
  })
})
