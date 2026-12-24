import type { InfluencerAccount } from '~/domain/influencer/types'
import type { Language } from '~/domain/shared/language'

const languageNames = new Intl.DisplayNames(['fr'], { type: 'language' })

/** What the web says of an account the reader met on a screenshot. Runs once
 *  per account and language for the whole app, on the first opening of its
 *  page. The biography is written in the app's language; handles never are. */
export const influencerPrompt = (handle: string, seen: InfluencerAccount[], language: Language) =>
  `Recherche sur le web ce compte de réseau social qui parle de livres (BookTok, Bookstagram, BookTube…) et renseigne sa fiche.

Compte vu sur une capture d'écran : ${handle}
${seen.length > 0 ? `Réseaux où il a été vu : ${seen.map((account) => account.platform).join(', ')}` : 'Réseau de la capture inconnu : cherche sur quel réseau ce pseudo publie des avis de livres.'}

Renseigne :
- accounts : ses comptes, y compris celui de la capture, sur les réseaux (tiktok, instagram, youtube, x, threads, bluesky, facebook). Une même personne signe souvent différemment d'un réseau à l'autre. Pour chacun : platform, et handle tel qu'il s'affiche, avec son arobase quand le réseau en met une (pour YouTube, le @ de la chaîne). Ne garde un compte QUE si une source relie les deux : un lien dans la bio de l'un vers l'autre, une page de liens (linktree…), un site personnel, un article qui cite les deux. Un homonyme n'est pas elle. Dans le doute, omets-le.
- biography : 2 phrases au plus qui présentent le compte : ce qu'il lit et partage (genres, format des vidéos), ce qui l'a fait connaître. Rien sur la vie privée. Null si tu ne trouves rien de fiable.
- avatarUrl : l'adresse directe (https) de sa photo de profil si une source publique la donne, ou null. N'invente pas d'adresse.

N'invente rien : un compte introuvable revient avec un tableau vide et des valeurs null.

La biographie doit être en ${languageNames.of(language)}.`
