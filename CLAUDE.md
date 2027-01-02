# Boukin — Project Directives

<!-- stack:rules -->
Read the relevant indexed rules below before working. Local product constraints and device policy take precedence.
Propose reusable improvements with evidence, scope, risks and a check in the final report. Await explicit approval only for propagation. Finish the original task independently. Never publish a version without permission.
@stack/rules/00-collaboration.md
@stack/rules/01-workflow.md
@stack/rules/02-commits.md
@stack/rules/03-code-review.md
@stack/rules/04-push.md
@stack/rules/05-release.md
@stack/rules/06-changelog.md
@stack/rules/07-appstore.md
@stack/rules/08-copy.md
@stack/rules/09-backend.md
@stack/rules/10-ios.md
@stack/rules/11-ops.md
@stack/rules/12-ci.md
@stack/rules/13-ai.md
@stack/rules/14-infra.md
@stack/rules/15-tooling.md
@stack/rules/16-routines.md
@stack/rules/17-landing.md
@stack/rules/18-design.md
@stack/rules/19-android.md
<!-- /stack:rules -->

Boukin turns a photo of a book cover into a catalogued, rated, annotated
record, and groups a library into series. It is built on the Vinarium stack: everything
structural is transposed from `../vinarium` rather than invented. Shiori (栞, "bookmark"), its first
name, stays only where the stores, Google Cloud or an installed app know it: bundle id, app group,
signing profiles, GCP project, service accounts, API host, URL scheme, preferences kept on the phone.
The code, the Sentry projects and the names shown in the consoles say Boukin.

| Guide | What it holds |
|---|---|
| [docs/ios-guide.md](docs/ios-guide.md) | the iOS app: pure and connected views, atomic layout, loading, previews, builds, captures |
| [docs/android-guide.md](docs/android-guide.md) | the Android mirror and its catch-up |
| [docs/local-server.md](docs/local-server.md) | the local server: accounts, a real library, simulated models, what a change is tried on |
| [docs/board.md](docs/board.md) | the design board and how it stays in sync with the app |
| [docs/orchestrator.md](docs/orchestrator.md) | the parent session: standbys, tickets, checks |
| [docs/reserve-brief.md](docs/reserve-brief.md) | what a standby session reads |
| [docs/reliability.md](docs/reliability.md) | concurrent writes, deadlines, cancelled waits: the rule, an example, the test |
| [docs/api-evolution.md](docs/api-evolution.md) | deprecating and removing GraphQL fields |
| [docs/data-recovery.md](docs/data-recovery.md) | what to do when data is lost |
| [docs/daily-health.md](docs/daily-health.md) | the daily production health pass |


## Language

Everything versioned and technical is written in **English**: commit messages, code, comments,
documentation. The only non-English prose is user-facing copy: the served changelog
translations (`CHANGELOG.fr.md`) and the iOS app's on-screen text (`Localizable.xcstrings`).
The app's strings are written in French in the Swift code and translated in the catalogue into
English, German, Spanish, Italian and Brazilian Portuguese; English is the development language,
the fallback for every other iPhone language. What the server writes for a reader (alerts, AI
texts) is in the same languages, `SUPPORTED_LANGUAGES` in `server/domain/shared/language.ts`.
Never mix languages in a commit message or a comment.

`CHANGELOG.md` is the English source of truth, `CHANGELOG.fr.md` its translation, and from 1.7
`CHANGELOG.de.md`, `.es`, `.it` and `.pt`, kept in lockstep. Version headings carry the App Store version and its release date
(`## 1.0 (2026.10.01)`). Only consequential changes are logged.

**The changelog is written at release time, never during development.** A feature, a fix or a
push leaves both files untouched; they are updated only when an actual App Store release is
cut, from the commits since the previous one, under that release's version and date.

## Commands

