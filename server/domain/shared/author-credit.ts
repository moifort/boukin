import { foldedText } from '~/utils/slug'

/** The roles a store writes inside a contributor's own name, in the languages
 *  it sells in: Audible files the translator, the preface, the editor and the
 *  illustrator under `authors`, as "Danusia Stok - translator" or
 *  "Walter Isaacson - introduction". Matched after a dash or inside brackets,
 *  never alone, so a name that merely ends in one of these words stays a name. */
const ROLES = [
  // translation
  'translator',
  'translated',
  'trans.',
  'translation',
  'traducteur',
  'traductrice',
  'traduction',
  'traduit',
  'trad.',
  'übersetzer',
  'übersetzerin',
  'übersetzung',
  'übersetzt',
  'traduttore',
  'traduttrice',
  'traduzione',
  'traductor',
  'traductora',
  'traducción',
  'tradutor',
  'tradutora',
  'tradução',
  'vertaler',
  'vertaling',
  // around the text
  'introduction',
  'introduced by',
  'intro',
  'foreword',
  'afterword',
  'preface',
  'préface',
  'préfacier',
  'préfacière',
  'postface',
  'avant-propos',
  'prologue',
  'epilogue',
  'épilogue',
  'vorwort',
  'nachwort',
  'einleitung',
  'prefazione',
  'introduzione',
  'introducción',
  'prólogo',
  'prologo',
  'commentary',
  'commentaire',
  'notes',
  'annotations',
  // editing and pictures
  'editor',
  'edited by',
  'ed.',
  'eds.',
  'éditeur',
  'éditrice',
  'editeur',
  'editrice',
  'herausgeber',
  'herausgeberin',
  'compiler',
  'illustrator',
  'illustrated by',
  'illus.',
  'illustrations',
  'illustrateur',
  'illustratrice',
  'adaptation',
  'adapted by',
  'adapter',
  'adaptateur',
  'adaptatrice',
  'contributor',
  // voices
  'narrator',
  'narrated by',
  'read by',
  'narrateur',
  'narratrice',
  'lu par',
  'sprecher',
  'sprecherin',
]

const ROLE = ROLES.map((role) => role.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')).join('|')
/** A role opening the end of the name, after a spaced dash, an unspaced long
 *  dash, a comma or a colon, or in brackets: "X - introduction", "X—Translator",
 *  "X (Préface)", "X, editor". Whatever follows the role goes with it ("traduit
 *  du russe", "translator (French)", "introduction - notes"); a hyphen inside a
 *  name ("Jean-Philippe") is never a separator. */
const CREDIT = new RegExp(
  String.raw`(?:\s+-|\s*[\u2013\u2014,:]|\s*[([])\s*(?:${ROLE})(?=$|[\s.,;:&/)\]-]).*$`,
  'i',
)

/** A name with the role the store wrote in it taken out: "Walter Isaacson -
 *  introduction" reads "Walter Isaacson". A name with no role comes back as it
 *  was, trimmed. */
export const nameWithoutRole = (name: string): string => name.replace(CREDIT, '').trim()

/** Whether the store wrote a contributor's role in the name: a translator, a
 *  preface, an editor credited among the authors though they are not one. */
export const isContributorCredit = (name: string): boolean => CREDIT.test(name)

/** Who actually wrote it, from the names a store credits as authors.
 *
 *  A credit tagged with a role is dropped: the reader would otherwise find the
 *  translator, or the writer of an introduction, among the book's authors and
 *  as an author of their own beside the real one. Boukin has nowhere to record
 *  them. When every credit is tagged, the names are kept without their role
 *  instead: a book left with no author loses its line and its place in a saga,
 *  which is keyed on its first author. A name credited twice is kept once. */
export const authorsAmongCredits = (names: readonly string[]): string[] => {
  const credits = names.map((name) => ({
    name: nameWithoutRole(name),
    tagged: isContributorCredit(name),
  }))
  const wrote = credits.filter((credit) => !credit.tagged)
  const seen = new Set<string>()
  return (wrote.length > 0 ? wrote : credits)
    .map((credit) => credit.name)
    .filter((name) => {
      const key = nameFoldOf(name)
      if (!name || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

/** A name folded for comparison: no accents, no case, punctuation collapsed.
 *  Not `slugify`, which drops a title's leading article and would fold
 *  "A. Smith" and "L. Smith" to one person. Kept whole for a script the fold
 *  keeps nothing of. */
const nameFoldOf = (name: string): string =>
  foldedText(name).replace(/['’]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() ||
  name.trim().toLowerCase()

/** The key two spellings of one person meet on, looser than an author's key:
 *  the role taken out, the words in any order and initials run together, so
 *  "Isaacson, Walter", "Walter Isaacson - introduction" and "Walter Isaacson"
 *  meet, as do "J.R.R. Tolkien" and "JRR Tolkien". Only to find duplicates for
 *  a person to review: two namesakes meet on it too. */
export const personMatchKeyOf = (name: string): string => {
  const words = nameFoldOf(nameWithoutRole(name)).split(/\s+/)
  const joined = words.reduce<string[]>((kept, word, index) => {
    const initials = word.length === 1 && words[index - 1]?.length === 1
    return initials ? [...kept.slice(0, -1), `${kept.at(-1)}${word}`] : [...kept, word]
  }, [])
  return joined.sort().join(' ')
}
