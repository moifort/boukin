import type { Language } from '~/domain/shared/language'
import type { PersonName, UserId } from '~/domain/shared/types'
import type { ObjectPath } from '~/system/object-store/types'

// The apps bundle the illustrations. Keep every identifier stable for installed builds.
export const AVATAR_HEROES = [
  'alice',
  'dorothy',
  'merlin',
  'dracula',
  'nemo',
  'creature',
  'timeTraveller',
  'invisibleMan',
  'holmes',
  'lupin',
  'dupin',
  'rouletabille',
  'carl',
  'donut',
  'daneel',
  'seldon',
  'yeWenjie',
  'luoJi',
  'shrike',
  'paulAtreides',
  'murderbot',
  'rocky',
  'gandalf',
  'kvothe',
  'vin',
  'lockeLamora',
  'violet',
  'geralt',
  'lisbeth',
  'poirot',
  'maigret',
  'reacher',
  'bilbo',
  'tyrion',
  'arya',
  'harry',
  'hermione',
  'kaladin',
  'ender',
  'watney',
  'katniss',
  'arthurDent',
  'marvin',
  'breq',
  'adamsberg',
  'harryHole',
  'wallander',
  'bosch',
  'ulysses',
  'penelope',
  'scheherazade',
  'monkeyKing',
  'mulan',
  'arthur',
  'morgan',
  'quixote',
  'elizabethBennet',
  'janeEyre',
  'jeanValjean',
  'esmeralda',
  'dantes',
  'annaKarenina',
  'dartagnan',
  'littlePrince',
  'fox',
  'cheshireCat',
  'peterPan',
  'pippi',
  'matilda',
  'tintin',
  'haddock',
  'asterix',
  'obelix',
  'luckyLuke',
  'gaston',
  'spirou',
  'smurfette',
  'goku',
  'naruto',
  'luffy',
  'nami',
  'sailorMoon',
  'nausicaa',
  'guts',
  'lightYagami',
  'frodo',
  'galadriel',
  'dorianGray',
  'phantom',
  'raven',
  'marple',
  'fatherBrown',
  'clarice',
  'lecter',
  'chani',
  'winston',
  'mongo',
  'katia',
  'mordecai',
  'fitz',
  'fool',
  'nighteyes',
  'denna',
  'vaelin',
  'benvenuto',
  'algernon',
  'portia',
  'grace',
  'elea',
  'nicholai',
  'hamlet',
  'cleopatra',
] as const
export type AvatarHero = (typeof AVATAR_HEROES)[number]

// What the home screen's hero may ask the reader to set up, in the order it
// asks: their Audible library, their Kindle library, a first friend, a first
// screenshot of a book met on a social network. Appended, never renamed:
// installed builds draw the names they know.
export const HOME_PROMPTS = ['audible', 'kindle', 'friends', 'screenshot'] as const
export type HomePrompt = (typeof HOME_PROMPTS)[number]

// The backgrounds the reader's initials may be drawn on. The slate the app
// draws by default is not among them: it is no avatar at all.
export const AVATAR_COLORS = ['pink', 'green', 'blue', 'orange', 'purple', 'red'] as const
export type AvatarColor = (typeof AVATAR_COLORS)[number]

// What stands for the reader beside their name: a hero, a photo of their own
// kept in the private bucket, or their initials on a colour. No avatar at all
// draws their initials on slate.
export type Avatar =
  | { kind: 'hero'; hero: AvatarHero }
  | { kind: 'photo'; path: ObjectPath }
  | { kind: 'initials'; color: AvatarColor }

// A user's profile, written once the onboarding wizard completes. The doc id IS
// the userId, so a user has at most one profile.
export type UserProfile = {
  userId: UserId
  firstName: PersonName
  onboardingCompletedAt: Date
  avatar?: Avatar
  /** Set once when a reader receives a portrait, even if they later choose initials. */
  portraitAssigned?: boolean
  /** The home prompts the reader said they are not interested in. Absent on
   *  every profile written before them: none turned down. */
  dismissedPrompts?: HomePrompt[]
  /** The language everything written for the reader is written in, on a
   *  request or by a scheduled pass: the app's on the phone that created the
   *  account, set once and kept whatever the phone says later. Absent only
   *  on a profile written before it and not migrated yet: it takes the app's
   *  at its next launch. */
  language?: Language
  /** Set when the reader wants a recording said out only once Audible sells
   *  it. Absent, one out in any store is. */
  audibleOnly?: true
}

// The signed-in user's identity and onboarding state — every field but the id is
// optional so the app can route to onboarding when no profile exists yet.
export type MeView = {
  userId: UserId
  firstName?: PersonName
  onboardingCompletedAt?: Date
  avatar?: Avatar
  dismissedPrompts: HomePrompt[]
  audibleOnly: boolean
}
