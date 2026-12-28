import {
  consumed,
  consumedCredit,
  DAILY_MODEL_CALLS,
  debitFor,
  monthOf,
  withPremiumWelcome,
} from '~/domain/quota/business-rules'
import * as repository from '~/domain/quota/infrastructure/repository'
import type { ScanCredit, ScanDebit } from '~/domain/quota/types'
import { todayOf } from '~/domain/shared/release-date'
import type { Plan, UserId } from '~/domain/shared/types'
import { createLogger } from '~/system/logger'

const logger = createLogger('quota')

export namespace QuotaCommand {
  // Write down one scan that actually happened, against whichever counter owes
  // it. Called AFTER Gemini answered, never before: a failed scan must not cost
  // anyone a quota, and a refused request never reaches this point. The counter is
  // chosen and spent in one transaction that reads both: two scans finishing
  // together count two, and the month's last scan is taken once — a choice made on
  // the reads from before the call let both take it and left the grant untouched.
  //
  // Returns what was debited, so the caller can tell a spent month from a spent
  // grant without reading the counters back. `nothing` is a no-op rather than an
  // error, so a race between two last scans never fails the one that already got its
  // answer: the overshoot is bounded by the scans in flight at the gate, each answered.
  export const record = async (userId: UserId, plan: Plan): Promise<ScanDebit> =>
    repository.spendOne(
      userId,
      monthOf(new Date()),
      (quota, credit) => debitFor(plan, quota, credit),
      consumed,
      consumedCredit,
    )

  // Hand an account turning Premium the scans to bring its whole library in, on
  // top of what it holds. Safe to call on every sync: only the first lands.
  export const grantPremiumWelcome = (userId: UserId): Promise<ScanCredit> =>
    repository.topUpCredit(userId, (credit) => withPremiumWelcome(credit, new Date()))

  // Take one paid model call from the account's day, before it is sent: false once
  // `DAILY_MODEL_CALLS` are gone. The first refusal of a day is logged, not the next ones.
  export const takeDailyCall = async (userId: UserId, now = new Date()): Promise<boolean> => {
    const calls = await repository.countDailyCall(userId, todayOf(now))
    if (calls === DAILY_MODEL_CALLS + 1)
      logger.warn('daily model calls of an account spent', { userId, cap: DAILY_MODEL_CALLS })
    return calls <= DAILY_MODEL_CALLS
  }

  // Erase the account's daily and monthly scan counters and its granted balance (account
  // deletion).
  export const deleteAllForUser = async (userId: UserId) => {
    await repository.removeAllByUser(userId)
  }
}
