// Shiori has no free plan: the paid model calls a request makes are a subscriber's.
// The GraphQL route hands each request a way to ask whether its caller is Premium; a
// grounded search or a Claude call made inside a request whose caller is not is refused
// here, before anything is billed. Outside a request (the scheduled passes, migrations,
// tests) nothing is asked: those passes choose their readers themselves.
//
// The end-to-end runs' test accounts are Premium, yet refused here too: they play against
// production every night, sign up afresh and replay, and each paid call was billed for a
// screen nobody reads. They still read whatever is already kept for every reader.

import { eventContextOrUndefined } from '~/system/event-context'

/** What the GraphQL route leaves on a request's context. */
export type SubscriberGateContext = {
  _isSubscriber?: () => Promise<boolean>
  _isTestAccount?: boolean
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

export const isTestAccountRefused = (error: unknown): error is TestAccountRefused =>
  error instanceof TestAccountRefused

/** Whether the gate refused the call, for either reason. */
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
