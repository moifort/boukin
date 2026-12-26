import { config } from '~/system/config/index'
import { signEs256 } from '~/system/es256'
import { createLogger } from '~/system/logger'

const logger = createLogger('appstore-connect')

export namespace AppStoreConnect {
  // Shiori's record on App Store Connect, whose TestFlight testers a sign-in is checked against.
  const SHIORI_APP_ID = '6811938144'

  // How long the whole tester listing may take: a request of an account without a
  // subscription waits on it, so a hanging App Store Connect must not hang the app.
  const TESTER_LISTING_TIMEOUT_MS = 5_000

  // The email of every TestFlight tester of the app, internal and external groups alike,
  // as App Store Connect holds it. Undefined when the API key is not configured. Throws on
  // any failed page, and on a listing that outlasts its timeout, rather than answering a
  // partial list: a list short of a tester would end that tester's Premium.
  export const testerEmails = async (
    timeoutMs = TESTER_LISTING_TIMEOUT_MS,
  ): Promise<string[] | undefined> => {
    const { ascIssuerId, ascKeyId, ascPrivateKey } = config()
    if (!ascIssuerId || !ascKeyId || !ascPrivateKey) return undefined

    const jwt = apiToken(ascIssuerId, ascKeyId, ascPrivateKey)
    const signal = AbortSignal.timeout(timeoutMs)
    const emails: string[] = []
    let next: string | undefined =
      `https://api.appstoreconnect.apple.com/v1/betaTesters?filter[apps]=${SHIORI_APP_ID}` +
      '&fields[betaTesters]=email&limit=200'
    while (next) {
      const response = await fetch(next, { headers: { authorization: `Bearer ${jwt}` }, signal })
      if (!response.ok) {
        logger.error('betaTesters request failed', { status: response.status })
        throw new Error(`App Store Connect betaTesters answered ${response.status}`)
      }
      const page = (await response.json()) as {
        data: { attributes: { email?: string | null } }[]
        links?: { next?: string }
      }
      for (const tester of page.data)
        if (tester.attributes.email) emails.push(tester.attributes.email)
      next = page.links?.next
    }
    return emails
  }

  // A short-lived App Store Connect API token: ES256 over the issuer and key
  // ids, signed with the .p8 private key.
  const apiToken = (issuerId: string, keyId: string, privateKey: string): string => {
    const now = Math.floor(Date.now() / 1000)
    return signEs256(
      { alg: 'ES256', kid: keyId, typ: 'JWT' },
      { iss: issuerId, iat: now, exp: now + 10 * 60, aud: 'appstoreconnect-v1' },
      privateKey,
    )
  }
}
