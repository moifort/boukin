import { generateDomainInstrumentation } from './server/system/sentry/generate-domain-instrumentation'

/** The packages a production build keeps as files rather than bundling in. */
const BUNDLED_AS_FILES =
  /firebase-admin|@google-cloud\/|google-auth-library|google-gax|gaxios|gcp-metadata|gtoken|@grpc\/|protobufjs|proto3-json-serializer|@sentry\//

export default defineNitroConfig({
  compatibilityDate: '2026-09-14',
  experimental: { asyncContext: true },
  srcDir: 'server',
  ignore: ['**/*.test.ts'],
  // Bun hard-links the packages of every checkout to one cache: an install in another one touches
  // these files too, and rebuilt this server for a minute, its requests left hanging.
  watchOptions: { ignored: [/[\\/]node_modules[\\/]/] },
  preset: 'bun',
  // Rollup minifies the whole backend into one file, so an unmapped stack trace
  // points at a column of index.mjs. The maps are uploaded to Sentry at deploy
  // time and stay out of the deployed bundle.
  sourceMap: true,
  // Keep Firebase, gRPC and Sentry as external files in node_modules:
  // google-gax reads its .proto files through `__dirname` (which has no meaning
  // inside an ES module), firebase-admin requires @google-cloud/firestore by deep
  // path, and Sentry locates its module hook by package name. Everything else is
  // bundled in to keep cold starts low.
  externals: {
    external: [BUNDLED_AS_FILES],
    inline: [(id) => !BUNDLED_AS_FILES.test(id)],
  },
  // jws does `require('stream')` and expects the Stream constructor, not the
  // module namespace rollup hands a bare require of a builtin.
  commonJS: { requireReturnsDefault: 'preferred' },
  rollupConfig: {
    treeshake: {
      moduleSideEffects: (id) => id.includes('/graphql/') || id.includes('node_modules'),
    },
  },
  virtual: {
    '#domain-instrumentation': generateDomainInstrumentation,
  },
  runtimeConfig: {
    googleApiKey: '',
    // The service accounts whose Google ID tokens open /admin/*, set by Terraform;
    // the audience they are minted for is selfUrl, below.
    adminCallers: '',
    sentryDsn: '',
    // Baked in at build time by the deploy workflow (the git SHA), so Sentry can
    // tell which deploy an error comes from and pick the matching source maps.
    sentryRelease: process.env.SENTRY_RELEASE ?? '',
    devUserId: '',
    scanStub: '',
    // Dev only: the simulator the models' calls go to (`bun run local`).
    aiSimulatorUrl: '',
    appleEnvironment: '',
    premiumUserIds: '',
    premiumUserEmails: '',
    testUserEmails: '',
    ascIssuerId: '',
    ascKeyId: '',
    ascPrivateKey: '',
    attachmentsBucket: '',
    // The SHA-256 fingerprints the Android app is signed with, comma-separated, for App Links.
    androidCertSha256: '',
    // Seals the Amazon device credentials an Audible connection is made of, so a
    // Firestore export does not hand out standing access to readers' accounts.
    audibleKey: '',
    // The same, for the Kindle device credentials, under a key of its own.
    kindleKey: '',
    // Claude's API key, for the month's discoveries in Découvrir. Blank and the
    // line is simply absent; nothing else reads it.
    anthropicApiKey: '',
    // Push notifications through APNs: a key with the APNs service enabled, its
    // id, and the team that owns it. Any of them blank and the alerts are only
    // logged, never sent.
    apnsKeyId: '',
    apnsPrivateKey: '',
    apnsTeamId: '',
    // Dev only: the origin the local object store points its URLs at, so the
    // simulator downloads an attachment from the same server it queried.
    publicBaseUrl: 'http://127.0.0.1:3000',
    // The Cloud Tasks queue the Goodreads cover passes chain through, and the
    // function's own URL a task falls back to, both set by Terraform. Blank on a
    // dev server: no task is queued, the app's own passes seek the covers.
    coverTasksQueue: '',
    // The queue that works a reader's screens out again once they stopped changing
    // their library, set by Terraform too. Blank: the next opening does it.
    discoveryTasksQueue: '',
    selfUrl: '',
  },
})