| Purpose | Command |
|---|---|
| Typecheck | `bun run typecheck` |
| Tests | `bun run test`, or one suite: `bun run test:unit`, `test:int`, `test:feat` (each file isolated; a bare `bun test` mixes their mocks) |
| Coverage | `bun run test:coverage` |
| Linter | `bun run lint` / `bun run lint:fix` |
| GraphQL schema | `bun run generate:graphql` (then `cd ios && apollo-ios-cli generate`) |
| Schema compatibility | `bun run schema:check` (breaking changes against `origin/main`) |
| Deprecations | `bun run deprecations` (what can be removed, and the build floor) |
| Push everything that waits on `main` | `scripts/push.sh`, on the user's « push » alone (the checks once, then the push of the commit that passed) |
| Push-time checks | `scripts/pre-push.sh`, run by `push.sh` (every check, the iOS suite and the Release compile; one line of verdict, log in `build/pre-push.log`) |
| iOS Release compile | `bun run ios:release-check` (run by `pre-push.sh`) |
| iOS strings | `bun scripts/check-strings.ts <derived-data> --write` after a build (French entry filled, each missing translation listed) |
| Android strings | `bun scripts/android-strings.ts` (the iOS catalogue → `android/…/assets/strings.json`) |
| Android build | `cd android && ./gradlew :app:assembleDebug` (JDK 25: `JAVA_HOME=$(brew --prefix openjdk@25)/libexec/openjdk.jdk/Contents/Home`) |
| Android tests | `cd android && ./gradlew :app:testDebugUnitTest` |
| Android lint | `cd android && ./gradlew :app:lintDebug` (report in `app/build/reports/lint-results-debug.txt`) |
| Local server | `bun run local` (accounts, a real library, simulated models; [guide](docs/local-server.md)) |
| The app on it | `scripts/local-app.sh` (simulator, signed in; what a screen is checked and captured on) |
| Dev server | `bun run dev` |
| Build | `bun run build` |

Runtime: always `bun` / `bunx`, never `npm` / `npx`.

## Workflow

**A session starts on the latest `main`.** Before reading the code, answering about it or changing
it, at the start of a session and again when it resumes after a pause: `git fetch origin`, then
`git rev-list --count HEAD..origin/main`. Behind, the checkout is brought up to date: `git merge
--ff-only origin/main`, or, when commits wait there and no tracked file is modified, `git rebase
origin/main`. Never `--autostash` nor a stash: the modified files may be another session's, at work
on them. When one of these commands refuses, nothing is forced, the code is read from `origin/main`
(`git show origin/main:<file>`), and the user is told. A build slot starts its branch from a `main`
brought up to date this way in the main checkout. Other sessions and the scheduled tasks merge
all day: a checkout a day old describes a project that no longer exists.

