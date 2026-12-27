import { make } from 'ts-brand'
import { z } from 'zod'
import type {
  SellerName as SellerNameType,
  SellerPage as SellerPageType,
} from '~/domain/discovery/types'
import { singleSpaced } from '~/domain/shared/primitives'
import { isPublicUrl } from '~/utils/public-url'

/** The longest name a button and a cover's foot hold on one line. */
const SELLER_NAME_MAX = 24

export const SellerName = (value: unknown) => {
  const v = z
    .string()
    .transform(singleSpaced)
    .pipe(z.string().min(1).max(SELLER_NAME_MAX))
    .parse(value)
  return make<SellerNameType>()(v)
}

/** Only `https`, and only the public web: the app opens it as it is. */
export const SellerPage = (value: unknown) => {
  const v = z
    .string()
    .max(2000)
    .refine((url) => url.startsWith('https://') && isPublicUrl(url), 'not a public https page')
    .parse(value)
  return make<SellerPageType>()(v)
}
