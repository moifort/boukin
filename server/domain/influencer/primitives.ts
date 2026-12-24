import { make } from 'ts-brand'
import { z } from 'zod'
import type { InfluencerBiography as InfluencerBiographyType } from '~/domain/influencer/types'

export const InfluencerBiography = (value: unknown) => {
  const v = z.string().trim().min(1).max(400).parse(value)
  return make<InfluencerBiographyType>()(v)
}

/** A folded handle made safe for a document id: Firestore refuses `/`, and the
 *  composite ids split on `~`. */
export const documentKeyOf = (key: string): string => key.replaceAll(/[/~]/gu, '-')
