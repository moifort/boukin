# Android end-to-end tests

Every night the test Pixel 8, plugged into pi6, plays Shiori's main journeys and the monkey against a
**local stack**, then one short journey against **production**:

| | Server and data | What is played |
|---|---|---|
| Local | the Nitro server of the checkout and the Firebase emulators, on pi6 (`scripts/e2e.sh`), reached over USB (`adb reverse`) | every journey, the invitation links, the monkey, A's deletion |
| Production | Cloud Run, Firebase Auth, Firestore | `smoke-prod/01-prod-smoke`: A signs up with Google, sees its home, is deleted. No friend, no invitation, three minutes at most |

The local part reads and writes nothing in production; the production part proves that what is deployed
answers, from a sign-up to a deletion. The run disables window, transition and animator animations while
the phone is under test. The on-device guard restores the reader's settings.
Routine: `e2e-nightly` of the stack lib; task
`shiori-e2e-android` on pi6, started by the end of the Android catch-up (fallback 7:00).

## What is tested

| Flow | Journey |
|---|---|
| `00-reset` | A, the throwaway account, deleted if a failed night left it |
| `10-sign-up-and-friends` | B shares an invitation, A signs up and pastes it, they are friends |
| `20-book-journey` | a book typed in, started, rated, reviewed, favourite, edited, deleted |
| `22-reading-lifecycle` | a page typed on the keypad, a book finished, another given up; the "Lus en" figure, Statistics and the status filter follow |
| `30-scan` | the Bel-Ami cover picked from the gallery and read |
| `40-goodreads` | a 150-book Goodreads export previewed and imported |
| `50-friend-library` | A looks at B's shelves, books and series |
| `51-series-volumes` | a series' page, A's own volume, then volume to volume from its volumes row |
| `52-news-release` | the Découvrir tab, then an announced volume's page from the home's "Prochaines sorties" |
| `53-wishlist-watch` | a volume wished from its page, a French edition watched (Guetter), the wishlist, both undone |
| `54-friend-books` | a recording taken from B's shelf onto A's pile, another book of B's wished |
| `55-edit-every-field` | every field of the edit form, as a paper book in a series then as a recording, each read back |
| `56-author-narrator` | the author's page from a book's page, the narrator's page from a recording's |
| `57-cover` | a book's cover chosen among its candidates, then put back |
| `58-recommend-to-friend` | a book recommended to B (inert until Android has "Conseiller à un ami") |
| `59-unfollow-not-interested` | the home's discovery card turned down, a series no longer followed |
| `61-series-opinion` | a series rated, given a heart, merged into another, then a series deleted |
| `62-library-filters` | the pile, the Library's format pills, the books' status menu |
| `63-account-switch` | a book hidden from friends; A signs out, B signs in (A's shelf without it, nothing of B's left on A), A removes B and accepts B's invitation again |
| `64-subscription` | the Premium sheet and "Restaurer mes achats"; the wall (trial, lapsed) on the debug previews |
| `66-avatar` | the avatar changed from the profile, then put back |
| `60-tour` | every main screen opened and captured |
| `67-offline` | airplane mode: what the app opens on, then back online |
| `68-statistics` | the Statistics page, the years and genres read |
| `69-notification-settings` | the alerts settings, one turned off, kept after a relaunch, turned on again |
| `70-finish-and-recommend` | a book finished and recommended from the Library |
| `71-statistics-links` | the Statistics' links: the pile, and a book of one year |
| `72-silence-all-notifications` | every alert silenced, then back on |
| `76-sheet-keyboard` | the title field focused on opening, its search button tapped above the keyboard against an empty fixture |
| monkey | 3,000 random events in the e2e app, seed = the date; only with `E2E_MONKEY=1` (see below) |
| `end/90-delete-account` | A deleted from the app |
| `owner/80-real-library` | the main screens on a real library, as the reader E2E-C (see « A real library ») |
| `smoke-prod/01-prod-smoke` | against production: A signs up through Google, sees its home, is deleted |

## The pieces

