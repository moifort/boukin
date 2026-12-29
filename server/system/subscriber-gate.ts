// Shiori has no free plan: the paid model calls a request makes are a subscriber's.
// The GraphQL route hands each request a way to ask whether its caller is Premium; a
// grounded search or a Claude call made inside a request whose caller is not is refused
// here, before anything is billed. Outside a request (the scheduled passes, migrations,
// tests) nothing is asked: those passes choose their readers themselves.
//
// The end-to-end runs' test accounts are Premium, yet refused here too: they play against
// production every night, sign up afresh and replay, and each paid call was billed for a
// screen nobody reads. They still read whatever is already kept for every reader.
//
// Each call that leaves is then taken from the account's day (`takePaidCall`), before it is
// sent: requests served side by side share one count.

import { eventContextOrUndefined } from '~/system/event-context'

/** What the GraphQL route leaves on a request's context. */
export type SubscriberGateContext = {
  _isSubscriber?: () => Promise<boolean>
  _isTestAccount?: boolean
  /** Counts one paid call against the account's day; false once the day is spent. */
  _takePaidCall?: () => Promise<boolean>
}

/** A paid model call refused because the caller holds no Premium. Grouped as one issue,
 *  whichever caller hit it: only builds without the subscription wall can reach it. */
export class SubscriptionRequired extends Error {
  readonly fingerprint = ['subscription-required']
  constructor(message = 'A paid model call needs an active subscription') {
    super(message)
    this.name = 'SubscriptionRequired'
  }
}

/** A paid model call refused because the caller is a test account. A refusal like the other
 *  — not a fault to report, nothing to remember as missing — but told to the app as the AI
 *  being unavailable: a test account is Premium, and has no subscription to be offered. */
export class TestAccountRefused extends SubscriptionRequired {
  constructor() {
    super('A test account never makes a paid model call')
    this.name = 'TestAccountRefused'
  }
}

/** A paid model call refused because the account made its day's worth of them. The caller is
 *  Premium: the app hears the AI is unavailable, and what was asked waits for tomorrow. */
export class DailyCallsSpent extends SubscriptionRequired {
  constructor() {
    super('The day’s model calls of this account are spent')
    this.name = 'DailyCallsSpent'
  }
}

export const isTestAccountRefused = (error: unknown): error is TestAccountRefused =>
  error instanceof TestAccountRefused

/** Whether a Premium caller was refused: told as the AI being unavailable, never as a
 *  subscription to take. */
export const isRefusedThoughPremium = (error: unknown): boolean =>
  isTestAccountRefused(error) || error instanceof DailyCallsSpent

/** Whether the gate refused the call, for any reason. */
export const isSubscriptionRequired = (error: unknown): error is SubscriptionRequired =>
  error instanceof SubscriptionRequired

/** Throws `SubscriptionRequired` when the request's caller is not a subscriber, and
 *  `TestAccountRefused` when it is a test account. */
export const requireSubscriber = async (
  context: SubscriberGateContext | undefined = eventContextOrUndefined<SubscriberGateContext>(),
): Promise<void> => {
  if (context?._isTestAccount) throw new TestAccountRefused()
  const isSubscriber = context?._isSubscriber
  if (isSubscriber && !(await isSubscriber())) throw new SubscriptionRequired()
}

/** Counts the paid model call about to be sent, and throws `DailyCallsSpent` when the
 *  request's caller has none left today. Outside a request nothing is counted. */
export const takePaidCall = async (
  context: SubscriberGateContext | undefined = eventContextOrUndefined<SubscriberGateContext>(),
): Promise<void> => {
  const take = context?._takePaidCall
  if (take && !(await take())) throw new DailyCallsSpent()
}
