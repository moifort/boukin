#!/usr/bin/env bun
/**
 * The Google Play phone screenshots (1440x2560, 9:16), in French and English.
 *
 * The App Store panels' layout and titles (scripts/appstore-panels.ts) around
 * the Android app's own screens, in a Pixel's frame: the two stores read as one
 * product, and no iPhone is shown on Google Play. Play accepts 2 to 8 images,
 * PNG without alpha, the long side at most twice the short one.
 *
 *   bun scripts/play-panels.ts               # infra/play/graphics/{fr-FR,en-US}/phone/
 *   bun scripts/play-panels.ts --language en
 *
 * The screens are in docs/screenshots/captures/{fr,en}/play/ (1280x2856, dark,
 * status bar hidden). To take them again: infra/play/capture/README.md.
 */
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { $ } from 'bun'

const LANGUAGES = { fr: 'fr-FR', en: 'en-US' } as const
type Language = keyof typeof LANGUAGES

const repoRoot = join(import.meta.dir, '..')
const logos = join(repoRoot, 'ios/Shiori/Assets.xcassets')
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/** A region of the capture, lifted out and enlarged. */
type Region = { y: number; height: number; x?: number; width?: number; radius?: number }

type Panel = {
  file: string
  /** The capture's name. */
  screen: string
  title: Record<Language, string>
  subtitle?: Record<Language, string>
  callout?: Region
  /** Audible, Kindle and Goodreads under the title. */
  services?: boolean
}

const PANELS: Panel[] = [
  {
    file: '01-serie',
    screen: 'series',
    title: {
      fr: 'Le prochain tome\u00a0? Vous le saurez avant tout le monde',
      en: 'The next volume? You’ll know before anyone',
    },
    // The coming volume's card: its date and its countdown.
    callout: { x: 58, y: 1556, width: 1164, height: 450 },
  },
  {
    file: '02-import',
    screen: 'import',
    title: { fr: 'Votre bibliothèque se remplit toute seule', en: 'Your library fills itself' },
    services: true,
    // The checklist: on its own, it is dim behind the app's veil.
    callout: { x: 60, y: 1161, width: 1160, height: 645, radius: 98 },
  },
  {
    file: '03-scan',
    screen: 'scan',
    title: { fr: 'Un scan, et le livre est rangé', en: 'One scan, and it’s shelved' },
    subtitle: {
      fr: 'Photographiez la couverture, tout se remplit',
      en: 'Snap the cover, everything fills in',
    },
    callout: { y: 320, height: 545 },
  },
  {
    file: '04-sorties',
    screen: 'news',
    title: { fr: 'Toutes vos sorties au même endroit', en: 'Every release in one place' },
    subtitle: { fr: 'Romans, mangas et livres audio', en: 'Novels, manga and audiobooks' },
  },
  {
    file: '05-statistiques',
    screen: 'statistics',
    title: { fr: 'Voyez tout ce que vous avez lu', en: 'See everything you’ve read' },
    subtitle: {
      fr: 'Livres, pages et heures d’écoute, année après année',
      en: 'Books, pages and hours listened, year after year',
    },
    callout: { y: 1110, height: 480 },
  },
  {
    file: '06-decouvertes',
    screen: 'suggestion',
    title: { fr: 'Des découvertes faites pour vous', en: 'Discoveries made for you' },
    subtitle: {
      fr: 'Chaque mois, choisies d’après vos coups de cœur',
      en: 'Picked each month from your favorites',
    },
  },
  {
    file: '07-amis',
    screen: 'friends',
    title: { fr: 'Conseillez vos coups de cœur', en: 'Recommend your favorites' },
    subtitle: {
      fr: 'Et voyez ce que lisent vos amis',
      en: 'And see what your friends are reading',
    },
  },
  {
    file: '08-audio',
    screen: 'player',
    title: { fr: 'Écoutez vos livres audio', en: 'Listen to your audiobooks' },
    subtitle: {
      fr: 'Reprise où vous en étiez, minuterie pour s’endormir',
      en: 'Pick up where you left off, with a sleep timer',
    },
  },
]

// The panel's geometry, in its own pixels.
const WIDTH = 1440
const HEIGHT = 2560
const PHONE_WIDTH = 1060
const BEZEL = 22
const SCREEN_WIDTH = PHONE_WIDTH - 2 * BEZEL
const CAPTURE_WIDTH = 1280
const CALLOUT_MARGIN = 72

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Android's status bar: the clock on the left, Wi-Fi, signal and battery on the right. */
const statusBar = `
  <div class="edge"></div>
  <div class="status">
    <span>9:41</span>
    <svg viewBox="0 0 74 20" fill="#fff">
      <path d="M11 18 L0.5 5.6 A16 16 0 0 1 21.5 5.6 Z"/>
      <path d="M44 2 V18 H28 Z"/>
      <rect x="53" y="3.4" width="10" height="14.6" rx="2"/><rect x="56" y="1.6" width="4" height="3" rx="1"/>
    </svg>
  </div>`

