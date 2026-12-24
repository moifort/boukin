import { db } from '~/system/firebase'
import { compositeId, transactionally } from '~/utils/firestore'

// One document per month counts the grounded calls Gemini answered: the free
// searches are a monthly allowance, and Gemini under-reports the searches a
// call ran, so the calls are what can be counted. A global collection holding
// no user id, keyed by month; incremented without a read, as `ai-usage` is.
const groundingMonths = () => db().collection('grounding-months')

export const countGroundedCall = async (month: string): Promise<void> => {
  const { FieldValue } = await import('firebase-admin/firestore')
  await groundingMonths()
    .doc(month)
    .set({ month, calls: FieldValue.increment(1) }, { merge: true })
}

export const findGroundedCalls = async (month: string): Promise<number> => {
  const doc = await groundingMonths().doc(month).get()
  return (doc.data()?.calls as number | undefined) ?? 0
}

// One document per step and day counts the calls a capped step made: a loop or
// a burst stops at the cap rather than at the invoice. Global, no user id,
// keyed `{step}~{day}`. Read and written in one transaction, so two openings at
// once never both take the last call.
const dailyCalls = () => db().collection('ai-daily-calls')

/** Takes one call of the step's allowance for the day: false, and nothing
 *  written, once `cap` calls were taken. */
export const takeDailyCall = async (step: string, day: string, cap: number): Promise<boolean> => {
  const ref = dailyCalls().doc(compositeId(step, day))
  return transactionally(async (tx) => {
    const calls = ((await tx.get(ref)).data()?.calls as number | undefined) ?? 0
    if (calls >= cap) return false
    tx.set(ref, { step, day, calls: calls + 1 })
    return true
  })
}
