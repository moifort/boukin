import type { Language } from '~/domain/shared/language'

const languageNames = new Intl.DisplayNames(['fr'], { type: 'language' })

/** What both calls ask of the bibliography: every work, titled for the
 *  editions a reader of `language` finds on the shelves. */
const bibliographyRules = (
  edition: string,
) => `- series : TOUTES ses séries et tous ses cycles publiés, dans l'ordre de publication. Pour chacune : name, son nom tel qu'il est publié en ${edition} ; volumeCount, le nombre de tomes principaux parus ou annoncés ; firstVolumeTitle, le titre du premier tome en ${edition} ; firstVolumeOriginalTitle, le titre du premier tome dans sa langue d'origine (identique à firstVolumeTitle pour un livre écrit en ${edition}) ; firstVolumeIsbn13, l'ISBN-13 de l'édition en ${edition} du premier tome, ou null si tu ne le trouves pas.
- books : TOUS ses livres publiés qui n'appartiennent à AUCUNE série, dans l'ordre de publication. Pour chacun : title, son titre ; originalTitle, son titre dans sa langue d'origine (identique à title pour un livre écrit en ${edition}) ; language, le code ISO 639-1 de la langue de title ; publishedIn, l'année de parution de l'édition que title nomme ; isbn13, l'ISBN-13 de cette édition, ou null si tu ne le trouves pas.

Les titres sont ceux des éditions en ${edition} : le titre exact sous lequel l'éditeur l'a publié en ${edition} — vérifie-le sur le site de l'éditeur ou d'un libraire, ne le traduis jamais toi-même. Un livre qui n'a jamais été publié en ${edition} garde son titre original, son année et sa langue d'origine. N'invente aucun ISBN : un ISBN dont tu n'es pas sûr est null.

La bibliographie est EXHAUSTIVE : c'est la fiche de référence de l'auteur, lue par tous ses lecteurs. Un auteur prolifique a des dizaines de livres — cite-les tous, pas seulement les plus connus. Consulte sa bibliographie complète (Wikipédia, sites d'éditeurs, bases bibliographiques) avant de répondre.
- Ses œuvres de fiction : romans, novellas, recueils de nouvelles. Pour un auteur de fiction, ses essais, ouvrages de vulgarisation et anthologies qu'il a seulement dirigées n'y figurent pas ; pour un auteur qui écrit surtout des essais, ce sont ses essais.
- Chaque livre apparaît UNE seule fois, sous un seul titre : un tome d'une série n'est JAMAIS dans books, même publié seul.

N'invente rien : un titre dont tu n'es pas sûr qu'il existe est omis. Un auteur introuvable revient avec des tableaux vides.`

/** The author's catalogue. Runs once per author for the whole app, on the first
 *  opening of their page, which is what makes it affordable to ask for the whole
 *  bibliography rather than a line of biography.
 *
 *  Its bibliography is titled for the reader who opened the page: a reader in
 *  French looks for the French editions of what they lack. Everything else is
 *  written in that language too. */
export const authorPrompt = (name: string, language: Language) => {
  const edition = languageNames.of(language) ?? language
  return `Recherche sur le web cet auteur et renseigne sa fiche.

Auteur : ${name}
Langue : ${edition}.

Renseigne :
- name : le nom de l'auteur tel qu'il signe ses livres.
- nationality : sa nationalité, en un mot (« Américain », « Japonaise »), ou null si tu ne la trouves pas.
- birthYear, deathYear : ses années de naissance et de mort, ou null.
- biography : 2 à 3 phrases qui le présentent comme écrivain — ce qu'il écrit, ce qui l'a fait connaître. Rien sur sa vie privée.
- wikipediaTitle : le titre EXACT de sa page sur Wikipédia en anglais (en.wikipedia.org), tel qu'il apparaît dans l'URL après /wiki/, ou null s'il n'en a pas. N'invente pas de page.
${bibliographyRules(edition)}

En dehors des titres, toutes les valeurs textuelles doivent être en ${edition}.`
}

/** An author's bibliography for readers of another language than the ones it
 *  was already asked in: the works alone, the face and the facts being shared. */
export const bibliographyPrompt = (name: string, language: Language) => {
  const edition = languageNames.of(language) ?? language
  return `Recherche sur le web la bibliographie de cet auteur, telle qu'un lecteur en ${edition} la trouve en librairie.

Auteur : ${name}

Renseigne :
${bibliographyRules(edition)}`
}
