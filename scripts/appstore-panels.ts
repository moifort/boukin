#!/usr/bin/env bun
/**
 * The App Store panels (6.9", 1320x2868) and the product page's header.
 *
 * What the best sellers do (Opal, Speechify, Fable, Headway): the benefit in
 * a few heavy words, readable on the search results' thumbnail; the phone
 * large, running off the bottom; the one element that sells lifted out of the
 * screen, enlarged over the very spot it sits. The order is the preview's,
 * after Marc Lou: the pain it ends first (a volume missed), then what the
 * reader no longer has to do (the library filling itself, a scan), the
 * releases, the compound effect (the year's figures), the discoveries, the
 * friends, the audio.
 *
 * Each screen is captured on the iPhone in the showcase, dark, its status bar
 * hidden (scripts/device-capture.sh, the reader's account untouched); the
 * panel is laid out in HTML and rendered by headless Chrome, which sets the
 * text in the system font. No image model: nothing to pay, nothing garbled.
 *
 *   bun scripts/appstore-panels.ts                   # docs/screenshots/appstore/fr/
 *   bun scripts/appstore-panels.ts --language en
 *   ios-queue run -- bun scripts/appstore-panels.ts --simulator   # captured on the iPhone simulator
 *   bun scripts/appstore-panels.ts --compose-only    # lay out the last captures again
 *   bun scripts/appstore-panels.ts --ipad            # docs/screenshots/appstore/ipad/fr/
 *
 * The iPhone must be plugged in and unlocked. The iPad's panels (13", 2064x2752) are only
 * laid out here, from the captures scripts/ipad-captures.ts takes on the simulator. Then:
 * bun scripts/upload-appstore-panels.ts, and the header by hand (no API).
 */
