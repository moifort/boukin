# The Shiori Board

How the design board and the iOS app stay in sync. Who handles a comment is in
[CLAUDE.md](../CLAUDE.md#workflow) (rules 6 to 8) and [orchestrator.md](orchestrator.md).

## What the board is

"The board" / "the canvas" is the **Shiori Board**, a Design (canvas) artifact:
https://claude.ai/artifact/3zk9AtzsPsT3G32zpQbJxQ, created in the session
`405a183e-410b-4f3b-a71b-e2af0c4ac311`, which is never deleted. It is neither a design-system
artifact nor the SwiftUI previews.

- One `project/<Name>.dc.html` artboard per screen: home (`Accueil-*`), library (`Lib-*`), book
  pages (`Fiche-*`), onboarding (`Onboarding-*`) on the page "App"; variants `V-*`.
- Layout lives in `project/canvas.json` (`boards`, `order`). A new artboard sits 80 px from its
  siblings in the same row, with its `boards` entry and `order` slot.

### How the page "App" is laid out

Three zones, left to right:

- **Écrans** (x = 0): one row per feature in the app's journey, each under its title — Onboarding,
  Accueil, Découvrir, Bibliothèque, Fiches, Feuilles du livre, Ajouter, the not-yet-migrated
  Ajouter captures, Recherche, Amis et partage, Lecteur audio, Réglages. A screen comes first in
  its row, its states stacked under it; a note sits beside the screen it explains.
- **Composants** (x = 8200): `Composants.dc.html`, the index, then one row per component family
  (Boutons d'action, Boutons Envies et « + », Guetter, Couvertures et cartes, Navigation). A row
  is the component's whole collection: its production states first, then its variants. A new
  component sheet joins its family's row and gets a line in the index (its link is the sheet's
  file name; tag « États » or « Variantes »); a new family gets a row and a block.
- **Prototypage** (`Zone-Prototypage.dc.html`, x = 14200): page explorations not built yet,
  one titled group each. The zone artboard is resized to hold its groups.

In Play on the canvas, a line of the index moves the canvas to that sheet, in its family's row.

## Keeping the board alive

An artifact belongs to the session that first published it, and can vanish some time after that
session is deleted.

- The session that creates a board is never deleted. Archiving it is fine.
- A new board is created in a session kept for that purpose ("Shiori Board · ne pas
  supprimer"), whose id is written here next to the link.
- Before deleting sessions in bulk, check that none of them created a board.

## Board first, then code

SwiftUI and the board are always in sync.

- A requested UI change is drawn on the board first, then sent as a capture.
- **Every board validation ask carries a fresh capture.** Each time the user is asked to validate
  the board, a capture of the artboards as they now stand is sent with `SendUserFile` in the same
  turn, the changed screens side by side; after any further edit, a new one. Never ask « Valider ? »
  over a capture that predates the last edit, or with none.
- **Outside the prototyping zone** (`Zone-Prototypage.dc.html`, page "App"): the change goes all
  the way to iOS in the same task — board edit, capture, SwiftUI, capture on the local server, commit.
- **Inside the prototyping zone**: board-only exploration until the user says to build it.
- A change that lands in code by another route (a fix, a refactor) is mirrored on the board in
  the same task.
- **One element, every screen**: changing a badge, label, button or component on one artboard
  means changing it on every artboard that shows it.
- A scrolling screen is ONE artboard drawn at its full length (root height, `$preview` and
  `boards` `h` set to the whole page), never split into a top and a "bas de page" artboard.
- A rail holding a single card draws it full width (353 px on a 393 px phone), as iOS does.
- A prod component is drawn from its SwiftUI source and a real capture, never copied from an
  older artboard, which may lag.

## Validated prototype = production screen

Once the user validates a prototype and it is built on iOS, it leaves the prototyping zone in the
same task:

- the retained design becomes a production artboard on the page "App", next to its sibling
  screens (as a full screen, not cropped), drawn from the SwiftUI source and a real capture;
- every other variant of that prototype moves to the Variants page, marked as in the
  "Variants" section below, and is never touched again;
- the prototyping zone keeps only what is still being explored.

## Variants

- New page variants and explorations go in the prototyping zone. The "Variants" page only
  archives shipped work: once built, a prototype's variants move there and are never touched
  again.
- Variants of a component live in its collection row in the Composants zone, after its
  production states, and are listed in `Composants.dc.html` with the « Variantes » tag.
- A variant artboard shows only the part that varies (the hero, the card), cropped in root
  height, `$preview` and its `boards` `h`. Alternatives to one question stack in a column,
  80 px apart.
- Variants of a component are ONE artboard like `Bouton-ajout.dc.html`: black ground, a title, one
  section per option, the current one first, no phone mock. A phone mock only for page variants.
- Once the user picks a variant, mark it (3 px `#30d158` ring and a green "✓ Retenue" pill), then
  apply it to every artboard showing that element.

## Comments and production

- **A comment** is handled by the session working on its theme, which resolves the thread once
  the change is made, without replying (CLAUDE.md, Workflow rules 6 to 8). How the parent hands
  comments out is in [orchestrator.md](orchestrator.md).
- **Only the parent listens to the board.** A publish arms a watch with automatic replies: any
  other session turns it off after each publish (`ArtifactComments` `watch`, `on: false`, or
  `unwatch` of the claude-artifacts server).
- **What « up to date » means.** Every screen shipped on `main` has a production artboard on
  the page "App", drawn from its SwiftUI source and a real capture (the local server first, the
  fixtures otherwise), showing what the app shows today: same elements, same copy, same order. The
  prototyping zone and the archived variants are exempt; a component sheet's production states
  are not.
- **A UI ticket is not closed until the board shows what was merged.** The session's report
  names the artboards it brought up to date.
- **The audit covers what changed.** A session handed the audit takes the screens touched since
  the last one (`git log <last audit>..main -- ios/Boukin/Features`), compares their production
  artboards with the SwiftUI on `main` and a fresh capture, redraws what only lags, and lists
  for the user what needs a design choice (which variant, what to drop). It publishes, sends one
  overview capture, and reports one table, « artboard · what lags · fixed / left and why ». A
  whole-board audit runs once per release.

## Logos

The services' logos are files, never redrawn: `project/logos/audible.svg` and
`project/logos/kindle.svg` on the board, the same SVGs as the iOS asset catalogue's
`audible-logo` and `kindle-logo` ([ios-guide.md](ios-guide.md#design-conventions)). An
artboard inlines their paths in white, at the size the screen draws them. Amazon has no SVG:
`project/logos/amazon.png` is the same image as the iOS asset `amazon-logo`, drawn in the box
the screen gives it. The line of what readers make of a book draws Goodreads as
`project/logos/goodreads-carre.svg`, the iOS asset `goodreads-badge`. A mark is sized by its drawn glyph, as `ServiceLogo` does on iOS, never by
the padded box of its file.

## File budget

The board takes at most 512 files, counted, not weighed: a lighter image frees nothing, only a
removed file does. It filled up silently because publishes added images and never removed the
ones they replaced. So every publish that touches images:

- **removes what it replaces**: an image an artboard stops naming is mapped to `null` in the
  same publish;
- **reuses before adding**: a new image is first compared with the existing ones (same cover,
  same capture), and an existing file is named rather than a copy uploaded;
- **inlines the small ones**: an icon, logo or avatar under ~15 KB used by one artboard goes in
  as a data URI, not a file;
- **inlines a capture artboard's capture**: an artboard that only shows one iOS capture (a
  402 × 874 `<img>`) carries it as a data URI, so it costs one file instead of two. Before
  removing the capture's file, grep every artboard for its path: another one may still name it
  (`non-migres/premium.jpg` is also the background of `Premium-restaurer-rien`);
- **archives shipped variants by removing them**: once a variant is in production, its rejected
  siblings leave the board (artboard and `canvas.json` entry, plus any row in `Composants`
  pointing at them), with the user's OK; git history and the commits keep the decision;
- **checks the room first**: read the board's files (`Artifact` `read` with `paths`, or
  `read_file` of the claude-artifacts server) and run
  `bun scripts/board-files.ts <dir>`. It counts the files, lists duplicates, unreferenced files
  and inlinable images, and warns under 50 free slots. Nothing is removed without the user's OK.

Kept although no artboard names them: `project/logos/*.svg` (the reference logos) and
`project/e2e-android/screens-4.jpg` (the E2E publish always sends four sheets). At this size the
room comes from artboards, not images.

## Capturing artboards

Artboards reference images as `/_blob/<id>`, served only by the board's frame origin.

1. In the built-in browser open the board, read `document.querySelector('iframe').src`.
2. In a second tab open that `_t` URL, then `https://<id>.frame.claudeusercontent.com/x`.
3. There, `fetch('/_f/<version>/project/<Name>.dc.html')`, drop the `support.js` line, put each
   file in an `iframe.srcdoc` sized to its `$preview`, and screenshot.

Every publish makes a new version and invalidates the token: repeat steps 1–2. Fresh PNG uploads
can answer 404 on the frame origin; publish them as support files under `project/` instead.

## Captures E2E Android

The last section of the page "App" (under the lowest row) shows every screen the nightly Android
E2E run captures on the Pixel 8 plugged into pi6 (`android/e2e/`), unsorted, replaced at each
publish, never kept. `bun scripts/e2e-board.ts` fetches the screens over SSH and builds the
artboards and the sheets under `build/e2e-board/`; it is run by hand from the Mac (pi6 cannot
publish) and never touches another artboard.

- One artboard per sheet, side by side (`E2E-Android.dc.html`, then `E2E-Android-2.dc.html` …
  `-4`), 40 screens each in 8 columns, about 5300 px tall: the canvas clips an artboard past
  8000 px a side. A part with no screen is taken off the board.
- Only Boukin's own screens are captured, never a system sheet.
- The screens travel as a fixed set of four sheets, `project/e2e-android/screens-1.jpg` …
  `screens-4.jpg`, cut into tiles by `background-position`; an unused sheet is an 8 × 8
  placeholder, so a run adds or removes no file. Each sheet holds 40 tiles at display size
  (10 × 4 of 402 × 893 px), 160 screens in all; the script stops past that. Never one sprite of
  every screen: past 16384 px a side browsers no longer decode it and every tile shows black.
