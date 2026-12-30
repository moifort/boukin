#!/usr/bin/env bun
/**
 * Seeds the local Firebase Auth & Firestore emulators for hermetic Android/iOS E2E runs and
 * local monkey testing. Refuses to run unless both emulator host environment variables are set,
 * so it can never write to production.
 *
 * Populates:
 * - Permanent friend reader E2E-B (`shiori.e2e.b@gmail.com`) with the library shelves, ratings,
 *   series, pile, and wishlist asserted by the Android & iOS journeys.
 * - `scan-cache` entry for `android/e2e/assets/cover.jpg` (`Bel-Ami` by Guy de Maupassant) in
 *   both French and English, so cover-scan flows answer cleanly with zero Gemini calls.
 * - Shared catalogues (`series`, `authors`, `narrators`) referenced by the journeys (including
 *   A Court of Thorns and Roses with an upcoming Tome 7 release date, Beth Brower, Pierre Forest).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { authorKeyOf } from '~/domain/author/primitives'
import { narratorKeyOf } from '~/domain/narrator/primitives'
import { hashImage } from '~/domain/scan/primitives'
import { seriesIdOf, seriesKeyOf } from '~/domain/series/primitives'
import { compositeId } from '~/utils/firestore'

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error(
    'Refusing to seed: both FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST must be set.',
  )
}

const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || 'demo-shiori'
if (getApps().length === 0) initializeApp({ projectId })

const auth = getAuth()
const db = getFirestore()

const E2E_PASSWORD = 'e2e-password'
const B_UID = 'e2e-b'
const B_EMAIL = 'shiori.e2e.b@gmail.com'

const upsertAuthUser = async (uid: string, email: string, displayName: string) => {
  try {
    await auth.updateUser(uid, { email, password: E2E_PASSWORD, displayName, emailVerified: true })
  } catch {
    await auth.createUser({ uid, email, password: E2E_PASSWORD, displayName, emailVerified: true })
  }
}

const futureDate = (daysFromNow: number): string => {
  const date = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000)
  return date.toISOString().slice(0, 10)
}

const now = new Date()

// 1. Auth + profile for permanent friend reader E2E-B.
await upsertAuthUser(B_UID, B_EMAIL, 'Shiori Test B')
await db
  .collection('users')
  .doc(B_UID)
  .set({
    userId: B_UID,
    firstName: 'E2E-B',
    avatar: 'ulysses',
    language: 'fr',
    onboardingCompletedAt: new Date('2025-01-01T10:00:00Z'),
    libraryVersion: 1,
  })

// 2. Shared series catalogues so series, news, and wishlist flows never hit Gemini.
const acotarSaga = seriesKeyOf('A Court of Thorns and Roses', 'Sarah J. Maas', 'book')
const acotarIdEn = seriesIdOf(acotarSaga, 'en')
const acotarUpcoming = futureDate(45)

const duneSaga = seriesKeyOf('Dune', 'Frank Herbert', 'book')
const duneIdFr = seriesIdOf(duneSaga, 'fr')

const threeBodySaga = seriesKeyOf('Le Problème à trois corps', 'Liu Cixin', 'book')
const threeBodyIdFr = seriesIdOf(threeBodySaga, 'fr')

const seriesDocs = [
  {
    id: acotarIdEn,
    saga: acotarSaga,
    language: 'en',
    name: 'A Court of Thorns and Roses',
    author: 'Sarah J. Maas',
    description: 'Feyre Archeron is drawn into the faerie lands of Prythian.',
    catalogedAt: now,
    volumes: [
      {
        number: 1,
        title: 'A Court of Thorns and Roses',
        publishedIn: 2015,
        kind: 'main',
        releases: { en: '2015-05-05', fr: '2017-02-09' },
      },
      {
        number: 2,
        title: 'A Court of Mist and Fury',
        publishedIn: 2016,
        kind: 'main',
        releases: { en: '2016-05-03', fr: '2018-02-08' },
      },
      {
        number: 3,
        title: 'A Court of Wings and Ruin',
        publishedIn: 2017,
        kind: 'main',
        releases: { en: '2017-05-02', fr: '2018-06-07' },
      },
      {
        number: 4,
        title: 'A Court of Frost and Starlight',
        publishedIn: 2018,
        kind: 'novella',
        releases: { en: '2018-05-01', fr: '2019-06-06' },
      },
      {
        number: 5,
        title: 'A Court of Silver Flames',
        publishedIn: 2021,
        kind: 'main',
        releases: { en: '2021-02-16', fr: '2022-02-10' },
      },
      {
        number: 6,
        title: 'A Court of Splintered Harmony',
        publishedIn: 2026,
        kind: 'main',
        releases: { en: '2026-06-16' },
      },
      {
        number: 7,
        title: 'A Court of Dawn',
        publishedIn: Number(acotarUpcoming.slice(0, 4)),
        kind: 'main',
        releases: { en: acotarUpcoming },
      },
    ],
  },
  {
    id: duneIdFr,
    saga: duneSaga,
    language: 'fr',
    name: 'Dune',
    author: 'Frank Herbert',
    description: 'Sur la planète désertique Arrakis, Paul Atréides affronte son destin.',
    catalogedAt: now,
    volumes: [
      { number: 1, title: 'Dune', publishedIn: 1965, kind: 'main', releases: { fr: '1970-01-01' } },
      {
        number: 2,
        title: 'Le Messie de Dune',
        publishedIn: 1969,
        kind: 'main',
        releases: { fr: '1972-01-01' },
      },
    ],
  },
  {
    id: threeBodyIdFr,
    saga: threeBodySaga,
    language: 'fr',
    name: 'Le Problème à trois corps',
    author: 'Liu Cixin',
    description: 'Un signal envoyé dans l’espace scelle le sort de l’humanité.',
    catalogedAt: now,
    volumes: [
      {
        number: 1,
        title: 'Le Problème à trois corps',
        publishedIn: 2008,
        kind: 'main',
        releases: { fr: '2016-10-13' },
      },
      {
        number: 2,
        title: 'La Forêt sombre',
        publishedIn: 2008,
        kind: 'main',
        releases: { fr: '2017-10-12' },
      },
    ],
  },
]

for (const doc of seriesDocs) {
  await db.collection('series').doc(doc.id).set(doc)
}

// 3. Books and wishlist for E2E-B (covering flows 50, 54, 63, 74, 75, and iOS 50).
const bBooks = [
  {
    id: 'e2e-b-22-11-63',
    userId: B_UID,
    title: '22/11/63',
    authors: ['Stephen King'],
    format: 'audiobook',
    media: [],
    language: 'fr',
    publisher: 'Audiolib',
    firstPublishedIn: 2011,
    durationMinutes: 1840,
    listenedMinutes: 420,
    listenedAt: new Date('2026-12-20T10:00:00Z'),
    narrators: ['Pierre Forest'],
    genre: 'science-fiction',
    subgenres: [{ label: 'Voyage dans le temps', language: 'fr' }],
    synopsis: 'Jake Epping remonte le temps pour empêcher l’assassinat de John F. Kennedy.',
    status: 'reading',
    startedAt: new Date('2026-12-01T10:00:00Z'),
    origin: { kind: 'manual' },
    createdAt: new Date('2026-12-01T10:00:00Z'),
    updatedAt: new Date('2026-12-20T10:00:00Z'),
  },
  {
    id: 'e2e-b-dune',
    userId: B_UID,
    title: 'Dune',
    authors: ['Frank Herbert'],
    format: 'book',
    media: ['print'],
    language: 'fr',
    publisher: 'Robert Laffont',
    firstPublishedIn: 1965,
    pageCount: 720,
    narrators: [],
    genre: 'science-fiction',
    subgenres: [{ label: 'Space opera', language: 'fr' }],
    synopsis: 'Sur Arrakis, l’épice commande l’univers.',
    series: { id: duneIdFr, saga: duneSaga, name: 'Dune', volume: 1, kind: 'main' },
    status: 'read',
    rating: 2.5,
    startedAt: new Date('2026-11-01T10:00:00Z'),
    finishedAt: new Date('2026-11-15T10:00:00Z'),
    origin: { kind: 'manual' },
    createdAt: new Date('2026-11-01T10:00:00Z'),
    updatedAt: new Date('2026-11-15T10:00:00Z'),
  },
  {
    id: 'e2e-b-three-body',
    userId: B_UID,
    title: 'Le Problème à trois corps',
    authors: ['Liu Cixin'],
    format: 'book',
    media: ['print'],
    language: 'fr',
    publisher: 'Actes Sud',
    firstPublishedIn: 2008,
    pageCount: 432,
    narrators: [],
    genre: 'science-fiction',
    subgenres: [{ label: 'Hard SF', language: 'fr' }],
    synopsis: 'Une civilisation extraterrestre répond à un message terrestre.',
    series: {
      id: threeBodyIdFr,
      saga: threeBodySaga,
      name: 'Le Problème à trois corps',
      volume: 1,
      kind: 'main',
    },
    status: 'read',
    rating: 5,
    favorite: true,
    startedAt: new Date('2026-10-01T10:00:00Z'),
    finishedAt: new Date('2026-10-10T10:00:00Z'),
    origin: { kind: 'manual' },
    createdAt: new Date('2026-10-01T10:00:00Z'),
    updatedAt: new Date('2026-10-10T10:00:00Z'),
  },
  {
    id: 'e2e-b-chasseur-epaves',
    userId: B_UID,
    title: "Chasseur d'épaves",
    authors: ['Paolo Bacigalupi'],
    format: 'book',
    media: ['print'],
    language: 'fr',
    publisher: 'Au diable vauvert',
    firstPublishedIn: 2010,
    pageCount: 336,
    narrators: [],
    genre: 'science-fiction',
    subgenres: [{ label: 'Post-apocalyptique', language: 'fr' }],
    synopsis: 'Nailer désosse des pétroliers échoués sur la côte du Golfe.',
    status: 'read',
    rating: 4.5,
    startedAt: new Date('2025-06-01T10:00:00Z'),
    finishedAt: new Date('2025-06-15T10:00:00Z'),
    origin: { kind: 'manual' },
    createdAt: new Date('2025-06-01T10:00:00Z'),
    updatedAt: new Date('2025-06-15T10:00:00Z'),
  },
  {
    id: 'e2e-b-hyperion',
    userId: B_UID,
    title: 'Hypérion',
    authors: ['Dan Simmons'],
    format: 'book',
    media: ['print'],
    language: 'fr',
    publisher: 'Pocket',
    firstPublishedIn: 1989,
    pageCount: 544,
    narrators: [],
    genre: 'science-fiction',
    subgenres: [{ label: 'Space opera', language: 'fr' }],
    synopsis: 'Sept pèlerins partent vers les Tombeaux du Temps.',
    status: 'to-read',
    origin: { kind: 'manual' },
    createdAt: new Date('2026-09-01T10:00:00Z'),
    updatedAt: new Date('2026-09-01T10:00:00Z'),
  },
]

for (const book of bBooks) {
  await db.collection('books').doc(book.id).set(book)
}

await db
  .collection('wishes')
  .doc(`${B_UID}--la-horde-du-contrevent--alain-damasio`)
  .set({
    id: `${B_UID}--la-horde-du-contrevent--alain-damasio`,
    userId: B_UID,
    title: 'La Horde du Contrevent',
    authors: ['Alain Damasio'],
    format: 'book',
    language: 'fr',
    genre: 'fantasy',
    origin: { kind: 'manual' },
    wishedAt: new Date('2026-09-15T10:00:00Z'),
  })

// 4. Shared authors & narrator catalogues (used by flow 56-author-narrator).
const authorDocs = [
  {
    name: 'Beth Brower',
    nationality: 'Américaine',
    biography:
      'Romancière américaine, autrice de la série The Unselected Journals of Emma M. Lion.',
    bibliographies: {
      fr: {
        series: [
          {
            name: 'The Unselected Journals of Emma M. Lion',
            volumeCount: 8,
            firstVolumeTitle: 'The Unselected Journals of Emma M. Lion, Vol. 1',
          },
        ],
        books: [],
        cataloguedAt: now,
      },
    },
  },
  {
    name: 'Sarah J. Maas',
    nationality: 'Américaine',
    birthYear: 1986,
    biography: 'Autrice américaine de fantasy, créatrice de A Court of Thorns and Roses.',
    bibliographies: {
      fr: {
        series: [
          {
            name: 'A Court of Thorns and Roses',
            volumeCount: 7,
            firstVolumeTitle: 'A Court of Thorns and Roses',
          },
        ],
        books: [],
        cataloguedAt: now,
      },
    },
  },
  {
    name: 'Guy de Maupassant',
    nationality: 'Française',
    birthYear: 1850,
    deathYear: 1893,
    biography: 'Écrivain et journaliste français du XIXe siècle, auteur de Bel-Ami.',
    bibliographies: {
      fr: {
        series: [],
        books: [{ title: 'Bel-Ami', publishedIn: 1885, language: 'fr' }],
        cataloguedAt: now,
      },
    },
  },
]

for (const author of authorDocs) {
  const key = authorKeyOf(author.name)
  await db
    .collection('authors')
    .doc(key)
    .set({
      key,
      ...author,
      cataloguedAt: now,
    })
}

const pierreForestKey = narratorKeyOf('Pierre Forest')
await db
  .collection('narrators')
  .doc(pierreForestKey)
  .set({
    key: pierreForestKey,
    name: 'Pierre Forest',
    nationality: 'Française',
    biography: 'Comédien et narrateur français de livres audio.',
    recordings: [{ title: '22/11/63', authors: ['Stephen King'], language: 'fr' }],
    cataloguedAt: now,
  })

// 5. Scan cache for `android/e2e/assets/cover.jpg` -> Bel-Ami (Guy de Maupassant).
const coverBytes = readFileSync(
  join(import.meta.dir, '..', 'android', 'e2e', 'assets', 'cover.jpg'),
)
const coverHash = hashImage(coverBytes)
const belAmiScan = {
  recognized: true,
  title: 'Bel-Ami',
  authors: ['Guy de Maupassant'],
  format: 'book',
  language: 'fr',
  publisher: 'Gallimard',
  firstPublishedIn: 1885,
  pageCount: 384,
  genre: 'literary-fiction',
  subgenres: ['Réalisme'],
  isbn13: '9782070409334',
  synopsis:
    "Georges Duroy, ancien sous-officier sans fortune, s'élève dans la société parisienne de la fin du XIXe siècle grâce au journalisme et à ses conquêtes.",
}

for (const language of ['fr', 'en'] as const) {
  await db.collection('scan-cache').doc(compositeId(coverHash, language)).set({
    imageHash: coverHash,
    language,
    result: belAmiScan,
    cachedAt: now,
  })
}

console.log(
  `Seeded local emulators (${projectId}): E2E-B (${bBooks.length} books), ${seriesDocs.length} series, ${authorDocs.length} authors, 1 narrator, Bel-Ami scan cache (${coverHash.slice(0, 12)}).`,
)
await db.terminate()
process.exit(0)