import { mkdir, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { $ } from 'bun'
import {
  isPanelLanguage,
  launchArgumentsOf,
  type Panel,
  PANEL_LANGUAGES,
  PANELS_OF,
} from './appstore-panel-list'

const argv = process.argv.slice(2)
const LANGUAGE = argv.includes('--language') ? argv[argv.indexOf('--language') + 1] : 'fr'
if (!isPanelLanguage(LANGUAGE))
  throw new Error(`No panels in ${LANGUAGE}: ${Object.keys(PANEL_LANGUAGES).join(', ')}`)
const IS_IPAD = argv.includes('--ipad')
const COMPOSE_ONLY = argv.includes('--compose-only') || IS_IPAD
const ON_SIMULATOR = argv.includes('--simulator')
const PANELS = PANELS_OF(LANGUAGE)

const repoRoot = join(import.meta.dir, '..')
const captures = join(
  repoRoot,
  'docs/screenshots/captures',
  LANGUAGE,
  IS_IPAD ? 'panels-ipad' : 'panels',
)
const outputDir = join(repoRoot, 'docs/screenshots/appstore', IS_IPAD ? 'ipad' : '', LANGUAGE)
const headerDir = join(repoRoot, 'docs/screenshots/appstore/header')
const capture = join(import.meta.dir, 'device-capture.sh')
const logos = join(repoRoot, 'ios/Boukin/Assets.xcassets')
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/** The preview's midnight blue, so the panels and the videos read as one page. */
const MIDNIGHT = '#121C42'

// The panel's geometry, in its own pixels.
const WIDTH = 1320
const HEIGHT = 2868
const PHONE_WIDTH = 1048
const BEZEL = 28
const SCREEN_WIDTH = PHONE_WIDTH - 2 * BEZEL
const CAPTURE_WIDTH = 1179
const APP_ID = 'com.polyforms.shiori.app'
const CALLOUT_MARGIN = 56

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// iOS's scroll edge effect: the screen blurred under the status bar, so the
// drawn 9:41 stays legible over covers. Blurred, never darkened.
const statusBar = `
  <div class="edge"></div>
  <div class="status">
    <span class="clock">9:41</span>
    <svg viewBox="0 0 80 14" class="icons" fill="#fff">
      <rect x="0" y="9" width="3" height="4.5" rx="1"/><rect x="5" y="7" width="3" height="6.5" rx="1"/>
      <rect x="10" y="4.5" width="3" height="9" rx="1"/><rect x="15" y="2" width="3" height="11.5" rx="1"/>
      <path d="M31 13.5 L27.9 10.4 A4.4 4.4 0 0 1 34.1 10.4 Z"/>
      <path d="M25.5 8 A7.8 7.8 0 0 1 36.5 8" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M23 5.4 A11.4 11.4 0 0 1 39 5.4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <rect x="46.5" y="1.5" width="24" height="11" rx="3.6" stroke="#fff" stroke-opacity=".4" fill="none"/>
      <rect x="48.5" y="3.5" width="20" height="7" rx="2"/>
      <rect x="71.6" y="5" width="1.6" height="4" rx=".8" fill-opacity=".4"/>
    </svg>
  </div>`

const PHONE_PARTS_CSS = `
    .phone > img { display: block; width: 100%; border-radius: 132px; }
    .island { position: absolute; top: ${BEZEL + 44}px; left: 50%; transform: translateX(-50%); width: 300px; height: 88px; border-radius: 44px; background: #000; z-index: 1; }
    .edge { position: absolute; top: ${BEZEL}px; left: ${BEZEL}px; right: ${BEZEL}px; height: 210px; border-radius: 132px 132px 0 0; backdrop-filter: blur(28px); -webkit-mask-image: linear-gradient(#000 45%, transparent); }
    .status { position: absolute; top: ${BEZEL + 54}px; left: ${BEZEL + 104}px; right: ${BEZEL + 88}px; display: flex; justify-content: space-between; align-items: center; }
    .clock { font-size: 52px; font-weight: 600; letter-spacing: -0.5px; }
    .icons { width: 230px; height: 40px; }`

/** The services' logos under the title, on the panel that says what is imported. */
const servicesOf = (panel: Panel) =>
  panel.services
    ? `<div class="services">${['audible', 'kindle', 'goodreads']
        .map((name) => `<i><img src="file://${logos}/${name}-logo.imageset/${name}-logo.svg"></i>`)
        .join('')}</div>`
    : ''

/** The panel as a page: title, phone, the callout over its own spot. */
function page(panel: Panel, shot: string) {
  const phoneTop = panel.subtitle ? 820 : 760
  const scale = SCREEN_WIDTH / CAPTURE_WIDTH
  let callout = ''
  if (panel.callout) {
    const region = panel.callout
    const width = WIDTH - 2 * CALLOUT_MARGIN
    const zoom = width / region.width
    const height = region.height * zoom
    const centre = phoneTop + BEZEL + (region.y + region.height / 2) * scale
    callout = `<div class="callout" style="top:${centre - height / 2}px;height:${height}px">
      <img src="file://${shot}" style="width:${CAPTURE_WIDTH * zoom}px;left:${-region.x * zoom}px;top:${-region.y * zoom}px"></div>`
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
    body { background: radial-gradient(120% 70% at 50% 0%, #22307a 0%, ${MIDNIGHT} 55%, #0c1433 100%);
      font-family: -apple-system, 'SF Pro Display', system-ui, sans-serif; color: #fff; position: relative; }
    .headline { position: absolute; top: 176px; left: 88px; right: 88px; text-align: center; text-wrap: balance; }
    .headline b { display: block; font-size: ${panel.title.length > 34 ? 112 : 124}px; line-height: 1.06; font-weight: 800; letter-spacing: -2px; }
    .headline span { display: block; margin-top: 40px; font-size: 58px; line-height: 1.25; color: #b9c0e6; font-weight: 500; }
    .services { display: flex; justify-content: center; gap: 40px; margin-top: 56px; }
    .services i { display: flex; align-items: center; height: 120px; padding: 0 48px; border-radius: 60px; background: rgba(255,255,255,.12); }
    .services img { height: 60px; filter: brightness(0) invert(1); }
    .phone { position: absolute; left: ${(WIDTH - PHONE_WIDTH) / 2}px; top: ${phoneTop}px; width: ${PHONE_WIDTH}px;
      box-sizing: border-box; padding: ${BEZEL}px; border-radius: 160px; background: #050507; isolation: isolate;
      box-shadow: 0 0 0 12px #a7a29a, 0 120px 240px rgba(0,0,0,.45); }${PHONE_PARTS_CSS}
    .callout { position: absolute; left: ${CALLOUT_MARGIN}px; right: ${CALLOUT_MARGIN}px; overflow: hidden; border-radius: 64px;
      box-shadow: 0 72px 160px rgba(0,0,0,.55), 0 0 0 4px rgba(255,255,255,.18); }
    .callout img { position: absolute; }
  </style></head><body>
    <div class="headline"><b>${escapeHtml(panel.title)}</b>${panel.subtitle ? `<span>${escapeHtml(panel.subtitle)}</span>` : ''}${servicesOf(panel)}</div>
    <div class="phone"><img src="file://${shot}"><div class="island"></div>${statusBar}</div>
    ${callout}
  </body></html>`
}

// The iPad's geometry: the same page on the 13" panel. The capture carries the status bar
// of the simulator, set to 9:41, so nothing is drawn over it.
const IPAD_WIDTH = 2064
const IPAD_HEIGHT = 2752
const TABLET_WIDTH = 1720
const TABLET_BEZEL = 44

function ipadPage(panel: Panel, shot: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; width: ${IPAD_WIDTH}px; height: ${IPAD_HEIGHT}px; overflow: hidden; }
    body { background: radial-gradient(120% 70% at 50% 0%, #22307a 0%, ${MIDNIGHT} 55%, #0c1433 100%);
      font-family: -apple-system, 'SF Pro Display', system-ui, sans-serif; color: #fff; position: relative; }
    .headline { position: absolute; top: 150px; left: 140px; right: 140px; text-align: center; text-wrap: balance; }
    .headline b { display: block; font-size: 128px; line-height: 1.06; font-weight: 800; letter-spacing: -2px; }
    .headline span { display: block; margin-top: 36px; font-size: 60px; line-height: 1.25; color: #b9c0e6; font-weight: 500; }
    .services { display: flex; justify-content: center; gap: 40px; margin-top: 48px; }
    .services i { display: flex; align-items: center; height: 120px; padding: 0 48px; border-radius: 60px; background: rgba(255,255,255,.12); }
    .services img { height: 60px; filter: brightness(0) invert(1); }
    .tablet { position: absolute; left: ${(IPAD_WIDTH - TABLET_WIDTH) / 2}px; top: 640px; width: ${TABLET_WIDTH}px;
      box-sizing: border-box; padding: ${TABLET_BEZEL}px; border-radius: 92px; background: #050507;
      box-shadow: 0 0 0 10px #a7a29a, 0 120px 240px rgba(0,0,0,.45); }
    .screen { overflow: hidden; border-radius: 50px; }
    .screen img { display: block; width: 100%; margin-top: ${panel.ipad?.hidesStatusBar ? -56 : 0}px; }
  </style></head><body>
    <div class="headline"><b>${escapeHtml(panel.title)}</b>${panel.subtitle ? `<span>${escapeHtml(panel.subtitle)}</span>` : ''}${servicesOf(panel)}</div>
    <div class="tablet"><div class="screen"><img src="file://${shot}"></div></div>
  </body></html>`
}

await mkdir(captures, { recursive: true })
await mkdir(outputDir, { recursive: true })
await mkdir(headerDir, { recursive: true })

const launch = [
  '-AppleLanguages',
  `(${PANEL_LANGUAGES[LANGUAGE].app})`,
  '-AppleLocale',
  PANEL_LANGUAGES[LANGUAGE].locale,
  // The phone's own clock and notifications stay out: the panel draws 9:41.
  '-showcase-no-status-bar',
]

// The iPad's captures come from its simulator: without one of them, nothing is drawn.
if (IS_IPAD) {
  const missing: string[] = []
  for (const { file } of PANELS)
    if (!(await Bun.file(join(captures, `${file}.png`)).exists())) missing.push(file)
  if (missing.length > 0)
    throw new Error(
      `Captures missing (${missing.join(', ')}): ios-queue run -- bun scripts/ipad-captures.ts ${LANGUAGE}`,
    )
}

// The panels of the previous design go: the upload sends every PNG there.
for (const file of await readdir(outputDir))
  if (file.endsWith('.png')) await rm(join(outputDir, file))

/** Renders an HTML layout with headless Chrome and strips the alpha channel
 *  (App Store Connect refuses images that carry one). */
const renderPng = async (
  name: string,
  markup: string,
  width: number,
  height: number,
  output: string,
) => {
  const html = join(captures, `${name}.html`)
  await Bun.write(html, markup)
  const rendered = join(captures, `${name}-rendered.png`)
  await $`${chrome} --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --allow-file-access-from-files --window-size=${width},${height} --screenshot=${rendered} file://${html}`.quiet()
  await $`ffmpeg -loglevel error -y -i ${rendered} -pix_fmt rgb24 ${output}`
  await rm(rendered)
  await rm(html)
  console.log(`  ${output}`)
}

/** The screen on the booted simulator, holding the app of the last `ios-build.sh sim`, brought
 *  to the iPhone's width: the callouts are measured on it. */
const captureOnSimulator = async (panel: Panel, shot: string) => {
  const launched = Object.entries(launchArgumentsOf(panel, LANGUAGE)).flatMap(([name, value]) =>
    name === '-showcase' ? [name] : [name, value],
  )
  await $`xcrun simctl launch --terminate-running-process booted ${APP_ID} ${launched} -showcase-no-status-bar`.quiet()
  await Bun.sleep((panel.settle ?? 5) * 1000)
  const raw = `${shot}.raw.png`
  // A slow launch leaves the screen black: drawn, a screen never weighs so little.
  for (let attempt = 0; attempt === 0 || Bun.file(raw).size < 600_000; attempt++) {
    if (attempt === 10) throw new Error(`${panel.file} in ${LANGUAGE} stays black`)
    if (attempt > 0) await Bun.sleep(3000)
    await $`xcrun simctl io booted screenshot ${raw}`.quiet()
  }
  // Drawn a moment ago, its covers may still be arriving.
  await Bun.sleep(2000)
  await $`xcrun simctl io booted screenshot ${raw}`.quiet()
  await $`ffmpeg -loglevel error -y -i ${raw} -vf scale=${CAPTURE_WIDTH}:-1 ${shot}`
  await rm(raw)
}

for (const panel of PANELS) {
  const shot = join(captures, `${panel.file}.png`)
  if (!COMPOSE_ONLY && ON_SIMULATOR) await captureOnSimulator(panel, shot)
  else if (!COMPOSE_ONLY)
    await $`${capture} ${panel.screen} dark ${shot} -- ${[...launch, ...(panel.arguments ?? [])]}`
      .env({ ...process.env, SETTLE: String(panel.settle ?? 5) })
      .quiet()
  await renderPng(
    panel.file,
    IS_IPAD ? ipadPage(panel, shot) : page(panel, shot),
    IS_IPAD ? IPAD_WIDTH : WIDTH,
    IS_IPAD ? IPAD_HEIGHT : HEIGHT,
    join(outputDir, `${panel.file}.png`),
  )
}

// The product page has one header, the iPhone's, drawn in French and English: it says nothing.
if (IS_IPAD || (LANGUAGE !== 'fr' && LANGUAGE !== 'en')) process.exit(0)

// The header (16:9, 5244x2950; Apple crops it to 21:9 and 3:2): the player,
// a series, the year's figures, no text: three full-colour screens. The panels' phone,
// bleeding off the bottom so the tab bar and what scrolls under it stay out.
const HEADER_WIDTH = 5244
const HEADER_HEIGHT = 2950
const headerPhones = [
  { shot: '08-audio', width: 1300, left: 452, top: 760 },
  { shot: '01-serie', width: 1500, left: 1872, top: 440 },
  { shot: '05-statistiques', width: 1300, left: 3492, top: 760 },
]
const headerHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: ${HEADER_WIDTH}px; height: ${HEADER_HEIGHT}px; overflow: hidden; }
  body { background: radial-gradient(90% 80% at 50% 0%, #22307a 0%, ${MIDNIGHT} 60%, #0c1433 100%);
    font-family: -apple-system, 'SF Pro Display', system-ui, sans-serif; color: #fff; position: relative; }
  .phone { position: absolute; width: ${PHONE_WIDTH}px; box-sizing: border-box; padding: ${BEZEL}px;
    border-radius: 160px; background: #050507; isolation: isolate; transform-origin: top left;
    box-shadow: 0 0 0 12px #a7a29a, 0 120px 240px rgba(0,0,0,.45); }${PHONE_PARTS_CSS}
</style></head><body>
  ${headerPhones
    .map(
      (
        phone,
      ) => `<div class="phone" style="left:${phone.left}px;top:${phone.top}px;transform:scale(${phone.width / PHONE_WIDTH})">
    <img src="file://${join(captures, `${phone.shot}.png`)}"><div class="island"></div>${statusBar}</div>`,
    )
    .join('')}
</body></html>`
await renderPng(
  'header',
  headerHtml,
  HEADER_WIDTH,
  HEADER_HEIGHT,
  join(headerDir, `${LANGUAGE}.png`),
)
