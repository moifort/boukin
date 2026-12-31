import type { DecodedIdToken } from 'firebase-admin/auth'
import { createError, defineEventHandler, getHeader } from 'h3'
import { UserId } from '~/domain/shared/primitives'
import { type ReaderRefusal, readerRefusalOf } from '~/system/auth/firebase-id-token'
import { admitAdminCaller } from '~/system/auth/google-id-token'
import { confirmedEmailOf, isSignInAllowed } from '~/system/auth/password-sign-in'
import { config } from '~/system/config'
import * as firebase from '~/system/firebase'
import { createLogger } from '~/system/logger'
import { ensureDomainsInstrumented } from '~/system/sentry/runtime'
import { warmApollo } from '~/utils/apollo'

const logger = createLogger('auth')

/** One line per refusal, with its reason alone: never the token, the account nor the
 *  library's message, which may quote a claim. */
const refuseReader = (reason: ReaderRefusal, statusMessage: string) => {
  logger.info('reader refused', { reason })
  return createError({ statusCode: 401, statusMessage })
}

export default defineEventHandler(async (event) => {
  const path = event.path ?? ''

  // Admin endpoints: a Google ID token minted for one of the allowed service
  // accounts (Cloud Scheduler, Cloud Tasks, the Deploy workflow), never a
  // Firebase user, and no shared secret.
  if (path.startsWith('/admin/')) {
    const authorization = getHeader(event, 'authorization')
    const { adminCallers, selfUrl } = config()
    const verdict = await admitAdminCaller({
      authorization,
      audience: selfUrl,
      callers: adminCallers,
    })
    if (typeof verdict === 'string') {
      // Google's certificates unreachable is ours to see; a wrong token is the
      // internet knocking, logged without reaching Sentry.
      if (verdict === 'certificates-unavailable')
        logger.warn('admin caller not verifiable', { path, verdict })
      else logger.info('admin caller refused', { path, verdict })
      throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
    }
    await Promise.all([firebase.ensureFirebase?.(), ensureDomainsInstrumented()])
    return
  }

  // Public app configuration: read by the update gate, possibly signed out.
  if (path === '/app-config' || path.startsWith('/app-config?')) return

  // The page an invitation link opens. Public by nature — whoever taps the link
  // is not signed in, and may not have an account at all — and it gives nothing
  // away: the code is already in their URL, and the page neither names the
  // reader who invited them nor spends the invitation.
  if (path.startsWith('/invite/')) return

  // What tells iOS that this host's invitation links open the app. Apple
  // fetches it from its own CDN with no credentials of anybody's, and it says
  // nothing a reader could not read off the App Store listing.
  if (path === '/.well-known/apple-app-site-association') return
  // The same for Android's App Links, which Google's verifier fetches without credentials.
  if (path === '/.well-known/assetlinks.json') return

  // App Store Server Notifications. Apple calls this with no bearer token of
  // ours; its proof of origin is the JWS signature on the payload, which the
  // route verifies against Apple's root certificates before acting on anything.
  if (path.startsWith('/apple/notifications')) return

  // The server's copy of an image whose source is gone. Image loaders send no
  // token, and the picture was public where it came from.
  if (path.startsWith('/covers/')) return

  // Development object store: the signed URL is the credential, exactly as it is
  // on the real bucket, and the routes behind it only exist in a dev build.
  if (import.meta.dev && path.startsWith('/dev/storage/')) return

  // Everything else (incl. /graphql): require a valid Firebase ID token.
  const auth = getHeader(event, 'authorization')

  // Dev-only: let a browser reach Apollo Sandbox without a Firebase token.
  // import.meta.dev is compile-time, so this block is tree-shaken out of prod builds.
  if (import.meta.dev && !auth) {
    const devUserId = config().devUserId
    if (!devUserId)
      throw createError({
        statusCode: 401,
        statusMessage: 'Dev auth bypass needs NITRO_DEV_USER_ID in .env (a Firebase UID)',
      })
    await firebase.ensureFirebase?.()
    event.context.userId = UserId(devUserId)
    return
  }

  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null
  if (!token) throw refuseReader('missing-token', 'Missing bearer token')

  // Overlap GraphQL schema + Apollo startup with Firebase Auth's certificate fetch.
  if (path === '/graphql' || path.startsWith('/graphql?')) warmApollo()

  const [, { getAuth }] = await Promise.all([
    firebase.ensureFirebase?.(),
    import('firebase-admin/auth'),
  ])

  let decoded: DecodedIdToken
  try {
    decoded = await getAuth().verifyIdToken(token)
  } catch (error) {
    throw refuseReader(readerRefusalOf(error), 'Invalid token')
  }
  // A password sign-in is the iOS end-to-end run's alone: refused for every other email.
  const allowed = isSignInAllowed({
    provider: decoded.firebase.sign_in_provider,
    email: decoded.email,
    testUserEmails: config().testUserEmails,
  })
  if (!allowed) throw refuseReader('sign-in-not-allowed', 'Sign-in method not allowed')
  event.context.userId = UserId(decoded.uid)
  // The sign-in's email, once confirmed (Apple's may be a relay): what tells a
  // TestFlight tester's account apart.
  const email = confirmedEmailOf(decoded)
  if (email) event.context.userEmail = email
})

declare module 'h3' {
  interface H3EventContext {
    userId?: ReturnType<typeof UserId>
    userEmail?: string
  }
}
