/**
 * The App Store panels, in their order: the screen each one shows and what it says. Laid out by
 * appstore-panels.ts, captured by device-capture.sh (iPhone) and ipad-captures.ts (iPad).
 */

export type Language = 'fr' | 'en'

/** A region of the capture (1179x2556), lifted out and enlarged. */
export type Region = { x: number; y: number; width: number; height: number }

export type Panel = {
  file: string
  /** The showcase screen captured. */
  screen: string
  title: string
  subtitle?: string
  callout?: Region
  /** Audible, Kindle and Goodreads under the title. */
  services?: boolean
  settle?: number
  /** More launch arguments for this screen. */
  arguments?: string[]
  /** What the iPad shows instead, where its page is laid out otherwise. */
  ipad?: Partial<Pick<Panel, 'screen' | 'arguments'>> & {
    /** A page whose covers run under the status bar: cut off rather than read through them. */
    hidesStatusBar?: boolean
  }
}

/** The panel as the iPad captures it. */
export const onIpad = (panel: Panel): Panel => ({ ...panel, ...panel.ipad })

export const PANELS_OF = (language: Language): Panel[] => {
  const say = (french: string, english: string) => (language === 'en' ? english : french)
  return [
    {
      file: '01-serie',
      screen: 'demo-series',
      title: say(
        'Le prochain tome ? Vous le saurez avant tout le monde',
        'The next volume? You’ll know before anyone',
      ),
      // The coming volume's card: its date, its countdown, its pre-order.
      callout: { x: 59, y: 1592, width: 1062, height: 442 },
      // No callout there: the home opens on the volume just out, its date beside it.
      ipad: { screen: 'home' },
    },
    {
      file: '02-import',
      screen: 'demo-sync-done',
      title: say('Votre bibliothèque se remplit toute seule', 'Your library fills itself'),
      // The services' logos say what is imported; no subtitle, so the phone
      // rises and shows the whole checklist.
      services: true,
      ipad: { hidesStatusBar: true },
    },
    {
      file: '03-scan',
      screen: 'scan-review',
      title: say('Un scan, et le livre est rangé', 'One scan, and it’s shelved'),
      subtitle: say(
        'Photographiez la couverture, tout se remplit',
        'Snap the cover, everything fills in',
      ),
      callout: { x: 0, y: 350, width: 1179, height: 540 },
    },
    {
      file: '04-sorties',
      screen: 'news',
      title: say('Toutes vos sorties au même endroit', 'Every release in one place'),
      subtitle: say('Romans, mangas et livres audio', 'Novels, manga and audiobooks'),
      // No callout: the page speaks for itself.
    },
    {
      file: '05-statistiques',
      screen: 'statistics',
      title: say('Voyez tout ce que vous avez lu', 'See everything you’ve read'),
      subtitle: say(
        'Livres, pages et heures d’écoute, année après année',
        'Books, pages and hours listened, year after year',
      ),
      // Scrolled so the next section, the years of covers, shows under the chart.
      arguments: ['-showcase-anchor', '0.35'],
      callout: { x: 0, y: 100, width: 1179, height: 470 },
      // The figure counts up and the bars rise: captured once they have.
      settle: 7,
      // Everything fits: scrolled, the figures would pass under the tab bar.
      ipad: { arguments: [] },
    },
    {
      file: '06-decouvertes',
      screen: 'suggestion',
      title: say('Des découvertes faites pour vous', 'Discoveries made for you'),
      subtitle: say(
        'Chaque mois, choisies d’après vos coups de cœur',
        'Picked each month from your favorites',
      ),
    },
    {
      file: '07-amis',
      screen: 'recommend-sheet',
      title: say('Conseillez vos coups de cœur', 'Recommend your favorites'),
      subtitle: say('Et voyez ce que lisent vos amis', 'And see what your friends are reading'),
      // The friends and the note left with the book.
      callout: { x: 0, y: 1320, width: 1179, height: 540 },
    },
    {
      file: '08-audio',
      screen: 'player',
      title: say('Écoutez vos livres audio', 'Listen to your audiobooks'),
      subtitle: say(
        'Reprise où vous en étiez, minuterie pour s’endormir',
        'Pick up where you left off, with a sleep timer',
      ),
      // No callout: the player speaks for itself.
    },
  ]
}

/** A tab, or a page drawn alone from its fixtures. */
const flagOf = (panel: Pick<Panel, 'screen'>) =>
  ['home', 'library', 'news', 'friends'].includes(panel.screen)
    ? '-showcase-tab'
    : '-showcase-screen'

/** What the showcase is launched with to draw a panel's screen, dark, in a language. */
export const launchArgumentsOf = (
  panel: Pick<Panel, 'screen' | 'arguments'>,
  language: Language,
): Record<string, string> => {
  const more = panel.arguments ?? []
  return {
    '-showcase': '1',
    [flagOf(panel)]: panel.screen,
    '-showcase-appearance': 'dark',
    '-AppleLanguages': `(${language})`,
    '-AppleLocale': language === 'en' ? 'en_US' : 'fr_FR',
    ...Object.fromEntries(
      more.flatMap((name, index) => (index % 2 === 0 ? [[name, more[index + 1] ?? '']] : [])),
    ),
  }
}
