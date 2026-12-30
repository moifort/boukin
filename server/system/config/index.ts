import {
  AdminCallers,
  AiSimulatorUrl,
  AnthropicApiKey,
  ApnsKeyId,
  ApnsPrivateKey,
  ApnsTeamId,
  AppleEnvironment,
  AscIssuerId,
  AscKeyId,
  AscPrivateKey,
  AttachmentsBucket,
  AudibleKey,
  GoogleApiKey,
  KindleKey,
  PremiumUserEmails,
  PremiumUserIds,
  PublicBaseUrl,
  SentryDsn,
  SentryRelease,
  TestUserEmails,
} from '~/system/config/primitives'

export const config = () => {
  const runtimeConfig = useRuntimeConfig()
  return {
    adminCallers: AdminCallers(runtimeConfig.adminCallers),
    googleApiKey: GoogleApiKey(runtimeConfig.googleApiKey),
    sentryDsn: runtimeConfig.sentryDsn ? SentryDsn(runtimeConfig.sentryDsn) : undefined,
    sentryRelease: runtimeConfig.sentryRelease
      ? SentryRelease(runtimeConfig.sentryRelease)
      : undefined,
    devUserId: runtimeConfig.devUserId || undefined,
    scanStub: Boolean(runtimeConfig.scanStub),
    scanStubMode: runtimeConfig.scanStub ? String(runtimeConfig.scanStub) : undefined,
    aiSimulatorUrl: runtimeConfig.aiSimulatorUrl
      ? AiSimulatorUrl(runtimeConfig.aiSimulatorUrl)
      : undefined,
    appleEnvironment: runtimeConfig.appleEnvironment
      ? AppleEnvironment(runtimeConfig.appleEnvironment)
      : undefined,
    premiumUserIds: PremiumUserIds(runtimeConfig.premiumUserIds),
    premiumUserEmails: PremiumUserEmails(runtimeConfig.premiumUserEmails),
    testUserEmails: TestUserEmails(runtimeConfig.testUserEmails),
    ascIssuerId: runtimeConfig.ascIssuerId ? AscIssuerId(runtimeConfig.ascIssuerId) : undefined,
    ascKeyId: runtimeConfig.ascKeyId ? AscKeyId(runtimeConfig.ascKeyId) : undefined,
    ascPrivateKey: runtimeConfig.ascPrivateKey
      ? AscPrivateKey(runtimeConfig.ascPrivateKey)
      : undefined,
    attachmentsBucket: runtimeConfig.attachmentsBucket
      ? AttachmentsBucket(runtimeConfig.attachmentsBucket)
      : undefined,
    audibleKey: runtimeConfig.audibleKey ? AudibleKey(runtimeConfig.audibleKey) : undefined,
    kindleKey: runtimeConfig.kindleKey ? KindleKey(runtimeConfig.kindleKey) : undefined,
    anthropicApiKey: runtimeConfig.anthropicApiKey
      ? AnthropicApiKey(runtimeConfig.anthropicApiKey)
      : undefined,
    apnsKeyId: runtimeConfig.apnsKeyId ? ApnsKeyId(runtimeConfig.apnsKeyId) : undefined,
    apnsPrivateKey: runtimeConfig.apnsPrivateKey
      ? ApnsPrivateKey(runtimeConfig.apnsPrivateKey)
      : undefined,
    apnsTeamId: runtimeConfig.apnsTeamId ? ApnsTeamId(runtimeConfig.apnsTeamId) : undefined,
    publicBaseUrl: PublicBaseUrl(runtimeConfig.publicBaseUrl),
    coverTasksQueue: runtimeConfig.coverTasksQueue || undefined,
    discoveryTasksQueue: runtimeConfig.discoveryTasksQueue || undefined,
    selfUrl: runtimeConfig.selfUrl || undefined,
  }
}
