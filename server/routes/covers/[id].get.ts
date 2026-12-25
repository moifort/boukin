import { CoverCopyId } from '~/domain/cover-copy/primitives'
import { CoverCopyQuery } from '~/domain/cover-copy/query'
import * as firebase from '~/system/firebase'

/**
 * An image drawn from the server's own copy, once its source is gone
 * (`lostCoversDrawnFromCopies`).
 *
 * Public: an image loader sends no token, and what it leads to was a public
 * image. The address lasts while the signed one behind it does not, so an app may
 * keep it. An image whose source answers again is sent back there.
 */
export default defineEventHandler(async (event) => {
  const param = getRouterParam(event, 'id') ?? ''
  if (!/^[0-9a-f]{32}$/.test(param)) throw createError({ statusCode: 404 })
  await firebase.ensureFirebase?.()
  const address = await CoverCopyQuery.imageBehind(CoverCopyId(param))
  if (address === 'not-found') throw createError({ statusCode: 404 })
  // Under the quarter of an hour a reused signature has left at least.
  setResponseHeader(event, 'cache-control', 'public, max-age=600')
  return sendRedirect(event, address, 302)
})
