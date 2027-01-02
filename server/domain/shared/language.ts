// The languages the app is localized into, by primary subtag: the app's Brazilian
// Portuguese (`pt-BR`) is `pt` here. Adding one is filling in strings, which the
// typecheck lists: every `Record<Language, …>` names them all. Used to pick the language of whatever the backend
// renders for the client (AI scan text, the served changelog, the alerts): the
// one the reader's account holds (`languageOfReader`, `UserQuery.languageOf`),
// itself taken from the `Accept-Language` of the request that created it.
export const SUPPORTED_LANGUAGES = ['fr', 'en', 'de', 'es', 'it', 'pt'] as const

export type Language = (typeof SUPPORTED_LANGUAGES)[number]

// Resolve an `Accept-Language` header to a supported language. Reads only the
// primary subtag of the first listed language (`fr-CH,fr;q=0.9` -> `fr`) and falls
// back to English for anything unsupported. The language of an edition is one such
// list, of a single entry.
export const languageFrom = (acceptLanguage: string | undefined): Language => {
  const primary = acceptLanguage?.split(',')[0]?.trim().split('-')[0]?.toLowerCase()
  return SUPPORTED_LANGUAGES.includes(primary as Language) ? (primary as Language) : 'en'
}

const frenchNames = new Intl.DisplayNames(['fr'], { type: 'language' })

/** A language named in French, as a prompt says it. Portuguese is Brazil's, the
 *  one the app is written in and whose stores are asked. */
export const languageInPrompt = (language: string): string =>
  (language === 'pt' ? 'portugais du Brésil' : frenchNames.of(language)) ?? language

/** The language of a request, read straight off the event. Only the profile's
 *  own writes and `languageOfReader`'s fallback read it: a resolver asks
 *  `languageOfReader`, which answers the account's.
 *
 *  Reads the header itself rather than through `getHeader`, a Nitro auto-import
 *  that the schema executed outside a server — the feature tests — does not
 *  have. An event with no request, which is what those tests pass, answers
 *  English like a request with no header. */
export const languageOf = (
  event: { node?: { req?: { headers?: { 'accept-language'?: string } } } } | undefined,
): Language => languageFrom(event?.node?.req?.headers?.['accept-language'])
