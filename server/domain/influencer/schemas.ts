import { SOCIAL_PLATFORMS } from '~/domain/influencer/types'

export const INFLUENCER_SCHEMA = {
  type: 'object',
  properties: {
    accounts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          platform: { type: 'string', enum: SOCIAL_PLATFORMS.filter((p) => p !== 'other') },
          handle: { type: 'string' },
        },
        required: ['platform', 'handle'],
        propertyOrdering: ['platform', 'handle'],
      },
    },
    biography: { type: 'string', nullable: true },
    avatarUrl: { type: 'string', nullable: true },
  },
  required: ['accounts'],
  propertyOrdering: ['accounts', 'biography', 'avatarUrl'],
} as const

export type InfluencerOutput = {
  accounts: { platform: string; handle: string }[]
  biography?: string | null
  avatarUrl?: string | null
}
