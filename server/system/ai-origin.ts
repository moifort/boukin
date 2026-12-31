import { config } from '~/system/config'

// The local stack (`bun run local`) has no key of any model: the calls go to a simulator on this
// machine (scripts/local/ai.ts), through the same requests, retries and parsing as the real ones.
// `import.meta.dev` is compile-time: no environment variable can turn it on in production.

/** Whether the models are simulated: nothing is billed, so nobody is refused. */
export const isAiSimulated = (): boolean =>
  import.meta.dev ? Boolean(config().aiSimulatorUrl) : false

/** The address a model is called at: its own, or the simulator's. */
export const aiOriginOf = (origin: string): string =>
  import.meta.dev ? (config().aiSimulatorUrl ?? origin) : origin
