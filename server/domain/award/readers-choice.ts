import type { ReadersChoiceCategory } from '~/domain/award/types'

/** One book the readers of Goodreads voted for, with every category it won,
 *  the one its card names first. */
export type ReadersChoiceEntry = {
  title: string
  author: string
  categories: readonly ReadersChoiceCategory[]
  /** The cover of the edition crowned, on a store's image server. */
  coverUrl: string
  /** Set on a volume that cannot be read without the ones before it. A book
   *  set in another's world but read on its own, as The Midnight Train, is
   *  none. */
  isSequel?: boolean
}

/** The year of the vote below, as Goodreads names it. */
export const READERS_CHOICE_YEAR = 2026

/** The winners of the latest Goodreads Choice Awards, in the site's order of
 *  categories, a book crowned twice listed once.
 *
 *  Versioned rather than looked up: one vote a year, announced early in
 *  December, whose list and year replace this one in one commit. Read on
 *  https://www.goodreads.com/choiceawards/best-books-2026 on 2026-12-28. */
export const READERS_CHOICE: readonly ReadersChoiceEntry[] = [
  {
    title: 'Yesteryear',
    author: 'Caro Claire Burke',
    categories: ['fiction', 'debut-novel'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/83/35/a9/8335a977-61f3-2f2c-22e2-a0551cf8707f/9780593804223.d.jpg/600x600bb.jpg',
  },
  {
    title: 'The Calamity Club',
    author: 'Kathryn Stockett',
    categories: ['historical-fiction', 'audiobook'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/93/82/b8/9382b86f-3263-9087-0b63-6f1aaf51935a/9781954118829.jpg/600x600bb.jpg',
  },
  {
    title: 'Mad Mabel',
    author: 'Sally Hepworth',
    categories: ['mystery-thriller'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/20/be/b6/20beb6c3-8be8-779f-b6d8-74ec78bd3ce9/9781250284556.jpg/600x600bb.jpg',
  },
  {
    title: 'The Night We Met',
    author: 'Abby Jimenez',
    categories: ['romance'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/c8/db/cb/c8dbcba3-48ff-a065-24bc-440b89a85e71/9781538759233.jpg/600x600bb.jpg',
  },
  {
    title: 'Threshing Day',
    author: 'Rebecca Yarros',
    categories: ['romantasy'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication211/v4/bd/20/19/bd201947-420f-0ee9-7c1b-935b26eb266d/9781682818527.jpg/600x600bb.jpg',
    isSequel: true,
  },
  {
    title: 'The Midnight Train',
    author: 'Matt Haig',
    categories: ['fantasy'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication211/v4/70/e3/ba/70e3ba1e-5532-ba0d-8d3c-e4c30d5e2090/9780593833384.d.jpg/600x600bb.jpg',
  },
  {
    title: 'A Parade of Horribles',
    author: 'Matt Dinniman',
    categories: ['science-fiction'],
    coverUrl: 'https://covers.openlibrary.org/b/id/15769650-L.jpg',
    isSequel: true,
  },
  {
    title: 'Kiss Slay Replay',
    author: 'Rachel Harrison',
    categories: ['horror'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication211/v4/39/68/76/39687657-f93d-f767-c508-2d26f0e812c4/9798217188581.d.jpg/600x600bb.jpg',
  },
  {
    title: 'Release Me',
    author: 'Tahereh Mafi',
    categories: ['young-adult-fantasy'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication211/v4/f2/65/56/f26556a8-029a-ab36-10f3-cb9428cff98d/9780063419070.jpg/600x600bb.jpg',
    isSequel: true,
  },
  {
    title: 'Heartstopper: Volume Six',
    author: 'Alice Oseman',
    categories: ['young-adult-fiction'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/eb/b5/fb/ebb5fb61-b027-b839-8fe8-4f44cf7d1591/9781546102465.jpg/600x600bb.jpg',
    isSequel: true,
  },
  {
    title: 'London Falling',
    author: 'Patrick Radden Keefe',
    categories: ['nonfiction'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication211/v4/1c/0d/79/1c0d79ae-1230-6969-fb01-de3e83944ae2/9780385548540.d.jpg/600x600bb.jpg',
  },
  {
    title: 'Strangers',
    author: 'Belle Burden',
    categories: ['memoir'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication211/v4/2a/ae/e9/2aaee94e-11df-4df6-8ab3-7a05d5adca4b/9780593733325.d.jpg/600x600bb.jpg',
  },
  {
    title: "Ain't Nobody's Fool",
    author: 'Martha Ackmann',
    categories: ['history-biography'],
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/41/79/58/41795882-425d-90eb-0435-e7a389aa430e/9781250286864.jpg/600x600bb.jpg',
  },
]
