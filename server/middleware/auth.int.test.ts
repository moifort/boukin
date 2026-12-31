import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { OAuth2Client } from 'google-auth-library'
import { createApp, toWebHandler } from 'h3'
import { fakeDb, resetFakeFirestore } from '~/test/fake-firestore'
import { aGoogleKey, anIdToken } from '~/test/google-id-token'

const audience = 'https://shiori-server-1.europe-west3.run.app'
const scheduler = 'shiori-scheduler@shiori-polyforms.iam.gserviceaccount.com'
const deploy = 'shiori-deploy@shiori-polyforms.iam.gserviceaccount.com'

let settings: { adminCallers: string[]; selfUrl?: string; testUserEmails?: string[] } = {
  adminCallers: [],
}
mock.module('~/system/firebase', () => ({ db: fakeDb }))
let signedIn: Record<string, unknown> = {}
// The library's own verification, for the tests of what it refuses.
const verifierOf = getAuth
const given = async (_token: string): Promise<unknown> => signedIn
let verifyIdToken = given
mock.module('firebase-admin/auth', () => ({
  getAuth: () => ({ verifyIdToken: (token: string) => verifyIdToken(token) }),
}))
mock.module('~/utils/apollo', () => ({ warmApollo: () => {} }))
mock.module('~/system/config/index', () => ({ config: () => settings }))
const logger = await import('~/system/logger')
const lines: unknown[][] = []
const line = (level: string) => (message: string, context?: unknown) =>
  lines.push([level, message, context])
mock.module('~/system/logger', () => ({
  ...logger,
  createLogger: () => ({ info: line('info'), warn: line('warn'), error: line('error') }),
}))

// Google's certificates are the test's key; the verification itself is the
// library's, on the client the middleware holds.
const google = aGoogleKey('google-1')
const realCerts = OAuth2Client.prototype.getFederatedSignonCertsAsync
OAuth2Client.prototype.getFederatedSignonCertsAsync = async () =>
  ({ certs: { [google.kid]: google.pem }, format: 'PEM' }) as Awaited<ReturnType<typeof realCerts>>
afterAll(() => {
  OAuth2Client.prototype.getFederatedSignonCertsAsync = realCerts
})

const { default: auth } = await import('~/middleware/auth')

const call = (path: string, authorization?: string) =>
  toWebHandler(
    createApp()
      .use(auth)
      .use(path, () => 'ran'),
  )(
    new Request(`http://localhost${path}`, {
      method: 'POST',
      headers: authorization ? { authorization } : {},
    }),
  )

let fake = resetFakeFirestore()

beforeEach(() => {
  fake = resetFakeFirestore()
  lines.length = 0
  verifyIdToken = given
  settings = { adminCallers: [scheduler, deploy], selfUrl: audience }
})

describe('the /admin/* gate', () => {
  test('lets the scheduler and the deploy account in with a Google ID token', async () => {
    const asScheduler = await call('/admin/sync-audible', `Bearer ${anIdToken(google)}`)
    expect(asScheduler.status).toBe(200)
    expect(await asScheduler.text()).toBe('ran')
    const asDeploy = await call('/admin/migrate', `Bearer ${anIdToken(google, { email: deploy })}`)
    expect(asDeploy.status).toBe(200)
  })

  test('reads no Firestore document', async () => {
    for (let run = 0; run < 3; run++)
      expect((await call('/admin/refresh-discover', `Bearer ${anIdToken(google)}`)).status).toBe(
        200,
      )
    expect(fake.docReads).toBe(0)
    expect(fake.queryReads).toBe(0)
  })

  test('refuses a token for another audience, another account, forged, or none', async () => {
    const otherAudience = anIdToken(google, { aud: 'https://elsewhere.run.app' })
    const someone = anIdToken(google, { email: 'someone@gmail.com' })
    const unverified = anIdToken(google, { email_verified: false })
    const forged = anIdToken(aGoogleKey('google-1'))
    for (const authorization of [
      undefined,
      `Bearer ${otherAudience}`,
      `Bearer ${someone}`,
      `Bearer ${unverified}`,
      `Bearer ${forged}`,
    ])
      expect((await call('/admin/migrate', authorization)).status).toBe(401)
  })

  test('refuses everybody on a server that knows no caller', async () => {
    settings = { adminCallers: [], selfUrl: audience }
    expect((await call('/admin/migrate', `Bearer ${anIdToken(google)}`)).status).toBe(401)
  })

  test('refuses what was the static admin token', async () => {
    expect((await call('/admin/migrate', 'Bearer static-admin-token')).status).toBe(401)
  })
})

describe('the copies of lost covers', () => {
  test('are served to an image loader, which sends no token', async () => {
    expect((await call('/covers/0123456789abcdef0123456789abcdef')).status).toBe(200)
  })
})