1. **Verify before committing.** `bun run typecheck` (`nitro prepare`
   first when routes changed), `bun run test`, `bun run lint`, and `bun run schema:check` when
   the schema changed; when `server/` changed, every page of a real library asked of the local
   server ([docs/local-server.md](docs/local-server.md#what-a-change-is-tried-on)); when `ios/`
   changed, a build of the app (`scripts/ios-build.sh`). CI is not a linter: a lint error is never discovered from a red pipeline. A ticket runs no iOS
   test and no e2e suite: the full iOS suite and the Release compile run once per batch, at the
   push (`scripts/pre-push.sh`); the e2e suites run at night.
2. **Commit freely**, grouping changes as you see fit, with an explicit pathspec. Never touch
   `CHANGELOG.md` / `CHANGELOG.fr.md` in a feature or fix commit.
3. **One push for everything that waits.** A session ends once its work is merged into `main`,
   with one line: how many commits wait for a push (`git rev-list --count origin/main..main`), and
   since when if the oldest is from an earlier day. It asks neither to push nor to install, and
   offers no choice that contains either. The user says « push » once, in any session:
   `scripts/push.sh`, in the background, takes all of `main`, the other sessions' commits
   included. That session follows CI to the end, then installs the pushed commit on the iPhone
   (`scripts/install-device.sh`) once Deploy is green, without asking, when `ios/` changed.
   The script refuses a checkout where another session's files live: it then runs from a clean
   build slot, which it moves onto `main`. This wins over `stack/rules/` where they differ. Nobody pushes a tag, a release or the
   lib without the user's word. Every scheduled task (pi6, cloud, desktop) reaches `main` through
   a pull request that runs every check, iOS Release compile included, and is merged once all are
   green; an empty check list is not green. **`main` has no merge commit**: work lands by rebase or
   fast-forward, a pull request by squash. GitHub enforces it (ruleset « main: linear history »,
   merge commits disabled); a rejected push is rebased, never forced.
4. **The session that pushes repairs its red.** It follows CI to the end and fixes forward.
   **Whoever opens a pull request, or takes one over, comes back to it until it is green, merged,
   and `main` is green after it**: it fixes each red check on the branch (never by weakening the
   check), merges by squash, follows every run of the merge commit, Deploy included, and replays
   what only `main` can prove (the e2e suite the change repairs). A red after the merge is its own
   too, in a new pull request. It hands back only what needs the user: a decision, a secret, a
   release.
   What is still red on `main`, or red with no push behind it (the nightly TestFlight), is
   handled by the CI repair task. Dedicated upgrade tasks own dependency pull requests.
5. **The repository holds `main` and a week of live work.** The daily round closes or deletes
   any pull request (Renovate's apart) or branch with no commit for 7 days, a person's
   included, merged or not. An unmerged branch is first archived under a tag
   `archive/<branch>` for 30 days (`git push origin archive/<b>:refs/heads/<b>` brings it
   back). A person's branch is never pushed to, rerun or merged by a routine.
6. **A board comment is resolved once handled, by the session on its theme.** The session
   makes the change, then resolves the thread without replying (`ArtifactComments` `resolve`,
   or `resolve_comment` of the claude-artifacts server). Only a thread where a question to the
   user still awaits an answer stays open. A child handles its own thread and every later
   comment on its theme (the artboards and screens it works on), and nothing else; the parent
   starts a child for the rest and never handles a comment itself.
7. **A child session ends with the user's validation, asked in the child**: a question with a
   « Valider » button in its own wrap-up. If they ask for changes, it makes them and asks
   again. On their yes a standby frees itself ([docs/reserve-brief.md](docs/reserve-brief.md)).
8. **A UI change is validated twice, board then iOS.** The board comes first: the updated
   board, a capture, the user's validation. Only then the app, a capture of the changed screen
   on the local server (`scripts/local-app.sh`; the fixtures only for what it cannot show,
   [ios-guide](docs/ios-guide.md#captures-the-simulator-on-the-local-server)), and a second
   validation. A change in the prototyping zone stops after the board.
9. **One session on `main`, the others in a build slot.** As soon as more than one session
   changes code, only the first stays in the main checkout. The others work in one of up to
   four slots, `build/wt-1` to `build/wt-4`, named in their brief. A slot is created the first
   time it is needed (`git worktree add --detach build/wt-N main`) and never removed: a fresh
   worktree recompiles everything, a kept one builds incrementally. On a new ticket the session
   checks the slot is clean, then `git switch -C bN-<ticket> main`. Its iOS validation reads
   « Valider et fusionner dans main »; on that yes it rebases, fast-forwards `main`, then
   `git switch --detach main` in the slot and deletes its branch. A session that already
   edited `main` moves only its own files to the slot.
10. **Android is never touched in a ticket.** Features are designed, built and validated on
    iOS; no Kotlin port, no string regeneration (building Android to check a shared `.graphql`
    edit is fine). The nightly catch-up on pi6 ports the iOS commits of `main` in one pull
    request. At a release, Android must have caught up: what the catch-up has not ported is
    ported first. While Google Play is not open the release is iOS alone (`ios-v<version>`);
    once it is, one tag `v<version>` ships both. The checks of a change to `android/` and the
    release steps are in [docs/android-guide.md](docs/android-guide.md).
11. **A bug is looked for elsewhere before its fix is done.** Once the cause is found, search
    for the same mechanism in the other features (every list, page or job built the same way),
    through what the feature uses and what uses it, and between the two sides of one piece of
    data (a list and the page it opens, the app and the server). Fix every place found in the
    same work; when the two sides disagree, make the server the single source. The report says
    where it looked, what it fixed and what was clean.
12. **No spec, no plan, no backlog in the repository: the code is the source of truth.** A
    design is discussed in the session; what is decided goes into the code, the guide it
    changes and the commit message. The docs are technical: how the code is built and run,
    never what a feature is for. A rule is written in the present, without a date, a quote or
    the story of the incident behind it; the commits keep the history.

## Paid API calls

Any feature that calls a paid API (Gemini above all) states its cost before it is built: how
many calls the first run makes, how many per day or month after, multiplied out — rows × formats ×
languages × searches per call — and priced. A grounded Gemini call bills about **four Google
searches**, not one (≈ €0.012 each once the 5,000 free a month are spent), and the logged
`searches` figure undercounts them. A background pass is sized to what a reader is shown, never to
a whole dataset. The figure goes in the commit message.

## API evolution

The GraphQL schema is not versioned: installed builds keep asking for what they were built
against. A field or an argument the app stops using is **deprecated in the same commit**, never
removed there. At every App Store release, `bun run deprecations` lists what a build on sale for
two weeks no longer asks for; one commit removes it and raises `MINIMUM_SUPPORTED_IOS_BUILD` to
the proposed value, which sends older builds to the update screen. Never raise the floor by
hand. The runbook is [docs/api-evolution.md](docs/api-evolution.md).

## Architecture

Domains live in `server/domain/{domain}/` with `types.ts`, `primitives.ts`, `command.ts`
(`XxxCommand` namespace), `query.ts` (`XxxQuery` namespace), optional `business-rules.ts` /
`use-case.ts`, and `infrastructure/{repository.ts, graphql/}`. Repositories are bare functions
(`import * as repository`), private to their domain.

- **Branded types** — `ts-brand` plus Zod constructors in `primitives.ts`, one GraphQL scalar
  per brand. The scalar reuses the brand's constructor rather than restating the rule.
- **Errors** — commands return bare string-literal outcomes (`'not-found' as const`) or the
  domain value; resolvers map them with `match().exhaustive()` and the `notFound` /
  `badUserInput` helpers. `throw` for impossible states.
- **Storage** — native Firestore via `db()` from `server/system/firebase.ts`, only inside
  `infrastructure/repository.ts`. Helpers in `server/utils/firestore.ts`.
- **Naming** — function names carry the business concept, not the technical pattern.
- **Observability** — never `console.*`; log via `createLogger(tag)`. Every `warn` and `error`
  is reported to Sentry, so a caught-and-recovered failure is logged, never swallowed. Keep the
  message constant and pass the rest apart — `logger.warn('cover lookup failed', { error,
  isbn13 })` — so Sentry groups one problem into one issue and keeps the stack. Sentry
  activates only in a built bundle with `NITRO_SENTRY_DSN` set. The apps report production only:
  the App Store's copies on iOS (never Debug or TestFlight), Play's release copies on Android
  (never debug, e2e, benchmark or adb); see the Stack sections of the iOS and Android guides.
- **The reader's language** — lives on the profile (`users/{userId}.language`): written once,
  at onboarding, from `Accept-Language`, and kept whatever the phone says later (a profile older
  than the field takes it at its next launch, through `me`). A resolver
  takes it from `languageOfReader(context)` (one profile read a request, started with the
  request), a scheduled pass from `UserQuery.languagesOf` / `allLanguages`; nothing else reads
  the header, which only stands in while the profile holds no language.
- **Formatter and linter** — `bun fmt` and `bun lint`, configured in `bunfig.toml`: spaces, single quotes, no semicolons, imports sorted, line width 100.

### What is private and what is shared

This is the rule the data model turns on, and getting it backwards is expensive:

- **Collections are flat.** Never a subcollection: every document sits in a top-level
  collection and names its owner in a `userId` field. Accounts live in `users/{userId}`.
- **A book is private.** It lives at `books/{bookId}` with its owner's `userId`, owned by
  exactly one reader, never merged with anyone else's. Two readers who scan the same novel keep two
  independent records. Status, rating and note sit on the record itself — there is no separate
  "library entry" entity.
- **A series catalogue is shared, one per edition language.** It lives at
  `series/{seriesKey}~{language}` (bare `series/{seriesKey}` for volumes that record no
  language), holds no reference to any user, and is keyed by name and author rather than
  randomly, so two readers of the same edition converge on one document and the AI call that
  produced it is paid once. A translation lists its own volumes, names, dates and covers; what
  is announced is written in by Découvrir's release watch, never by the scan. **It is never exposed through library
  sharing**, which shows books only.
- **Paper or screen is one book.** `format` says what the object is (book, manga, audiobook…),
  `media` where a read book is held (`print`, `digital`, or both). A paperback and its Kindle
  copy are one record: whatever arrives on a medium the reader lacks — a scan, a Kindle import
  or sync, `addBook` — joins the record they keep, in the same language. A recording stays its
  own record. The Kindle cover is drawn before any other (`coverSourcesOf`).
- **`hidden` is enforced in one place**, the shared reads of `BookQuery` (`book/query.ts`):
  every read of another reader's books goes through them.

### Series membership is denormalized on purpose

A book carries its series name and volume number. Grouping a 300-book library into sections
must not read one catalogue document per row, so the N+1 is designed out rather than batched
away — which is why the GraphQL context has no loader map. If you add a nested field that
needs the catalogue, add a per-request loader before shipping it.

## Tests

Three suffixes, three CI workflows:

- `*.unit.test.ts` — primitives and business rules, pure functions
- `*.int.test.ts` — commands and queries against the fake Firestore, with read-budget
  assertions via the split `fake.docReads` / `fake.queryReads`, never the combined `fake.reads`
- `*.feat.test.ts` — GraphQL against the built schema

Mock storage with `mock.module('~/system/firebase', () => ({ db: fakeDb }))`.

The fake Firestore has no subcollections, matching the flat layout: `collectionPath` is the
top-level collection a document lives in.

## Database migrations

Forward-only, sequential, no rollback, in `server/system/migration/migrations/`, registered in
`migrations/index.ts`, tracked in the Firestore collection `migration-meta`, triggered by
`POST /admin/migrate`. The Deploy workflow runs them after every deploy; never by hand.

**Migrate when** renaming a field, changing its structure, changing enum values, or removing
stale data. **No migration needed** for a new optional field, a new collection, or changed
query logic.

**A migration that writes `releases` or `authors` itself deletes, once it has written, the compact
indexes built from them**: `release-keys`, `edition-watches`, `release-summaries` and
`chosen-covers` for the first, `author-portraits` for the second, each in its `current` document.
They are rebuilt only while absent, at one read a document; one that writes through the domain's
command keeps them itself.

## Backups and recovery

The `(default)` database has delete protection and seven-day point-in-time recovery; there is
no backup outside it. When data is lost — deleted documents, a failed migration, a deleted
database or project — follow [docs/data-recovery.md](docs/data-recovery.md) before acting, and
never restore the whole database over live writes.

## Local development

`bun run local` is the one to use: it needs no `.env`, no key and no real account
([docs/local-server.md](docs/local-server.md)). What follows is `bun run dev`, the bare server.

`bun run dev` serves on port 3000. `.env` (gitignored, see `.env.example`) needs
`NITRO_DEV_USER_ID` for the dev auth bypass that lets Apollo Sandbox work without a Firebase
token, and `NITRO_AI_SIMULATOR_URL` to have Gemini and Claude played by the simulated models
(`bun scripts/local/ai.ts 3001`, then `http://127.0.0.1:3001`) instead of paying for them.
Both are `import.meta.dev` gated and tree-shaken out of a production bundle.

`/admin/*` admits only a Google ID token minted for one of `NITRO_ADMIN_CALLERS` (the
scheduler's invoker account and the deploy account, set by Terraform in
`infra/admin-callers.tf`) with `NITRO_SELF_URL` as audience; no admin secret exists anywhere.
A dev server sets neither, so its admin routes refuse everybody.

`NITRO_AUDIBLE_KEY` (`openssl rand -base64 32`) seals the Audible device credentials at rest.
Without it the Audible mutations fail with a clear error and nothing else breaks; changing it
makes every stored connection unreadable, so readers would have to connect again.

`NITRO_APNS_KEY_ID`, `NITRO_APNS_PRIVATE_KEY` and `NITRO_APNS_TEAM_ID` send the release
alerts through APNs. Without them every alert is logged instead of sent, and nothing else
changes.

`NITRO_ANTHROPIC_API_KEY` lets Claude choose the month's discoveries in Découvrir. Without it the
line is absent and nothing else changes; in production it is the GitHub secret
`ANTHROPIC_API_KEY`, carried by Terraform into Secret Manager.

The Firestore emulator needs a JDK and the Firebase CLI, neither of which is required for
`bun run test` — the integration tests run against the in-memory fake.

## Identifiers

| | Value |
|---|---|
| Bundle ID | `com.polyforms.shiori.app` |
| GCP project | `shiori-polyforms` |
| Repository | https://github.com/moifort/boukin |
| Region | `europe-west3`, Firestore `eur3` |

## Scheduled tasks

The private supervisor on pi6 reconciles this project's opted-in configuration with T3.
Each task owns its outcome through verification on main and reports in its own conversation.
Dependency review and stack migrations have independent owners. The production procedure
is in [daily health](docs/daily-health.md). The host supplies private capabilities, quota
checks and runbooks. No fallback may expand permissions. Visual work is Codex-only.
Project-specific rules above take precedence over generic examples in generated files.
