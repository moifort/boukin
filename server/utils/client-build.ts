/** Which client sent a request, from its user agent: its first token, the
 *  app and its build (`Boukin/1572`, `Boukin-E2E/1`).
 *
 *  A development build keeps the project's build number, 1: a run from Xcode
 *  (the simulator of the captures, the board's sessions) or a debug build of
 *  the Android app. The TestFlight, App Store and Google Play builds carry the
 *  one CI stamps. A test run names itself `Boukin-E2E`: the end-to-end builds
 *  of both apps and the iOS UI tests.
 *  The builds made under the app's first name say `Shiori/1690`, and stay
 *  installed: both names are read.
 *  Production answers them all alike, but the operation lines say which is
 *  which, so that a count of readers can leave the development and test runs
 *  out. Read from the header alone: no request looks anything up to know. */
export const clientBuildOf = (
  userAgent: string | undefined,
): { client: string; debugBuild: boolean; e2eBuild: boolean } => {
  const client = userAgent?.trim().split(/\s+/)[0] || 'unknown'
  const e2eBuild = /^(Boukin|Shiori)-E2E\//.test(client)
  return { client, debugBuild: e2eBuild || /^(Boukin|Shiori)\/1$/.test(client), e2eBuild }
}

/** The user agent of a request, read straight off the event, like
 *  `languageOf`: the feature tests run the schema with no server to provide
 *  Nitro's `getHeader`. */
export const userAgentOf = (
  event: { node?: { req?: { headers?: { 'user-agent'?: string } } } } | undefined,
): string | undefined => event?.node?.req?.headers?.['user-agent']
