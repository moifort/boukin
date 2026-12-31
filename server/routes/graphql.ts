import { type ApolloServer, HeaderMap } from '@apollo/server'
import { EntitlementQuery } from '~/domain/entitlement/query'
import { EntitlementUseCase } from '~/domain/entitlement/use-case'
import { QuotaCommand } from '~/domain/quota/command'
import type { UserId } from '~/domain/shared/types'
import { UserQuery } from '~/domain/user/query'
import { isAiSimulated } from '~/system/ai-origin'
import { isTestReader } from '~/system/auth/password-sign-in'
import { config } from '~/system/config'
import type { SubscriberGateContext } from '~/system/subscriber-gate'
import { gzippedFor } from '~/utils/compression'

export default defineEventHandler(async (event) => {
  const apollo = await getApollo()
  const userId = (event.context as { userId?: UserId }).userId
  if (!userId) throw createError({ statusCode: 401, statusMessage: 'Missing user context' })
  // The reader's language is on their profile, and nearly every operation writes something
  // in it: asked now, beside the plan's own read, so no resolver waits for it. Memoized for
  // the request; a failure is the resolver's to meet when it awaits it.
  void UserQuery.languageOf(userId).catch(() => undefined)
  // A TestFlight tester is Premium from their first request: asked of App Store Connect at
  // most once a day, and only for an account without a store subscription. Settled once per
  // instance for a few minutes, so the requests of an opening do not each wait on it.
  await EntitlementUseCase.settleTestFlightTester(userId, event.context.userEmail)
  // No free plan: the paid model calls this request makes need its caller to be Premium.
  // A test account, Premium as it is, makes none.
  const gate = event.context as SubscriberGateContext
  gate._isSubscriber = async () => (await EntitlementQuery.planOf(userId)) === 'premium'
  gate._isTestAccount =
    !isAiSimulated() && isTestReader(event.context.userEmail, config().testUserEmails)
  gate._takePaidCall = () => QuotaCommand.takeDailyCall(userId)
  // No loader set: a book carries its series name and volume number, so grouping
  // a library reads no catalogue document. The request cache in the repositories
  // covers the rest.
  const context = async () => ({ event, userId })

  const headerMap = new HeaderMap()
  for (const [key, value] of Object.entries(getHeaders(event))) {
    if (value !== undefined) headerMap.set(key, value)
  }

  if (event.method === 'GET') {
    const query = getQuery(event)
    const search = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) search.set(key, String(value))
    }
    const response = await apollo.executeHTTPGraphQLRequest({
      httpGraphQLRequest: {
        method: 'GET',
        headers: headerMap,
        body: undefined,
        search: search.toString(),
      },
      context,
    })
    return sendApolloResponse(event, response)
  }

  const body = await readBody(event)
  const response = await apollo.executeHTTPGraphQLRequest({
    httpGraphQLRequest: { method: 'POST', headers: headerMap, body, search: '' },
    context,
  })
  return sendApolloResponse(event, response)
})

async function sendApolloResponse(
  event: Parameters<typeof setResponseStatus>[0],
  response: Awaited<ReturnType<ApolloServer['executeHTTPGraphQLRequest']>>,
) {
  setResponseStatus(event, response.status || 200)
  for (const [key, value] of response.headers) setResponseHeader(event, key, value)
  if (response.body.kind !== 'complete')
    throw createError({ statusCode: 500, statusMessage: 'Chunked responses not supported' })
  const { string } = response.body
  setResponseHeader(event, 'Vary', 'Accept-Encoding')
  const gzipped = await gzippedFor(getHeader(event, 'accept-encoding'), string)
  if (!gzipped) return string
  setResponseHeader(event, 'Content-Encoding', 'gzip')
  // Apollo counted the text it wrote, not what leaves.
  setResponseHeader(event, 'Content-Length', gzipped.byteLength)
  return gzipped
}
