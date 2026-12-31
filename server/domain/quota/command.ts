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
  // Take one scan from whichever counter owes it. The counter is chosen and spent in one
  // transaction that reads both: scans landing together each count, and the month's last
  // one is taken once — a choice made on the reads from before the call let both take it
  // and left the grant untouched.
  //
  // Returns what was debited, `nothing` once both counters are empty.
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

  // Run one paid lookup on the account's allowance: the scan is taken before the lookup
  // starts, so lookups made side by side never share the last one, and handed back when it
  // fails or turns out to have `costNothing` (a cached answer). `nothing-left` when there
  // was none to take: the lookup did not run.
  export const spending = async <Answer>(
    userId: UserId,
    plan: Plan,
    lookUp: () => Promise<Answer>,
    costNothing: (answer: Answer) => boolean = () => false,
  ): Promise<Answer | 'nothing-left'> => {
    const month = monthOf(new Date())
    const debit = await record(userId, plan)
    if (debit.on === 'nothing') return 'nothing-left'
    const handBack = () =>
      repository
        .handBackOne(userId, month, debit)
        .catch((error) => logger.warn('scan not handed back', { error, userId }))
    try {
      const answer = await lookUp()
      if (costNothing(answer)) await handBack()
      return answer
    } catch (error) {
      await handBack()
      throw error
    }
  }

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
