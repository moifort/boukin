import { describe, expect, test } from 'bun:test'
import {
  authorsAmongCredits,
  isContributorCredit,
  nameWithoutRole,
  personMatchKeyOf,
} from '~/domain/shared/author-credit'

describe('isContributorCredit', () => {
  test.each([
    'Walter Isaacson - introduction',
    'Danusia Stok - translator',
    'Anne Delcourt - traducteur',
    'Mathilde Montier — Translator',
    'Neil Gaiman – Foreword',
    'Jean Dupont (Préface)',
    'Jane Doe, editor',
    'John Smith - Introduction and notes',
    'Hans Müller - Übersetzer',
    'Marie Curie - postface',
    'Ana Lopez - traductora.',
    'André Markowicz - traduit du russe',
    'Danusia Stok - translator (Polish)',
    'Jean Dupont - préface et avant-propos',
    'John Smith (Ed.)',
    'Mathilde Montier—Translator',
  ])('%s is a credit', (name) => {
    expect(isContributorCredit(name)).toBe(true)
  })

  test.each([
    'Walter Isaacson',
    'Jean-Philippe Jaworski',
    'Isaacson, Walter',
    'Ursula K. Le Guin',
    'Joe Abercrombie',
    'Notes Smith',
    'Herbert Editorson',
    'Peter F. Hamilton',
    'Jean-Notes',
    'Marie-Intro Dupont',
  ])('%s is a name', (name) => {
    expect(isContributorCredit(name)).toBe(false)
  })
})

describe('nameWithoutRole', () => {
  test('takes the role out', () => {
    expect(nameWithoutRole('Walter Isaacson - introduction')).toBe('Walter Isaacson')
    expect(nameWithoutRole('Jean Dupont (Préface)')).toBe('Jean Dupont')
    expect(nameWithoutRole(' Robin Hobb ')).toBe('Robin Hobb')
    expect(nameWithoutRole('Jean Dupont - traduction - notes')).toBe('Jean Dupont')
    expect(nameWithoutRole('Jean Dupont (Traducteur) (Préface)')).toBe('Jean Dupont')
    expect(nameWithoutRole('Jean Dupont (Editor) - introduction')).toBe('Jean Dupont')
  })
})

describe('authorsAmongCredits', () => {
  test('drops the contributors when an author remains', () => {
    expect(
      authorsAmongCredits(['Fiodor Dostoïevski', 'André Markowicz - traducteur']),
    ).toEqual(['Fiodor Dostoïevski'])
    expect(authorsAmongCredits(['Walter Isaacson - introduction', 'Steve Jobs'])).toEqual([
      'Steve Jobs',
    ])
  })

  test('keeps the names without their role when every credit is tagged', () => {
    expect(authorsAmongCredits(['Danusia Stok - translator'])).toEqual(['Danusia Stok'])
  })

  test('keeps a name credited twice once', () => {
    expect(authorsAmongCredits(['Walter Isaacson', 'Walter Isaacson'])).toEqual([
      'Walter Isaacson',
    ])
  })

  test('keeps two people whose names differ by an initial', () => {
    expect(authorsAmongCredits(['A. Smith', 'L. Smith'])).toEqual(['A. Smith', 'L. Smith'])
  })

  test('leaves untagged authors alone', () => {
    expect(authorsAmongCredits(['Terry Pratchett', 'Neil Gaiman'])).toEqual([
      'Terry Pratchett',
      'Neil Gaiman',
    ])
  })
})

describe('personMatchKeyOf', () => {
  test('meets the spellings of one person', () => {
    const key = personMatchKeyOf('Walter Isaacson')
    expect(personMatchKeyOf('Walter Isaacson - introduction')).toBe(key)
    expect(personMatchKeyOf('Isaacson, Walter')).toBe(key)
    expect(personMatchKeyOf('WALTER ISAACSON')).toBe(key)
    expect(personMatchKeyOf('J.R.R. Tolkien')).toBe(personMatchKeyOf('JRR Tolkien'))
    expect(personMatchKeyOf('J. R. R. Tolkien')).toBe(personMatchKeyOf('JRR Tolkien'))
    expect(personMatchKeyOf('Émile Zola')).toBe(personMatchKeyOf('Emile Zola'))
    expect(personMatchKeyOf('A. J. Cronin')).toBe(personMatchKeyOf('AJ Cronin'))
    expect(personMatchKeyOf('Le Guin, Ursula K.')).toBe(personMatchKeyOf('Ursula K. Le Guin'))
    expect(personMatchKeyOf('村上春樹 - translator')).toBe(personMatchKeyOf('村上春樹'))
  })

  test('keeps two people apart', () => {
    expect(personMatchKeyOf('Walter Isaacson')).not.toBe(personMatchKeyOf('Walter Scott'))
  })

  test('keeps a name the slug keeps nothing of', () => {
    expect(personMatchKeyOf('村上春樹')).toBe('村上春樹')
  })
})
