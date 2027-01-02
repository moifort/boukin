import { ApolloServer, type ApolloServerPlugin } from '@apollo/server'
import { unwrapResolverError } from '@apollo/server/errors'
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default'
import { GraphQLError } from 'graphql'
import { lostCoversDrawnFromCopies } from '~/domain/cover-copy/infrastructure/graphql/lost-covers'
import { discoveryProjectionInvalidation } from '~/domain/discovery/infrastructure/graphql/projection-invalidation'
import type { GraphQLContext } from '~/domain/shared/graphql/builder'
import { logBootSteps, recordBootStep, resetBootClock } from '~/system/boot-marks'
import { createLogger } from '~/system/logger'
import { startReadMeter } from '~/system/read-meter'
import { ensureDomainsInstrumented, ensureSentry } from '~/system/sentry/runtime'
import {
  isRefusedThoughPremium,
  isSubscriptionRequired,
  isTestAccountRefused,
} from '~/system/subscriber-gate'
import { clientBuildOf, userAgentOf } from '~/utils/client-build'

const logger = createLogger('graphql')

// Apollo answers resolver exceptions with HTTP 200 + errors[], so Nitro's
// `error` hook never sees them. Capture unexpected ones (anything that is not
// a deliberate GraphQLError thrown by a resolver or scalar) here instead.
const sentryErrorCapture: ApolloServerPlugin<GraphQLContext> = {
  requestDidStart: async () => ({
    didEncounterErrors: async ({ errors }) => {
      const unexpected = errors
        .map((error) => error.originalError)
        .filter((cause): cause is Error => cause !== undefined && !(cause instanceof GraphQLError))
        // A paid call refused for want of Premium is the gate working, not a fault.
        .filter((cause) => !isSubscriptionRequired(cause))
      if (unexpected.length === 0) return
      const Sentry = await ensureSentry()
      if (!Sentry) return
      for (const cause of unexpected) Sentry.captureException(cause)
      // Cloud Run throttles the CPU once the response is sent —
      // flush now or the event may never leave the instance.
      await Sentry.flush(2000)
    },
  }),
}

// The code an error reaches the app with: the resolver's own, `PREMIUM_REQUIRED` for a paid
// call the subscriber gate refused deep inside a resolver (`AI_UNAVAILABLE` to a test
// account, or to one whose day of calls is spent), `INTERNAL_SERVER_ERROR` otherwise.
const codeOf = (error: GraphQLError): string =>
  isSubscriptionRequired(error.originalError)
    ? refusalCodeOf(error.originalError)
    : typeof error.extensions?.code === 'string'
      ? error.extensions.code
      : 'INTERNAL_SERVER_ERROR'

const refusalCodeOf = (refusal: unknown) =>
  isRefusedThoughPremium(refusal) ? 'AI_UNAVAILABLE' : 'PREMIUM_REQUIRED'

/** The operations this instance is serving right now. */
let inFlight = 0

// One line per operation, to find the slow screens and the refusals: which operation, how
// long it took, the Firestore reads it made, who asked, the client (a development build, Xcode's
// or Android's debug, is flagged `debugBuild`, a test run (`Boukin-E2E`) `e2eBuild` as well,
// both from the user agent alone, so a count of readers can leave them out) and the codes of the errors it answered. A
// refusal (`QUOTA_EXHAUSTED`, `PREMIUM_REQUIRED`) is a domain error, never sent to Sentry, so
// this line is where refusals are counted. Info level, so never sent to Sentry; in a built
// bundle the context keys land under `jsonPayload`, where Cloud Logging can sum them per
// operation. `readMs` is how long it waited on Firestore; `concurrent` how many other
// operations the instance was serving when it arrived, and `cpuMs` the CPU the whole instance
// spent while it ran: with one vCPU, a screen slower than its reads is held by the others.
const operationMetrics: ApolloServerPlugin<GraphQLContext> = {
  requestDidStart: async ({ contextValue }) => {
    const started = performance.now()
    const cpuAtStart = process.cpuUsage()
    const concurrent = inFlight
    inFlight += 1
    const reads = startReadMeter(contextValue.event.context)
    const client = clientBuildOf(userAgentOf(contextValue.event))
    return {
      willSendResponse: async ({ operationName, operation, errors }) => {
        inFlight -= 1
        const cpu = process.cpuUsage(cpuAtStart)
        logger.info('operation served', {
          operation: operationName ?? 'anonymous',
          type: operation?.operation,
          durationMs: Math.round(performance.now() - started),
          concurrent,
          cpuMs: Math.round((cpu.user + cpu.system) / 1000),
          ...reads,
          reads: reads.docReads + reads.queryDocs,
          errors: errors?.length ?? 0,
          ...(errors?.length ? { errorCodes: errors.map(codeOf) } : {}),
          userId: contextValue.userId,
          ...client,
        })
      },
    }
  },
}

export const createApolloServer = async (): Promise<ApolloServer<GraphQLContext>> => {
  resetBootClock()
  const { schema } = await import('~/domain/shared/graphql/schema')
  await ensureDomainsInstrumented()

  const apolloStarted = performance.now()
  const plugins: ApolloServerPlugin<GraphQLContext>[] = [
    sentryErrorCapture,
    operationMetrics,
    discoveryProjectionInvalidation,
    lostCoversDrawnFromCopies,
  ]
  // Dev-only: serve the embedded Apollo Sandbox on GET /graphql (Accept: text/html).
  if (import.meta.dev) plugins.push(ApolloServerPluginLandingPageLocalDefault({ embed: true }))
  const apollo = new ApolloServer<GraphQLContext>({
    schema,
    introspection: true,
    plugins,
    // Pin to the compile-time flag so prod never returns stack traces to a client.
    includeStacktraceInErrorResponses: import.meta.dev,
    // A paid call the subscriber gate refused inside a resolver that does not map it reaches
    // the app as that refusal, never as an internal error.
    formatError: (formatted, error) =>
      isSubscriptionRequired(unwrapResolverError(error))
        ? {
            ...formatted,
            message: isTestAccountRefused(unwrapResolverError(error))
              ? 'Test accounts make no paid model call'
              : isRefusedThoughPremium(unwrapResolverError(error))
                ? 'No more lookups today'
                : 'This needs an active subscription',
            extensions: { code: refusalCodeOf(unwrapResolverError(error)) },
          }
        : formatted,
  })
  await apollo.start()
  if (!import.meta.dev) {
    recordBootStep('apolloMs', performance.now() - apolloStarted)
    logBootSteps()
  }
  return apollo
}
