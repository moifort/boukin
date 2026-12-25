import type { KnownPerson } from '~/domain/person/types'
import { builder } from '~/domain/shared/graphql/builder'
import { AvatarColorEnum, AvatarHeroEnum } from '~/domain/user/infrastructure/graphql/enums'
import { objectStore } from '~/system/object-store'

export const KnownPersonType = builder.objectRef<KnownPerson>('KnownPerson').implement({
  description:
    'Someone the reader may name on a book: whoever already recommended or gave them one, ' +
    'or a friend they share libraries with. The app offers them as shortcuts wherever a ' +
    'person is asked for.',
  fields: (t) => ({
    name: t.field({
      type: 'PersonName',
      description:
        'The name as the reader writes it, or the friend’s own first name. Unique in the ' +
        'list, accents and case set aside.',
      resolve: (person) => person.name,
    }),
    recommendedCount: t.field({
      type: 'Count',
      description: 'The books they recommended, on the shelf and in the wishlist.',
      resolve: (person) => person.recommended,
    }),
    gaveCount: t.field({
      type: 'Count',
      description: 'The books they gave to the reader.',
      resolve: (person) => person.gave,
    }),
    isAccount: t.boolean({
      description: 'An account met on a social network rather than somebody the reader knows.',
      resolve: (person) => person.isAccount,
    }),
    avatarHero: t.field({
      type: AvatarHeroEnum,
      nullable: true,
      description:
        'The hero a friend of this name wears. Null for anybody else, when two friends share ' +
        'the name, and with a colour, a photo or no avatar.',
      resolve: (person) => (person.avatar?.kind === 'hero' ? person.avatar.hero : null),
    }),
    avatarColor: t.field({
      type: AvatarColorEnum,
      nullable: true,
      description:
        'The colour a friend of this name has their initials drawn on. Null for anybody else, ' +
        'and with a hero, a photo or no avatar.',
      resolve: (person) => (person.avatar?.kind === 'initials' ? person.avatar.color : null),
    }),
    pictureUrl: t.string({
      nullable: true,
      description:
        'The account’s profile picture, signed. Null until looked up, and for a person: a ' +
        'friend’s photo is theirs and never carried.',
      resolve: (person) =>
        person.picturePath ? objectStore().downloadUrl(person.picturePath) : null,
    }),
  }),
})
