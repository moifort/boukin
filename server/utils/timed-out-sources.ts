import { AsyncLocalStorage } from 'node:async_hooks'

/** The outside sources a lookup may ask several times for one book. */
type Source = 'bnf' | 'open-library-search'

const lookups = new AsyncLocalStorage<Set<Source>>()

/** Run the lookup of one book remembering which sources ran out of time, so its
 *  later steps do not wait on them again. A lookup run inside another shares
 *  its memory.
 *
 *  The memory lasts one book, never a whole request: a nightly pass describes
 *  hundreds of them in one, and a single slow answer must not take the source
 *  away from all the others. */
export const withTimeoutsRemembered = <T>(lookup: () => Promise<T>): Promise<T> =>
  lookups.getStore() ? lookup() : lookups.run(new Set(), lookup)

/** For a timeout: an empty answer or an ordinary refusal costs no wait, and says
 *  nothing of the next search. Outside a lookup nothing is remembered. */
export const rememberTimeout = (source: Source) => {
  lookups.getStore()?.add(source)
}

/** For a 429, which does speak of the next search: the source asks to be left
 *  alone, so the later steps skip it as they skip a slow one. */
export const rememberThrottling = rememberTimeout

/** Whether this lookup already waited on the source in vain, or was told by it
 *  to stop asking. */
export const hasTimedOut = (source: Source): boolean => lookups.getStore()?.has(source) ?? false
