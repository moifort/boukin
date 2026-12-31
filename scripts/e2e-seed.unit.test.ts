import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// A journey looks for what the seed wrote by its name, on a screen, once a night: a name changed on
// one side only is found here instead. Each line is a text a flow waits for and cannot make itself.

const ROOT = join(import.meta.dir, '..')
const seed = readFileSync(join(import.meta.dir, 'e2e-seed.ts'), 'utf8')

const SEEDED: readonly (readonly [flow: string, text: string, inSeed?: string])[] = [
  ['android/e2e/flows/10-sign-up-and-friends.yaml', 'E2E-B'],
  ['android/e2e/flows/51-series-volumes.yaml', 'A Court of Mist and Fury'],
  ['android/e2e/flows/51-series-volumes.yaml', 'A Court of Wings and Ruin'],
  ['android/e2e/flows/52-news-release.yaml', 'A Court of Forgotten Melody'],
  ['android/e2e/flows/59-unfollow-not-interested.yaml', 'A Court of Forgotten Melody'],
  ['android/e2e/flows/61-series-opinion.yaml', 'Zodiac Academy'],
  ['android/e2e/flows/54-friend-books.yaml', '22/11/63'],
  ['android/e2e/flows/54-friend-books.yaml', 'Note : 2,5 sur 5', 'rating: 2.5'],
  ['android/e2e/flows/63-account-switch.yaml', '22/11/63'],
  ['android/e2e/flows/56-author-narrator.yaml', 'Beth Brower'],
  ['android/e2e/flows/56-author-narrator.yaml', 'Pierre Forest'],
  ['android/e2e/flows/74-received-recommendation.yaml', "Chasseur d'épaves"],
  [
    'android/e2e/flows/74-received-recommendation.yaml',
    'YEAR: "2025"',
    "finishedAt: new Date('2025-",
  ],
  ['ios/e2e/flows/50-friend-library.yaml', 'E2E-B'],
]

describe('the local stack’s seed', () => {
  test.each(SEEDED)('%s finds « %s »', (flow, text, inSeed = text) => {
    expect(readFileSync(join(ROOT, flow), 'utf8')).toContain(text)
    expect(seed).toContain(inSeed)
  })

  test('the announced volume is on the release watch the home reads', () => {
    const watch = seed.slice(seed.indexOf('const watchDocs'), seed.indexOf('for (const watch of'))
    expect(watch).toContain('A Court of Forgotten Melody')
    expect(seed).toContain(".collection('saga-watches')")
  })
})
