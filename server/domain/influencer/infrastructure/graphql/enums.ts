import { builder } from '~/domain/shared/graphql/builder'

export const SocialPlatformEnum = builder.enumType('SocialPlatform', {
  description:
    'Where a screenshot the reader scanned was posted, read off its interface. `OTHER` ' +
    'for a network the app has no address for. A value the app does not know reads as `OTHER`.',
  values: {
    TIKTOK: { value: 'tiktok' },
    INSTAGRAM: { value: 'instagram' },
    YOUTUBE: { value: 'youtube' },
    X: { value: 'x' },
    THREADS: { value: 'threads' },
    BLUESKY: { value: 'bluesky' },
    FACEBOOK: { value: 'facebook' },
    OTHER: { value: 'other' },
  } as const,
})