function page(panel: Panel, language: Language, shot: string) {
  const phoneTop = panel.subtitle || panel.services ? 640 : 600
  const scale = SCREEN_WIDTH / CAPTURE_WIDTH
  let callout = ''
  if (panel.callout) {
    const { x = 0, y, width: regionWidth = CAPTURE_WIDTH, height: regionHeight } = panel.callout
    const zoom = (WIDTH - 2 * CALLOUT_MARGIN) / regionWidth
    const height = regionHeight * zoom
    const centre = phoneTop + BEZEL + (y + regionHeight / 2) * scale
    callout = `<div class="callout" style="top:${centre - height / 2}px;height:${height}px;border-radius:${panel.callout.radius ?? 56}px">
      <img src="file://${shot}" style="width:${CAPTURE_WIDTH * zoom}px;left:${-x * zoom}px;top:${-y * zoom}px"></div>`
  }
  const services = panel.services
    ? `<div class="services">${['audible', 'kindle', 'goodreads']
        .map((name) => `<i><img src="file://${logos}/${name}-logo.imageset/${name}-logo.svg"></i>`)
        .join('')}</div>`
    : ''
  const title = panel.title[language]
  const subtitle = panel.subtitle?.[language]
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><style>
    html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
    body { background: radial-gradient(120% 70% at 50% 0%, #22307a 0%, #121C42 55%, #0c1433 100%);
      font-family: -apple-system, 'SF Pro Display', system-ui, sans-serif; color: #fff; position: relative; }
    .headline { position: absolute; top: 120px; left: 90px; right: 90px; text-align: center; text-wrap: balance; }
    .headline b { display: block; font-size: ${title.length > 34 ? 112 : 122}px; line-height: 1.06; font-weight: 800; letter-spacing: -2px; }
    .headline span { display: block; margin-top: 34px; font-size: 54px; line-height: 1.25; color: #b9c0e6; font-weight: 500; }
    .services { display: flex; justify-content: center; gap: 36px; margin-top: 48px; }
    .services i { display: flex; align-items: center; height: 108px; padding: 0 46px; border-radius: 54px; background: rgba(255,255,255,.12); }
    .services img { height: 54px; filter: brightness(0) invert(1); }
    .phone { position: absolute; left: ${(WIDTH - PHONE_WIDTH) / 2}px; top: ${phoneTop}px; width: ${PHONE_WIDTH}px;
      box-sizing: border-box; padding: ${BEZEL}px; border-radius: 118px; background: #050507; isolation: isolate;
      box-shadow: 0 0 0 9px #a7a29a, 0 110px 220px rgba(0,0,0,.45); }
    .phone > img { display: block; width: 100%; border-radius: 96px; }
    .camera { position: absolute; top: ${BEZEL + 32}px; left: 50%; transform: translateX(-50%); width: 58px; height: 58px; border-radius: 50%; background: #000; z-index: 1; }
    .edge { position: absolute; top: ${BEZEL}px; left: ${BEZEL}px; right: ${BEZEL}px; height: 150px; border-radius: 96px 96px 0 0; backdrop-filter: blur(24px); -webkit-mask-image: linear-gradient(#000 40%, transparent); }
    .status { position: absolute; top: ${BEZEL + 36}px; left: ${BEZEL + 72}px; right: ${BEZEL + 66}px; display: flex; justify-content: space-between; align-items: center; }
    .status span { font: 500 42px Roboto, -apple-system, sans-serif; }
    .status svg { width: 148px; height: 40px; }
    .callout { position: absolute; left: ${CALLOUT_MARGIN}px; right: ${CALLOUT_MARGIN}px; overflow: hidden;
      box-shadow: 0 64px 140px rgba(0,0,0,.55), 0 0 0 4px rgba(255,255,255,.18); }
    .callout img { position: absolute; }
  </style></head><body>
    <div class="headline"><b>${escapeHtml(title)}</b>${subtitle ? `<span>${escapeHtml(subtitle)}</span>` : ''}${services}</div>
    <div class="phone"><img src="file://${shot}"><div class="camera"></div>${statusBar}</div>
    ${callout}
  </body></html>`
}

async function render(panel: Panel, language: Language) {
  const shot = join(repoRoot, 'docs/screenshots/captures', language, 'play', `${panel.screen}.png`)
  if (!(await Bun.file(shot).exists())) throw new Error(`No capture at ${shot}`)
  const outputDir = join(repoRoot, 'infra/play/graphics', LANGUAGES[language], 'phone')
  await mkdir(outputDir, { recursive: true })
  const output = join(outputDir, `${panel.file}.png`)
  const html = join(outputDir, `${panel.file}.html`)
  const raw = join(outputDir, `${panel.file}-raw.png`)
  await Bun.write(html, page(panel, language, shot))
  await $`${chrome} --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --allow-file-access-from-files --window-size=${WIDTH},${HEIGHT} --screenshot=${raw} file://${html}`.quiet()
  // Play refuses an alpha channel.
  await $`ffmpeg -loglevel error -y -i ${raw} -pix_fmt rgb24 ${output}`
  await rm(raw)
  await rm(html)
  console.log(`  ${output}`)
}

const argv = process.argv.slice(2)
const asked = argv.includes('--language') ? argv[argv.indexOf('--language') + 1] : undefined
if (asked !== undefined && asked !== 'fr' && asked !== 'en')
  throw new Error(`No panels in ${asked}: fr or en`)
const languages: Language[] = asked ? [asked] : ['fr', 'en']
for (const language of languages) for (const panel of PANELS) await render(panel, language)
