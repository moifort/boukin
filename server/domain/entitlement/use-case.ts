import {
  earnsPremiumWelcome,
  needsTesterCheck,
  normalizedEmail,
  testerListHasAged,
} from '~/domain/entitlement/business-rules'
import { EntitlementCommand } from '~/domain/entitlement/command'
import { AppAccountToken } from '~/domain/entitlement/primitives'
import { EntitlementQuery } from '~/domain/entitlement/query'
import type { Entitlement } from '~/domain/entitlement/types'
import { QuotaCommand } from '~/domain/quota/command'
import type { UserId } from '~/domain/shared/types'
import { isAiSimulated } from '~/system/ai-origin'
import { Apple } from '~/system/apple'
import type { AppleTransaction } from '~/system/apple/types'
import { AppStoreConnect } from '~/system/appstore-connect'
import { config } from '~/system/config/index'
import { GooglePlay } from '~/system/google-play'
import type { PlaySubscription } from '~/system/google-play/types'
import { createLogger } from '~/system/logger'

const logger = createLogger('entitlement')

// The TestFlight tester list this instance last asked App Store Connect for, in flight or
// settled, failure included: concurrent checks share one listing, and an outage is asked
// about (and reported) once per window rather than on every request.
type TesterList = string[] | undefined | 'unavailable'
let lastTesterList: { askedAt: Date; answer: Promise<TesterList> } | undefined

const currentTesterList = (now: Date): Promise<TesterList> => {
  if (!lastTesterList || testerListHasAged(lastTesterList.askedAt, now)) {
    lastTesterList = {
      askedAt: now,
      answer: AppStoreConnect.testerEmails().catch((error) => {
        logger.warn('testflight tester check failed', { error })
        return 'unavailable' as const
      }),
    }
  }
  return lastTesterList.answer
}

// The accounts whose tester check this instance has settled, or is settling, and when.
const TESTER_SETTLED_MS = 10 * 60 * 1000
const MAX_SETTLED_TESTERS = 1_000
const settledTesters = new Map<
  UserId,
  { at: number; email: string | undefined; check: Promise<void> }
>()

// A transaction we can act on: signed by Apple, naming an account, and granting
// time (a one-off purchase would carry no expiry — there is none in this app, but
// the wire cannot promise that).
type SubscriptionTransaction = AppleTransaction & { expiresAt: Date; appAccountToken: string }

const grantsTime = (transaction: AppleTransaction): transaction is SubscriptionTransaction =>
  transaction.expiresAt !== undefined && transaction.appAccountToken !== undefined

// The Premium welcome goes to an account whose Premium has been paid for, never to a free
// trial. Every sync and every renewal passes here, so the grant keeps its own once-only guard
// rather than guessing a first payment from the event: the trial's sync grants nothing, the
// renewal that ends the trial grants it, and an account subscribed before the grant existed
// gets it on its next launch.
const welcomeIfPaid = async (userId: UserId, entitlement: Entitlement) => {
  if (earnsPremiumWelcome(entitlement, new Date())) await QuotaCommand.grantPremiumWelcome(userId)
}

// Record what the App Store sold and hand the Premium welcome when it is earned.
const recordAndWelcome = async (userId: UserId, transaction: SubscriptionTransaction) => {
  const entitlement = await EntitlementCommand.record(userId, transaction)
  await welcomeIfPaid(userId, entitlement)
  return entitlement
}

// What came of a notification, for our own log: never whose it was, nor its transaction.
type NotificationOutcome = 'applied' | 'unknown-account' | 'no-subscription'

type PlayGrant = PlaySubscription & { expiresAt: Date; accountToken: string }

const playGrantsTime = (subscription: PlaySubscription): subscription is PlayGrant =>
  subscription.expiresAt !== undefined && subscription.accountToken !== undefined

export namespace EntitlementUseCase {
  // Take the app's word for nothing. The client hands over the transaction the
  // App Store signed for it; this checks that signature, checks the purchase
  // names *this* account, and only then records the Premium.
  //
  // The account-token check is what stops a signed transaction from being
  // replayed onto someone else's account: the token is derived from the account's
  // id, so a purchase made for another account simply does not match.
  export const sync = async (
    userId: UserId,
    signedTransaction: string,
  ): Promise<Entitlement | 'invalid-transaction' | 'transaction-not-yours'> => {
    const transaction = await Apple.verifyTransaction(signedTransaction)
    if (transaction === 'invalid-signature') return 'invalid-transaction'
    if (!grantsTime(transaction)) return 'invalid-transaction'
    if (transaction.appAccountToken !== (EntitlementQuery.tokenFor(userId) as string))
      return 'transaction-not-yours'

    return recordAndWelcome(userId, transaction)
  }

  // The Android app's sync: it hands over the token Play Billing gave its purchase, Google
  // says what that token bought and for which account, and only a purchase naming *this*
  // account is recorded — the same account-token check as the App Store's, carried as Play's
  // obfuscated account id. Google refunds a purchase nobody acknowledges within three days,
  // so a grant is acknowledged here, once recorded.
  export const syncPlay = async (
    userId: UserId,
    purchaseToken: string,
  ): Promise<Entitlement | 'invalid-transaction' | 'transaction-not-yours'> => {
    const subscription = await GooglePlay.verifySubscription(purchaseToken)
    if (subscription === 'invalid-token') return 'invalid-transaction'
    if (!playGrantsTime(subscription)) return 'invalid-transaction'
    if (subscription.accountToken !== (EntitlementQuery.tokenFor(userId) as string))
      return 'transaction-not-yours'

    const entitlement = await EntitlementCommand.recordPlay(userId, subscription)
    await welcomeIfPaid(userId, entitlement)
    if (subscription.needsAcknowledgement) await GooglePlay.acknowledge(subscription)
    return entitlement
  }

