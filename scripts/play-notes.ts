#!/usr/bin/env bun
/**
 * Google Play's "What's new", from the first section of each changelog: plain text (Play draws
 * no Markdown), 500 characters at most per language.
 *
 *   bun scripts/play-notes.ts <output folder> [expected version]
 *
 * With a version, a changelog that does not open on it is refused.
 */
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const PLAY_LIMIT = 500

const sectionOf = (changelog: string) => changelog.split(/^## /m)[1] ?? ''

export const latestVersion = (changelog: string) => sectionOf(changelog).split(/\s/)[0]

/** Play shows the text as it is: a link keeps its label, emphasis and code lose their marks. */
const withoutMarkdown = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/(^|\s)[*_](\S[^*_]*)[*_]/g, '$1$2')

const entriesOf = (changelog: string) =>
  sectionOf(changelog)
    .split(/^- /m)
    .slice(1)
    // A wrapped entry goes on over indented lines, up to a blank line or a heading.
    .map((entry) => withoutMarkdown(entry.split(/\n(?!\s+\S)/)[0].replace(/\s+/g, ' ')).trim())
    .filter((entry) => entry !== '')

/** Up to the first full stop a new sentence follows: « vol. 2 » does not end one. */
const firstSentence = (entry: string) =>
  entry.match(/^.*?[.!?](?:\s?»|["”’)])*(?=\s+[\p{Lu}«"“]|$)/u)?.[0] ?? entry

/** The latest entries, in order: whole when they all fit, else the first sentence of each, as
 *  many as fit. Nothing is ever cut mid-sentence. */
export const playNotes = (changelog: string, limit = PLAY_LIMIT) => {
  const entries = entriesOf(changelog)
  const whole = entries.map((entry) => `• ${entry}`).join('\n')
  if (whole.length <= limit) return whole
  const kept: string[] = []
  for (const entry of entries) {
    const line = `• ${firstSentence(entry)}`
    if ([...kept, line].join('\n').length > limit) break
    kept.push(line)
  }
  if (kept.length === 0) throw new Error(`The first entry alone is over ${limit} characters`)
  return kept.join('\n')
}

if (import.meta.main) {
  const [output, version] = process.argv.slice(2)
  if (!output) throw new Error('usage: play-notes.ts <output folder> [expected version]')
  await mkdir(output, { recursive: true })
  for (const [file, locale] of [
    ['CHANGELOG.md', 'en-US'],
    ['CHANGELOG.fr.md', 'fr-FR'],
  ] as const) {
    const changelog = await Bun.file(join(import.meta.dir, '..', file)).text()
    if (version && latestVersion(changelog) !== version)
      throw new Error(`${file} opens on ${latestVersion(changelog)}, not version ${version}`)
    const notes = playNotes(changelog)
    if (!notes) throw new Error(`${file} has no entry for Google Play`)
    await Bun.write(join(output, `whatsnew-${locale}`), notes)
    process.stdout.write(`${locale} (${notes.length})\n${notes}\n\n`)
  }
}
