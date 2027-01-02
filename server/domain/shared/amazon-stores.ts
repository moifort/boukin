import type { BookLanguage } from '~/domain/book/types'

/** The Amazon store that sells the books of each language: where a printed
 *  volume's release day is read, and named in a prompt so the model looks it
 *  up there. */
export const AMAZON_STORES: Partial<Record<BookLanguage, string>> = {
  fr: 'amazon.fr',
  en: 'amazon.com',
  de: 'amazon.de',
  es: 'amazon.es',
  it: 'amazon.it',
  pt: 'amazon.com.br',
  nl: 'amazon.nl',
  pl: 'amazon.pl',
  sv: 'amazon.se',
  tr: 'amazon.com.tr',
  ja: 'amazon.co.jp',
}

/** The Amazon Associates tag every link to amazon.fr carries. It belongs to
 *  that store alone: a tag is bound to one store and pays nothing on another. */
export const AMAZON_FR_ASSOCIATE_TAG = 'polyforms09-21'
