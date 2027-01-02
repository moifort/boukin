#!/usr/bin/env bun
/**
 * The iPad's captures, taken by Maestro on the Mac's 13" simulator from the showcase
 * fixtures: no iPad, no account, no server.
 *
 *   ios-queue run -- bun scripts/ipad-captures.ts          # every language
 *   ios-queue run -- bun scripts/ipad-captures.ts fr
 *
 * Writes docs/screenshots/captures/<lang>/panels-ipad/NN-name.png, held upright, which
 * `bun scripts/appstore-panels.ts --ipad` lays out, and site/screens/<lang>-ipad.jpg, held
 * wide with its sidebar, which the landing page shows.
 *
 * The app is the last simulator build of this checkout (`scripts/ios-build.sh sim`). An
 * iPad's status bar cannot be hidden without moving the page under it, and it writes the
 * date in the system's own language: the simulator is switched to the language captured,
 * its clock to 9:41, and given back as it was, off.
 */
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { $ } from 'bun'
import {
  isPanelLanguage,
  type Language,
  launchArgumentsOf,
  onIpad,
  PANEL_LANGUAGES,
  PANELS_OF,
} from './appstore-panel-list'

const APP_ID = 'com.polyforms.shiori.app'
const DEVICE = 'iPad-Pro-13-inch'
const DEVICE_HUB = '/Applications/Xcode.app/Contents/Applications/DeviceHub.app'
const repoRoot = join(import.meta.dir, '..')
const app = join(repoRoot, 'build/dd/Build/Products/Debug-iphonesimulator/Boukin.app')

const asked = process.argv.slice(2)
const every = Object.keys(PANEL_LANGUAGES).filter(isPanelLanguage)
const languages = every.filter((language) => asked.length === 0 || asked.includes(language))
if (languages.length === 0) throw new Error(`No captures in that language: ${every.join(', ')}`)
if (!(await Bun.file(join(app, 'Info.plist')).exists()))
  throw new Error(`No build at ${app}: run scripts/ios-build.sh sim`)

type Device = { udid: string; name: string; state: string; deviceTypeIdentifier: string }
const { devices } = (await $`xcrun simctl list devices available -j`.json()) as {
  devices: Record<string, Device[]>
}
const all = Object.values(devices).flat()
const [ipad, another] = all.filter(({ deviceTypeIdentifier }) =>
  deviceTypeIdentifier.includes(DEVICE),
)
if (!ipad || another) throw new Error('One iPad Pro 13" simulator is needed, no more, no less')
const { udid } = ipad
const busy = all.filter((device) => device.state !== 'Shutdown')
if (busy.length > 0)
  throw new Error(`${busy.map(({ name }) => name).join(', ')} is up: one simulator at a time`)

const boot = async () => {
  await $`xcrun simctl boot ${udid}`.quiet()
  await $`xcrun simctl bootstatus ${udid} -b`.quiet()
}
const off = () => $`xcrun simctl shutdown ${udid}`.quiet().nothrow()
const languagesOf = async () =>
  (await $`xcrun simctl spawn ${udid} defaults read -g AppleLanguages`.quiet().text())
    .split('\n')
    .map((line) => line.trim().replace(/[",]/g, ''))
    .filter((line) => line !== '' && line !== '(' && line !== ')')
const localeOf = async () =>
  (await $`xcrun simctl spawn ${udid} defaults read -g AppleLocale`.quiet().text()).trim()
/** Read by the system at its start: written, then the simulator starts again. */
const speak = async (systemLanguages: string[], locale: string) => {
  await $`xcrun simctl spawn ${udid} defaults write -g AppleLanguages -array ${systemLanguages}`.quiet()
  await $`xcrun simctl spawn ${udid} defaults write -g AppleLocale ${locale}`.quiet()
}

/** Maestro has no pause: an element that never comes, waited for and forgiven, is one. */
const pause = (seconds: number) =>
  `- extendedWaitUntil:\n    visible: "never on screen"\n    timeout: ${seconds * 1000}\n    optional: true`
const launch = (launchArguments: Record<string, string>) =>
  `- launchApp:\n    stopApp: true\n    arguments:\n${Object.entries(launchArguments)
    .map(([name, value]) => `      ${JSON.stringify(name)}: ${JSON.stringify(value)}`)
    .join('\n')}`

const capture = async (language: Language) => {
  const panels = PANELS_OF(language).map(onIpad)
  const output = join(repoRoot, 'docs/screenshots/captures', language, 'panels-ipad')
  await mkdir(output, { recursive: true })
  const work = await mkdtemp(join(tmpdir(), 'ipad-captures-'))
  const flow = [
    `appId: ${APP_ID}`,
    `name: "ipad ${language}"`,
    '---',
    '- setOrientation: PORTRAIT',
    ...panels.flatMap((panel) => [
      launch(launchArgumentsOf(panel, language)),
      pause(panel.settle ?? 5),
      `- takeScreenshot: ${JSON.stringify(panel.file)}`,
    ]),
    // The landing page's: the home, wide, its sidebar open.
    '- setOrientation: LANDSCAPE_LEFT',
    launch(launchArgumentsOf({ screen: 'home' }, language)),
    pause(6),
    '- takeScreenshot: "home-wide"',
    '- setOrientation: PORTRAIT',
  ].join('\n')
  await Bun.write(join(work, 'flow.yaml'), flow)
  await $`maestro --device ${udid} test --test-output-dir ${join(work, 'out')} ${join(work, 'flow.yaml')}`.env(
    { ...process.env, MAESTRO_CLI_NO_ANALYTICS: '1' },
  )
  const shots = new Bun.Glob('**/takeScreenshot/*.png')
  for await (const shot of shots.scan(join(work, 'out'))) {
    const name = shot.split('/').at(-1) as string
    const from = join(work, 'out', shot)
    // The landing page speaks French and English alone.
    if (name === 'home-wide.png' && language !== 'fr' && language !== 'en') continue
    if (name === 'home-wide.png')
      await $`ffmpeg -loglevel error -y -i ${from} -vf scale=1600:-2 -q:v 4 ${join(repoRoot, 'site/screens', `${language}-ipad.jpg`)}`
    else await Bun.write(join(output, name), Bun.file(from))
  }
  await rm(work, { recursive: true })
  console.log(`  ${output}`)
}

await $`open -g -a ${DEVICE_HUB}`
await Bun.sleep(3000)
await boot()
const before = { languages: await languagesOf(), locale: await localeOf() }
try {
  for (const language of languages) {
    await speak([PANEL_LANGUAGES[language].system], PANEL_LANGUAGES[language].locale)
    await off()
    await boot()
    await $`xcrun simctl status_bar ${udid} override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3`.quiet()
    await $`xcrun simctl install ${udid} ${app}`.quiet()
    // The build knows no path of this Mac: the covers are read from the app's caches, as on an iPhone.
    const data = (await $`xcrun simctl get_app_container ${udid} ${APP_ID} data`.text()).trim()
    await $`mkdir -p ${data}/Library/Caches/showcase-covers`
    await $`cp -R ${join(repoRoot, 'docs/screenshots/covers')}/. ${data}/Library/Caches/showcase-covers/`
    await $`xcrun simctl privacy ${udid} grant notifications ${APP_ID}`.quiet().nothrow()
    await capture(language)
  }
} finally {
  await speak(before.languages, before.locale).catch((error) =>
    console.error(`The simulator keeps its last language: ${error}`),
  )
  await $`xcrun simctl status_bar ${udid} clear`.quiet().nothrow()
  await off()
}