  // Apply what Apple pushed to the webhook: a renewal, an expiry, a refund. The
  // notification is trusted for its signature alone, and the plan is re-derived
  // from the transaction's own dates rather than from the event name — one code
  // path, whatever Apple calls the event.
  //
  // A notification for an account we have never recorded is acknowledged and
  // dropped: the token is a one-way derivation, so there is nobody to attach it
  // to until the app syncs the purchase itself, which it does on the next launch.
  export const applyNotification = async (
    signedPayload: string,
  ): Promise<'applied' | 'ignored' | 'invalid-notification'> => {
    const notification = await Apple.verifyNotification(signedPayload)
    if (notification === 'invalid-signature') return 'invalid-notification'

    const { type, subtype, transaction } = notification
    const received = (outcome: NotificationOutcome) =>
      logger.info('store notification received', { type, subtype, outcome })
    if (!transaction || !grantsTime(transaction)) {
      received('no-subscription')
      return 'ignored'
    }

    const known = await EntitlementQuery.byToken(AppAccountToken(transaction.appAccountToken))
    if (!known) {
      received('unknown-account')
      return 'ignored'
    }

    await recordAndWelcome(known.userId, transaction)
    received('applied')
    return 'applied'
  }

  // Whether the caller is a TestFlight tester, asked of App Store Connect when the account
  // holds no store subscription and the last answer is a day old or absent: a tester signing
  // in is Premium on their first request, one removed loses it within a day, and a subscriber
  // costs nothing. Free calls only (App Store Connect, the email the sign-in token carries).
  // An account signed in through Apple's email relay cannot match; the comp list covers it.
  // App Store Connect failing leaves the last answer standing, and is reported. The list is
  // shared by every check of the instance for a few minutes (`currentTesterList`).
  export const checkTestFlightTester = async (
    userId: UserId,
    email: string | undefined,
    now = new Date(),
  ): Promise<void> => {
    if (await EntitlementQuery.holdsStorePremium(userId)) return
    const grant = await EntitlementQuery.grantOf(userId)
    // The grant follows the sign-in's email: without one, there is nothing it stands on.
    if (!email) {
      if (!grant?.active) return
      await EntitlementCommand.recordTesterCheck(userId, false, now, grant, grant.source)
      logger.info('testflight tester grant changed', { userId, isTester: false })
      return
    }

    // The comp list by email (NITRO_PREMIUM_USER_EMAILS) and the end-to-end test
    // accounts (NITRO_TEST_USER_EMAILS, signed up again every night) are granted the
    // same way, at once rather than at the next daily check, and without asking App
    // Store Connect. Test accounts are tagged `source: 'test'` so background
    // scheduled passes (`EntitlementQuery.subscribers`) skip them and never spend
    // paid AI calls on ephemeral test libraries. Taken off its list, an email loses
    // the grant at the next daily check, which asks App Store Connect as for anyone.
    const { premiumUserEmails, testUserEmails } = config()
    const normalized = normalizedEmail(email)
    // Beside simulated models, the local stack's accounts hold what their list says: one has no plan.
    const isTestAccount = !isAiSimulated() && testUserEmails.includes(normalized)
    const comped = isTestAccount || premiumUserEmails.includes(normalized)
    const source = isTestAccount ? 'test' : 'testflight'
    if (comped && grant?.active && grant.source === source) return
    if (!comped && !needsTesterCheck(grant, now)) return

    const emails = comped ? [] : await currentTesterList(now)
    if (!emails || emails === 'unavailable') return
    const isTester = comped || emails.map(normalizedEmail).includes(normalized)
    await EntitlementCommand.recordTesterCheck(userId, isTester, now, grant, source)
    if (isTester !== (grant?.active ?? false)) {
      logger.info('testflight tester grant changed', { userId, isTester })
    }
  }

  // `checkTestFlightTester` for a request about to be served: once an instance has settled an
  // account, the requests that follow for a few minutes read nothing and wait for nothing, and
  // those sent side by side share one check. The plan itself is still read by whoever asks it;
  // only the daily question to App Store Connect may come these few minutes later. A failure
  // is not kept: the next request asks again.
  export const settleTestFlightTester = (
    userId: UserId,
    email: string | undefined,
    now = new Date(),
  ): Promise<void> => {
    const known = settledTesters.get(userId)
    // The check stands on the sign-in's email: made with another one, or none, it says nothing here.
    if (known && known.email === email && now.getTime() - known.at < TESTER_SETTLED_MS)
      return known.check
    const check = checkTestFlightTester(userId, email, now)
    settledTesters.delete(userId)
    settledTesters.set(userId, { at: now.getTime(), email, check })
    check.catch(() => {
      if (settledTesters.get(userId)?.check === check) settledTesters.delete(userId)
    })
    if (settledTesters.size > MAX_SETTLED_TESTERS) {
      const oldest = settledTesters.keys().next().value
      if (oldest !== undefined) settledTesters.delete(oldest)
    }
    return check
  }

  // Drops the shared tester list and the settled accounts, so each test starts from an
  // instance that has asked nothing.
  export const forgetTesterList = (): void => {
    lastTesterList = undefined
    settledTesters.clear()
  }
}
