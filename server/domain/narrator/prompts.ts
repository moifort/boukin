import type { Language } from '~/domain/shared/language'

const languageNames = new Intl.DisplayNames(['fr'], { type: 'language' })

/** The narrator's catalogue. Runs once per narrator for the whole app, on the
 *  first opening of their page. Everything is written in the app's language. */
export const narratorPrompt = (name: string, language: Language) =>
  `Recherche sur le web ce narrateur de livres audio et renseigne sa fiche.

Narrateur : ${name}

C'est la voix qui lit des livres audio : souvent un comédien, parfois l'auteur lui-même ou un professionnel du doublage.

Renseigne :
- name : son nom tel qu'il est crédité sur les livres audio.
- nationality : sa nationalité, en un mot (« Français », « Américaine »), ou null si tu ne la trouves pas.
- birthYear, deathYear : ses années de naissance et de mort, ou null.
- biography : 2 à 3 phrases qui le présentent comme voix — son métier (comédien, doubleur…), ce qui l'a fait connaître, les livres audio, rôles ou voix françaises marquants. Rien sur sa vie privée. Null si tu ne trouves rien de fiable sur lui.
- wikipediaTitle : le titre EXACT de sa page sur Wikipédia en anglais (en.wikipedia.org), tel qu'il apparaît dans l'URL après /wiki/, ou null s'il n'en a pas. N'invente pas de page.

N'invente rien : un homonyme n'est pas lui, et un narrateur introuvable revient avec des valeurs null.

Toutes les valeurs textuelles doivent être en ${languageNames.of(language)}.`

/** What a narrator recorded, asked once for every reader: a recording is heard
 *  in the language it was read in, whoever opens the page. */
export const recordingsPrompt = (name: string) =>
  `Recherche sur le web les livres audio enregistrés par ce narrateur.

Narrateur : ${name}

Renseigne books : les livres audio qu'il a lus, les plus connus d'abord, 30 au plus. Pour chacun :
- title : le titre exact du livre audio tel que l'éditeur l'a publié, dans la langue où il l'a lu — vérifie-le sur Audible ou le site de l'éditeur, ne le traduis jamais toi-même ;
- originalTitle : le titre dans la langue où le livre a été écrit (identique à title s'il a été écrit dans cette langue) ;
- author : l'auteur du livre, tel qu'il est crédité ;
- language : le code ISO 639-1 de la langue de l'enregistrement ;
- publishedIn : l'année de sortie du livre audio ;
- isbn13 : l'ISBN-13 du livre audio, ou null si tu n'en es pas sûr ;
- seriesName : le nom de la série dont il fait partie, tel qu'il est publié dans cette langue, ou null ;
- volume : son numéro dans la série, ou null.

Une série n'apparaît qu'UNE fois : par le premier tome qu'il a enregistré.

N'invente rien : un enregistrement dont tu n'es pas sûr qu'il l'ait lu est omis, un homonyme n'est pas lui. Un narrateur introuvable revient avec un tableau vide.`
