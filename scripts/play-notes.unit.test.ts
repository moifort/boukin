import { describe, expect, test } from 'bun:test'
import { latestVersion, playNotes } from './play-notes'

const changelog = (...entries: string[]) =>
  `# Changelog\n\nIntro.\n\n## 1.5 (2026.12.29)\n\n${entries.map((entry) => `- ${entry}`).join('\n')}\n\n## 1.4 (2026.12.21)\n\n- Older.\n`

describe('playNotes', () => {
  test('takes the latest section alone, without its Markdown', () => {
    expect(playNotes(changelog('**Scan**: faster.', 'A light mode.'))).toBe(
      '• Scan: faster.\n• A light mode.',
    )
  })

  test('keeps the first sentence of each entry when the whole does not fit', () => {
    expect(playNotes(changelog('**Scan**: faster. And more.', 'A light mode.'), 32)).toBe(
      '• Scan: faster.\n• A light mode.',
    )
  })

  test('never cuts a sentence, even when none is left to shorten', () => {
    expect(playNotes(changelog('Short.', 'A far longer entry than the limit.'), 20)).toBe(
      '• Short.',
    )
  })

  test('refuses a first entry that cannot fit', () => {
    expect(() => playNotes(changelog('A far longer entry than the limit.'), 20)).toThrow('alone')
  })

  test('joins an entry wrapped over several lines', () => {
    expect(playNotes(changelog('**Scan**: when a book is yours,\n  its page says so.'))).toBe(
      '• Scan: when a book is yours, its page says so.',
    )
  })

  test('ends a sentence neither on an abbreviation nor before its closing quote', () => {
    const entries = ['Le vol. 2 est là. Ensuite.', '« Vraiment ? » Oui.', '(Rated 4.5.) More.']
    expect(playNotes(changelog(...entries), 60)).toBe(
      '• Le vol. 2 est là.\n• « Vraiment ? »\n• (Rated 4.5.)',
    )
  })

  test('drops links, code, emphasis and empty entries', () => {
    expect(playNotes(changelog('', 'See [the site](https://a.co), `now`, *really*.'))).toBe(
      '• See the site, now, really.',
    )
  })

  test('is empty when the section has no entry', () => {
    expect(playNotes('# Changelog\n\n## 1.5\n\nSoon.\n')).toBe('')
  })
})

test('latestVersion reads the first heading', () => {
  expect(latestVersion(changelog('One.'))).toBe('1.5')
})
