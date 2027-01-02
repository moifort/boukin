/**
 * The App Store panels, in their order: the screen each one shows and what it says. Laid out by
 * appstore-panels.ts, captured by device-capture.sh (iPhone) and ipad-captures.ts (iPad).
 */

/** The languages the panels are made in, each with what the app and the system are set to. */
export const PANEL_LANGUAGES = {
  fr: { app: 'fr', system: 'fr-FR', locale: 'fr_FR' },
  en: { app: 'en', system: 'en-US', locale: 'en_US' },
  de: { app: 'de', system: 'de-DE', locale: 'de_DE' },
  es: { app: 'es', system: 'es-ES', locale: 'es_ES' },
  it: { app: 'it', system: 'it-IT', locale: 'it_IT' },
  pt: { app: 'pt-BR', system: 'pt-BR', locale: 'pt_BR' },
} as const

export type Language = keyof typeof PANEL_LANGUAGES

export const isPanelLanguage = (language: string | undefined): language is Language =>
  language !== undefined && language in PANEL_LANGUAGES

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
  const say = (...[fr, en, de, es, it, pt]: [string, string, string, string, string, string]) =>
    ({ fr, en, de, es, it, pt })[language]
  return [
    {
      file: '01-serie',
      // The home opens on the volume just out, its date beside it.
      screen: 'home',
      settle: 8,
      title: say(
        'Le prochain tome ? Vous le saurez avant tout le monde',
        'The next volume? You’ll know before anyone',
        'Der nächste Band? Du weißt es als Erster',
        '¿El próximo tomo? Lo sabrás antes que nadie',
        'Il prossimo volume? Lo saprai prima di tutti',
        'O próximo volume? Você saberá antes de todos',
      ),
    },
    {
      file: '02-import',
      screen: 'demo-sync-done',
      title: say(
        'Votre bibliothèque se remplit toute seule',
        'Your library fills itself',
        'Deine Bibliothek füllt sich von selbst',
        'Tu biblioteca se llena sola',
        'La tua libreria si riempie da sola',
        'Sua biblioteca se enche sozinha',
      ),
      // The services' logos say what is imported; no subtitle, so the phone
      // rises and shows the whole checklist.
      services: true,
      ipad: { hidesStatusBar: true },
    },
    {
      file: '03-scan',
      screen: 'scan-review',
      title: say(
        'Un scan, et le livre est rangé',
        'One scan, and it’s shelved',
        'Ein Scan, und es steht im Regal',
        'Un escaneo, y ya está en su sitio',
        'Una scansione, e il libro è a posto',
        'Uma foto, e o livro está na estante',
      ),
      subtitle: say(
        'Photographiez la couverture, tout se remplit',
        'Snap the cover, everything fills in',
        'Cover fotografieren, der Rest kommt von selbst',
        'Haz una foto y todo se rellena solo',
        'Fotografa la copertina, il resto si compila',
        'Fotografe a capa, o resto se preenche',
      ),
      callout: { x: 0, y: 350, width: 1179, height: 540 },
    },
    {
      file: '04-sorties',
      screen: 'news',
      title: say(
        'Toutes vos sorties au même endroit',
        'Every release in one place',
        'Alle Neuerscheinungen an einem Ort',
        'Todas las novedades en un solo lugar',
        'Tutte le uscite in un solo posto',
        'Todos os lançamentos em um só lugar',
      ),
      subtitle: say(
        'Romans, mangas et livres audio',
        'Novels, manga and audiobooks',
        'Romane, Manga und Hörbücher',
        'Novelas, manga y audiolibros',
        'Romanzi, manga e audiolibri',
        'Romances, mangás e audiolivros',
      ),
      // No callout: the page speaks for itself.
    },
    {
      file: '05-statistiques',
      screen: 'statistics',
      title: say(
        'Voyez tout ce que vous avez lu',
        'See everything you’ve read',
        'Sieh alles, was du gelesen hast',
        'Mira todo lo que has leído',
        'Guarda tutto quello che hai letto',
        'Veja tudo o que você leu',
      ),
      subtitle: say(
        'Livres, pages et heures d’écoute, année après année',
        'Books, pages and hours listened, year after year',
        'Bücher, Seiten und Hörstunden, Jahr für Jahr',
        'Libros, páginas y horas de escucha, año tras año',
        'Libri, pagine e ore di ascolto, anno dopo anno',
        'Livros, páginas e horas ouvidas, ano após ano',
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
      title: say(
        'Des découvertes faites pour vous',
        'Discoveries made for you',
        'Entdeckungen, die zu dir passen',
        'Descubrimientos hechos para ti',
        'Scoperte fatte per te',
        'Descobertas feitas para você',
      ),
      subtitle: say(
        'Chaque mois, choisies d’après vos coups de cœur',
        'Picked each month from your favorites',
        'Jeden Monat nach deinen Favoriten ausgewählt',
        'Elegidos cada mes a partir de tus favoritos',
        'Scelte ogni mese in base ai tuoi preferiti',
        'Escolhidas todo mês a partir dos seus favoritos',
      ),
    },
    {
      file: '07-amis',
      screen: 'recommend-sheet',
      title: say(
        'Conseillez vos coups de cœur',
        'Recommend your favorites',
        'Empfiehl deine Lieblingsbücher',
        'Recomienda tus favoritos',
        'Consiglia i tuoi preferiti',
        'Recomende seus favoritos',
      ),
      subtitle: say(
        'Et voyez ce que lisent vos amis',
        'And see what your friends are reading',
        'Und sieh, was deine Freunde lesen',
        'Y mira qué leen tus amigos',
        'E guarda cosa leggono i tuoi amici',
        'E veja o que seus amigos estão lendo',
      ),
      // The friends and the note left with the book.
      callout: { x: 0, y: 1320, width: 1179, height: 590 },
    },
    {
      file: '08-audio',
      screen: 'player',
      title: say(
        'Écoutez vos livres audio',
        'Listen to your audiobooks',
        'Hör deine Hörbücher',
        'Escucha tus audiolibros',
        'Ascolta i tuoi audiolibri',
        'Ouça seus audiolivros',
      ),
      subtitle: say(
        'Reprise où vous en étiez, minuterie pour s’endormir',
        'Pick up where you left off, with a sleep timer',
        'Weiter, wo du aufgehört hast, mit Sleeptimer',
        'Sigue donde lo dejaste, con temporizador para dormir',
        'Riprendi da dove eri, con il timer per dormire',
        'Continue de onde parou, com timer para dormir',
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
    '-AppleLanguages': `(${PANEL_LANGUAGES[language].app})`,
    '-AppleLocale': PANEL_LANGUAGES[language].locale,
    ...Object.fromEntries(
      more.flatMap((name, index) => (index % 2 === 0 ? [[name, more[index + 1] ?? '']] : [])),
    ),
  }
}