describe('the email a reader’s request carries', () => {
  const emailCarried = async (token: Record<string, unknown>) => {
    signedIn = { uid: 'u1', ...token }
    let context: { userId?: unknown; userEmail?: string } = {}
    const response = await toWebHandler(
      createApp()
        .use(auth)
        .use('/graphql', (event) => {
          context = event.context
          return 'ran'
        }),
    )(
      new Request('http://localhost/graphql', {
        method: 'POST',
        headers: { authorization: 'Bearer reader' },
      }),
    )
    return { status: response.status, userId: context.userId, email: context.userEmail }
  }

  test.each(['apple.com', 'google.com'])('is the one %s confirmed', async (provider) => {
    settings.testUserEmails = []
    expect(
      await emailCarried({
        email: 'reader@example.com',
        email_verified: true,
        firebase: { sign_in_provider: provider },
      }),
    ).toEqual({ status: 200, userId: 'u1', email: 'reader@example.com' })
  })

  test.each([false, undefined])('is absent until confirmed (%p)', async (confirmed) => {
    settings.testUserEmails = ['tester@example.com']
    for (const email of ['reader@example.com', 'tester@example.com'])
      expect(
        await emailCarried({
          email,
          email_verified: confirmed,
          firebase: { sign_in_provider: 'google.com' },
        }),
      ).toEqual({ status: 200, userId: 'u1', email: undefined })
  })

  test('is kept for a test reader, who signs in with a password', async () => {
    settings.testUserEmails = ['tester@example.com']
    expect(
      await emailCarried({
        email: 'tester@example.com',
        email_verified: false,
        firebase: { sign_in_provider: 'password' },
      }),
    ).toEqual({ status: 200, userId: 'u1', email: 'tester@example.com' })
  })
})

describe('the gate of the readers', () => {
  // The verification is firebase-admin's own, its keys downloaded from this machine.
  const app = initializeApp({ projectId: 'sample' })
  let answer: () => Response
  const keys = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => answer() })
  const keysFrom = (url: string) => {
    const { idTokenVerifier } = verifierOf(app) as unknown as {
      idTokenVerifier: { signatureVerifier: { keyFetcher: Record<string, unknown> } }
    }
    Object.assign(idTokenVerifier.signatureVerifier.keyFetcher, {
      clientCertUrl: url,
      publicKeys: undefined,
    })
  }
  const aReaderToken = (claims: Record<string, unknown> = {}, key = google) =>
    anIdToken(key, {
      iss: 'https://securetoken.google.com/sample',
      aud: 'sample',
      sub: 'reader-1',
      firebase: { sign_in_provider: 'apple.com' },
      ...claims,
    })
  const asked = async (token?: string) => {
    const { status, statusText } = await call('/library', token && `Bearer ${token}`)
    return { status, statusText, lines }
  }
  const refused = (reason: string, statusText = 'Invalid token') => ({
    status: 401,
    statusText,
    lines: [['info', 'reader refused', { reason }]],
  })

  beforeEach(() => {
    verifyIdToken = (token) => verifierOf(app).verifyIdToken(token)
    answer = () => Response.json({ [google.kid]: google.pem })
    keysFrom(keys.url.href)
  })
  afterAll(async () => {
    await keys.stop(true)
    await deleteApp(app)
  })

  test('lets a reader in without a line', async () => {
    expect(await asked(aReaderToken())).toMatchObject({ status: 200, lines: [] })
  })

  test('says a token is missing', async () => {
    expect(await asked()).toEqual(refused('missing-token', 'Missing bearer token'))
  })

  test('says a token has expired', async () => {
    const past = Math.floor(Date.now() / 1000) - 7200
    expect(await asked(aReaderToken({ iat: past, exp: past + 3600 }))).toEqual(refused('expired'))
  })

  test.each([
    ['signed by another key', () => aReaderToken({}, aGoogleKey('google-1'))],
    ['signed by a key Google does not name', () => aReaderToken({}, aGoogleKey('google-9'))],
    ['of another project', () => aReaderToken({ aud: 'elsewhere' })],
    ['that is no token', () => 'garbage'],
  ])('says a token %s is invalid', async (_, token) => {
    expect(await asked(token())).toEqual(refused('invalid'))
  })

  test("tells Google's keys it could not download from a bad token", async () => {
    answer = () => new Response('down', { status: 500 })
    expect(await asked(aReaderToken())).toEqual(refused('certificates-unavailable'))
    lines.length = 0
    // Nothing listens there any more.
    const closed = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response() })
    const { href } = closed.url
    await closed.stop(true)
    keysFrom(href)
    expect(await asked(aReaderToken())).toEqual(refused('certificates-unavailable'))
  })

  test('says a password sign-in is not allowed, without its email', async () => {
    const byPassword = aReaderToken({
      email: 'reader@example.com',
      firebase: { sign_in_provider: 'password' },
    })
    settings.testUserEmails = []
    expect(await asked(byPassword)).toEqual(
      refused('sign-in-not-allowed', 'Sign-in method not allowed'),
    )
  })
})