- **The app under test** is the `e2e` build type (`com.polyforms.shiori.app.e2e`, "Shiori
  E2E"): a debug build beside the owner's own Shiori on the same phone, with its own Firebase
  app and session. Build Android keeps it as the artifact `shiori-e2e-apk` on every push to
  `main` (secrets `ANDROID_E2E_GOOGLE_SERVICES_JSON`, `ANDROID_DEBUG_KEYSTORE`).
- **Which server it talks to**: `run.sh` writes `local` into the app's `files/e2e-target` before the
  local part (`E2eApplication`). The app then speaks to `127.0.0.1:3000` and to the Auth emulator, under
  the project `demo-shiori`, which exists nowhere. Clearing the app takes the file away: the production
  part starts by that. The manifest removes `FirebaseInitProvider`, which would otherwise start Firebase
  on the real project before the application chooses.
- **The local stack** (`scripts/e2e.sh`): the Auth and Firestore emulators, the Nitro dev server, then
  `scripts/e2e-seed.ts`. It refuses to start without both emulator hosts, so it can never write to
  production. Everything is thrown away at the end. On pi6 the server takes up to three minutes to answer.
- **The seed** holds what a journey expects to find and cannot make itself: B and its library, the shared
  catalogues, the announced volume, Bel-Ami's scan. A journey that names something new of it adds it
  there and to `scripts/e2e-seed.unit.test.ts`, which holds the names on both sides together. A date that
  must stay recent or to come is counted from today.
  Its documents are typed against what the server stores, and `scripts/e2e-check.ts` asks the server every
  argument-free query of the two apps as B before the first journey: a wrong document stops the run there.
- **The accounts**: locally, A and B are accounts of the emulator, switched by a link of the e2e build
  (`shiori://e2e-sign-in?account=…`, `E2eSignInActivity`, inert outside the local part). In production, A
  alone (`shiori.e2e.a@gmail.com`), through Google's account picker, on the phone. The server knows it by
  email (`TEST_USER_EMAILS`): Premium in the app and left out of the admin metrics and of the nightly
  passes. The permanent production B (`copy-account.ts`) is no longer read by any run.
- **Cost**: €0. The local server has no key of any model, and refuses A and B every paid call
  besides (`TEST_USER_EMAILS`, `server/system/subscriber-gate.ts`), as production does: the app is told
  the AI is unavailable, and the page draws what is already known. A flow therefore only asserts what the
  seed or the journey itself wrote:
  - the scan answers Bel-Ami whatever the photo (`NITRO_SCAN_STUB=bel-ami`);
  - the authors, the narrator and the series they open are entries of the seed;
  - the series flow works on Zodiac Academy and A Court of Thorns and Roses, both catalogued:
    rating, heart, merge and deletion are A's own and write no shared catalogue. The merged
    series is never opened: a page holding volumes its catalogue does not list has them
    described by the model;
  - a book taken from B copies B's record, no model;
  - covers come from Amazon and Open Library, free; books are typed in, the Goodreads import
    only reads the file.
- **The gallery stays as the run left it**: the scan flow picks the newest photo, so any picture
  the monkey makes (a random gesture can take a system screenshot) is deleted right after it;
  otherwise the next night would scan it, and be refused. The monkey can open paid paths (a
  series page, "Guetter"): they are refused too.
- **The owner's audio is never started.** The Pixel is a personal phone. The monkey's random keys include
  « play », which Android hands to the last player used, and its gestures reach the home screen and its
  widgets: an audiobook starts and its place is lost. Its random keys are off, the shade stays closed for
  the whole run whatever Do Not Disturb says, and it plays only with `E2E_MONKEY=1`, until a run watched
  with the owner shows that nothing starts.
- **A real library** (`owner-library.json.gz`, in the task's data directory on pi6 only): the seed holds
  what a journey names, this holds what nobody thought of. A copy of the owner's library, with their
  agreement: about 200 books of every age and the shared catalogues, 4,400 documents. Loaded as E2E-C
  after A's deletion, its catalogues taking the place of the seed's. The server is first asked every
  query of the apps and every page (book, series, author) of that library, in about a minute
  (`owner.log`), then the phone opens the main screens. The copy holds no email, no Audible or Kindle
  connection, no photo, and nobody else's name, words or id (`scripts/e2e-owner.ts`, which refuses to
  write a copy where one is left). A host without the file skips this part. To refresh it, read-only and
  without a paid call: `CLOUDSDK_CONFIG=<observer> bun scripts/e2e-owner-snapshot.ts <first name> <file>`.
  To play it without a phone: `E2E_COMMAND='bash -c "bun scripts/e2e-owner-load.ts <file> && bun
  scripts/e2e-check.ts shiori.e2e.c@gmail.com --pages"' scripts/e2e.sh`.
- **Data kept off the repository**: the Goodreads export (`goodreads-e2e.csv`, 150 lines,
  reviews and private notes emptied) lives in the task's data directory on pi6 only.

## Running

On pi6, in the native tools environment (`bun`, `adb`, Java 21 and Maestro in `/opt/outils`):

```sh
android/e2e/run.sh                          # the whole night: install, journeys, monkey, deletion
android/e2e/run.sh --no-install android/e2e/flows/30-scan.yaml   # one flow, installed build, local stack
android/e2e/run.sh --local-only             # the local part alone
android/e2e/run.sh --prod-smoke             # the production part alone
android/e2e/run.sh --maestro ...            # fallback to the standard Maestro CLI
```

By default `run.sh` plays the YAML flows through `android/e2e/fast-runner.ts` (`bun`), which talks
to Maestro's on-device driver (`dev.mobile.maestro.test`) and `adb` directly: about 25 minutes for
a night, against 80 with the Maestro CLI, same flows, `junit.xml`, `commands.json` and screenshots.

- **It waits for the screen, never for a fixed delay.** The frames the app has drawn
  (`dumpsys gfxinfo`) and the focused window tell in 0.1 s whether anything moved. A step acts once
  nothing is drawn any more, and the accessibility tree (0.1 to 0.4 s) is read again only if
  something was. A system window (account chooser, pickers, share sheet) does not count its frames:
  there an element must be read twice at the same place. A fixed sleep added to go faster makes a
  tap land on what is still sliding in: B's Google account for A's, the next row of a menu.
- **Typed text is checked** in its field, and typed again when the keyboard dropped it.
- **A tap waits for what takes it.** A page draws a book's author before its record is there, and the
  name is a link only once it is: the runner taps when the element, or what holds it, says it can be
  tapped. After three seconds it taps all the same, and `maestro.log` says so.
- **A tap a reloading list lost** is made again when the flow says `retryTapIfNoChange: true` (Maestro's
  own word): what was tapped is still at its place three seconds later, and so is most of the screen. Written on every tap that
  opens a page from a cover, a volume or a row, where a second tap does no harm; never on a switch
  nor on a button that sends or deletes. `maestro.log` says « Tapped again » each time and
  `step-*-lost-tap-*` keeps the screen as it was before the new tap: a cover that needs it night after
  night is a defect of the app, to be looked into.
- **The owner's Boukin is never read nor tapped.** It sits on the same phone with the same words: when
  a `back` uncovers it, the runner brings the app under test over it and says so in `maestro.log`.
  The Maestro CLI (`--maestro`) has no such guard.
- **A failed step** leaves its screenshot and `step-*-failure.txt`, the app's own texts and their
  places. A tab drawn but absent from that text is out of the accessibility tree.
- `run.sh` installs Maestro's driver when it is missing: the Maestro CLI removes it as it ends. It
  also holds the phone at a fixed performance level for the run and compiles the app ahead.
- The last lines of `maestro.log` say where the time went, by kind of wait.

A change to the runner is judged on whole nights, two green in a row: a flow played alone starts from
another state and proves little. Pass `--maestro` to compare with the unmodified Maestro CLI.

**A correction ends on a whole green suite, never on the flow it repairs.** Whoever fixes a red
flow, the app or the server replays `run.sh` whole on the fix, repairs what it still finds red and
replays again, merges, then replays it on `main` with the APK of `main`. The work is done once that
last suite is green: every journey, the monkey and A's deletion.

`.github/workflows/test-e2e-scripts.yml` checks each pull request on `android/e2e` or `ios/e2e` without a phone:
the scripts, the guard, the runner and the flows (`flows.unit.test.ts`: known commands, existing
files, every journey in the order). It proves the flows can run, not that they pass.

Output: `~/.claude/taches-donnees/shiori-e2e-android/runs/latest/` (report, JUnit, logs,
the stack's and the server's logs `stack.log` and `server.log`, failure screenshots, the night's video) and `screens/`, the library of every screen captured,
replaced each night.

### Temporary phone settings

`guard-client.sh` starts `phone-guard.sh` detached on the Pixel. Under an exclusive lock in
`/data/local/tmp/boukin-e2e`, the guard saves the three animation scales, both rotation settings,
the stay-awake mask and the Do Not Disturb mode before changing anything. It restores the
original values (including missing settings), checks them and releases the lock before video
processing. An unconfirmed restore fails the run. Fixed performance mode ends, airplane mode
goes off and Wi-Fi comes back on, including after an interrupted offline flow.

The host renews the lease every ten seconds. If the host dies or USB disconnects, the Pixel
starts cleanup after a minute without a renewal. If the Pixel itself reboots or its guard is
killed, the next guard recovers the saved snapshot before taking a new one. Run
`android/e2e/phone-guard.test.sh` on Linux to test recovery without a phone.

### The night's video

Filmed only where `ffmpeg` is installed: without it the pickers could not be blacked out.

A whole night is filmed in one take, from A's reset to A's deletion, journeys and monkey
included, the chapters following each other without a relaunch: `runs/<night>/journey.mp4`, so a session can watch the journey as a reader lives it
and look for what no assertion checks (a layout, a word, a spinner that lingers, a jump).

- **Only the e2e app shows.** For the length of the recording `run.sh` turns Do Not Disturb on
  (total silence: no heads-up), hides the status bar's notification icons and locks its shade
  (`cmd statusbar send-disable-flag statusbar-expansion notification-icons notification-peek`),
  and puts all of it back on exit, whatever happened. If the phone refuses one of them, nothing
  is filmed that night (the log says why). Existing priority-only and alarms-only rules
  stay in place and prevent recording.
- The phone films itself (`screenrecord --time-limit 0`, no limit since Android 14) at half its
  resolution, 1 Mbit/s. After A's deletion, `run.sh` stops it with SIGINT and streams it
  into an unlinked file on pi6. Even a forced exit during masking leaves no raw video there.
  On interruption the runner or the phone guard discards the recording on the Pixel.
- **Chapters.** Each flow's start in the video, from Maestro's own timestamp of its first
  command, is written into the file (a player's chapter menu) and into `report.md`'s "Video"
  table, so a reviewer jumps straight to a flow.
- **The phone's own content is blacked out.** The photo picker lists the phone's photos, the
  file picker and Google's account chooser its accounts, the launcher whatever sits on it, and
  the monkey can open any of them. `video-masks.py` finds those stretches in Maestro's
  timestamps (a picker from the tap that opens it to the command after the tap that closes it,
  the launcher before the first flow, the whole monkey), widens each by 2 s and lists them in
  `masks.txt`; `ffmpeg` paints them black while re-encoding (about half an hour on the Pi, after
  the phone is released). Only the masked copy is kept: a film that cannot be masked is deleted.
  A flow that opens another system picker adds it to `PICKERS` in the same commit.
- **Kept for the last three nights** only (pi6's card has little room). A partial run (chosen
  flows) films nothing.
- **What it shows**: the e2e app on the dedicated test Pixel, A and B's shelves (B's is a copy of
  a real library, as in the screens), and the share sheet. The flows never open the owner's
  Shiori. From the Mac: `ssh pi6 "docker exec holyclaude cat
  /home/claude/.claude/taches-donnees/shiori-e2e-android/runs/latest/journey.mp4" > journey.mp4`.

`sync.sh <flow>` runs one flow from a Mac checkout while writing flows.

While developing, replay only the flow you touched (`run.sh --no-install <flow>`, after
`00-reset` and `10-sign-up-and-friends` when it needs A, then `flows/end`), never a full run:
a full run signs A up and deletes it. Full runs are the night's job. Never cap a shell or
background-command timeout (e.g. 10 min) below the duration of a chained reset + sign-up + retry
+ cleanup, or A's deletion can be killed mid-flight; run `flows/end` in its own command if needed.

### The Pixel from the Mac

`remote-adb.sh` lends the Pixel to a Mac session as if it were on the Mac's own USB: `adb`,
logcat, screencap, Maestro, Android Studio and `./gradlew installDebug` run on the Mac and reach
the phone on pi6.

```sh
android/e2e/remote-adb.sh up                       # take the phone (refused while it is busy)
adb shell getprop ro.product.model                 # then adb, Maestro, Gradle as usual
adb exec-out screencap -p > pixel.png
maestro test android/e2e/flows/60-tour.yaml -e APP_ID=com.polyforms.shiori.app.e2e
android/e2e/remote-adb.sh status                   # who holds the phone
android/e2e/remote-adb.sh down                     # give it back
```

- **How**: the adb server stays in the holyclaude container, where the USB device is, and is
  never restarted. `up` sends `adb-relay.py` into the container, which relays that server on
  the docker bridge address (only pi6 itself reaches it, nothing is published on the network),
  and opens an SSH tunnel from the Mac's `127.0.0.1:5037` to it.
- **The port**: 5037, adb's own, because Maestro knows no other (it ignores
  `ANDROID_ADB_SERVER_PORT`). The Mac's own adb server is stopped for the borrow, so phones on
  the Mac's USB are hidden until `down`; the next `adb` after it starts that server again.
  `REMOTE_ADB_PORT=5038 remote-adb.sh up` keeps them, the Pixel then reached through
  `remote-adb.sh run <cmd>` (or `eval "$(remote-adb.sh env)"`): adb and Gradle, not Maestro.
- **One holder at a time**: the relay takes `phone.lock` in the run's data directory, the lock
  `run.sh` holds for a whole run, and writes who holds it in `phone.holder`. `up` is refused
  while a run (or another Mac) has the phone. A night run that finds a Mac session waits 15
  minutes, then takes the phone back from a session open for two hours or more, else skips the
  night (exit 2, "the phone is in use by a Mac session"). The relay ends with the tunnel
  (`down`, the SSH connection lost, the Mac asleep) and after four hours in any case
  (`REMOTE_ADB_HOURS`).
- **Never** `adb kill-server` during a borrow: it stops the container's server. Never open or
  uninstall the owner's `com.polyforms.shiori.app` on that phone, and leave it as it was
  (airplane mode off, animations on).
- Maestro on the Mac: `brew install mobile-dev-inc/tap/maestro`, with a Java 21
  (`JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home`).

## Writing a flow

- Start with `runFlow: common/home.yaml`, never a relaunch: the night is one take, each chapter
  starting where the previous one left the app, as a reader goes on using it. `home.yaml` closes
  what covers the tab bar (back), unfolds a folded bar, taps "Accueil" twice (a tap on the current
  tab pops its stack to the first page) and relaunches the app only when Home's avatar is still
  not there (a crash, the app in the background), so one red chapter does not take the next ones
  down. A relaunch inside a chapter stays where the journey needs one (a setting kept after a
  relaunch, the offline start, a debug preview, an account switch).
- Reach a tab through `common/tab.yaml` (`env: TAB: "Bibliothèque"`), never a bare tap: without
  relaunches a tab keeps the page an earlier chapter left open, and the second tap brings it back
  to its first page.
- Prefer text and accessibility labels; where the app exposes none (the rating stars, some
  full-screen covers), tap by position and say why in a comment.
- Capture each new screen once with `takeScreenshot: screens/<name>`; never in the photo
  picker, which shows the owner's own photos, nor any other screen that is not Shiori's (the
  share sheet, the account picker).
- A screen that loads from the server is captured through `common/shot.yaml`, with `SCREEN` and
  `LOADED`, a regex of text drawn only once its content is there (a section title, a caption):
  it waits for it, lets the covers settle, then captures. A bare `takeScreenshot` right after a
  tap caught spinners and empty covers (`actu`, `ami-livres`, `liste-envies`… on 2026-12-02).
- No paid call: no new image to scan, no title search, no catalogue build. A page that may
  describe something (an author, a narrator, a series, a volume) is opened only on an entry
  Shiori already holds; never a fictitious series name (an audio series is a catalogue of its
  own, keyed by format).
- Common paths live in `flows/common/` (`open-acotar-series.yaml` opens A's series through its
  author, `sign-out.yaml` and `pick-account.yaml` switch accounts without clearing the app,
  `delete-open-book.yaml` deletes the book whose page is open).
- A flow that scans Bel-Ami names `common/forget-bel-ami.yaml` in its `onFlowComplete`: stopped
  halfway, it still leaves the shelf as the next flows expect it.
- A new flow is added to `flows/config.yaml` by its `name:`, or it does not run.
- What a test account cannot reach (it is Premium by email: the subscription wall) is captured
  on the debug build's previews, `launchApp` with `arguments: {preview: <name>}` (names in
  `DebugPreviews.kt`).
- A flow that changes the phone's state puts it back, and `run.sh` puts it back again on exit
  (airplane mode).
- Typing goes through Gboard: words it does not know are corrected ("Silverberg" became
  "Silver berg"), so type common words. `back` folds the keyboard after an entry in a form;
  `hideKeyboard` may close the sheet itself. A tap in the middle of a filled field puts the
  cursor there: tap its end (`point: "97%,50%"` on the element) before `eraseText`.
- Tapping the current tab goes back to its first page (`ContentView.kt`, `popToRoot`), as on
  iOS: no relaunch needed to reach it.
