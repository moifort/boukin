# iOS end-to-end tests

The counterpart of the Android nightly run ([android/e2e/README.md](../../android/e2e/README.md)):
Maestro flows played on the Mac's simulator, every journey against the **local stack** of
`scripts/e2e.sh` (the Nitro server and the Firebase emulators, on the Mac itself), then one short journey
against **production**: iOS's own throwaway reader signs up, sees its home and is deleted, with no friend
and in under three minutes. Task `shiori-e2e-ios` on pi6 (routine `e2e-nightly` of the stack lib, iOS
side), every night at 5:45.

**Which server it talks to** is two defaults of the app `run.sh` writes before the local part and deletes
after it: `serverURL` (`http://127.0.0.1:3000`) and `uiTestAuthEmulator` (`127.0.0.1:9099`). The emulators
run under the project id of `GoogleService-Info.plist`: a token carries its project, and only the name is
shared. B, its library and what the journeys expect come from `scripts/e2e-seed.ts`, as on Android.

## How it is meant to run

The Mac stays on in the workshop, on Wi-Fi and on power. At 5:45 pi6 connects to the Mac over SSH and runs
`ios/e2e/run.sh` in a checkout of `main` kept for it; the Mac builds the e2e app, boots the one
existing simulator through DeviceHub, runs the flows, and pi6 copies the report and the screens
back (`$E2E_DATA/runs/latest/`, `$E2E_DATA/screens/`).

```sh
ios/e2e/run.sh                      # the local journeys, the reader's deletion, then production's short one
ios/e2e/run.sh --local-only         # the local part alone
ios/e2e/run.sh --prod-smoke         # the production part alone
ios/e2e/run.sh --showcase           # the showcase flows: no account, no server
ios/e2e/run.sh --tablet             # the iPad's journey alone: no account, no server
ios/e2e/run.sh --no-build ios/e2e/flows/20-book-journey.yaml   # one flow, last build
```

`$E2E_DATA` is `~/.claude/taches-donnees/shiori-e2e-ios` (fourteen runs kept).

**While developing, replay only the flow you touched** (`run.sh --no-build <flow>`), never a
full run: a full run signs the iOS reader up and deletes it, and holds the simulator for its
whole length. Full runs are the night's job. A flow that needs the reader signed in (`20`,
`60`) finds none after a full run's deletion: replay `00-reset` and `10-sign-up-and-friends`
before it.

## The iPad

The night ends on the iPad, once the iPhone's simulator is off: one simulator at a time on this Mac.
`tablet/10-ipad` plays what differs there and nothing else: the page upright then wide, the sidebar and
one of its lists, the plus in the corner and its sheet. It runs on the showcase library, with no account
and no server, on the Mac's one iPad mini, the size with the least room. A Mac that holds no iPad mini, or
several, fails that part and says so; none is ever created. The report has a line of its own, « iPad: ».
An iPad already up is used and left up.

## The sign-in

iOS offers Sign in with Apple only, and Apple's sheet is a system process no test can drive.
The e2e build signs the test readers in by **Firebase email and password** instead:

- **The e2e build** is the Debug build compiled with the `E2E` condition
  (`SWIFT_ACTIVE_COMPILATION_CONDITIONS='$(inherited) E2E'`, set by `run.sh` on the command
  line, no extra configuration in the project). `UITestEnvironment.swift` then reads
  `-e2eAccount <email>` at launch, and `shiori://e2e-sign-in?account=<email>` while it runs,
  and signs that account in. The flows switch accounts by the link, on the running app: a
  relaunch ended the process that promised the invitation link B had copied (a share sheet
  copies a promised `public.url`), and the new reader found nothing to paste. The code sits inside `#if DEBUG`
  and `#if E2E`: no Release build, so no App Store or TestFlight build, contains it (checked by
  `bun run ios:release-check`).
- **Two readers.** Locally, both are accounts of the Auth emulator, with one password that opens nothing
  else; B comes from the seed. In production, the iOS reader alone, with its real password: B is
  neither signed in nor read there.
  - **The iOS reader** is `shiori.e2e.a+ios@gmail.com` (first name `E2E-iOS`), password only,
    thrown away every night and signed up again by the run. It is iOS's own: Android's A
    (`shiori.e2e.a@gmail.com`) is never signed in or deleted by iOS. On 2026-12-02 the two
    suites shared A, and the iOS reset deleted it under the running Android suite (26 flows
    failed). `run.sh` refuses to start if a flow names Android's A, and
    `common/delete-account.yaml` deletes only a profile named `E2E-iOS`.
  - The iOS reader must be in `TEST_USER_EMAILS` (the repository variable the Deploy
    workflow hands the server): Premium, and let in by the password guard.
- **The passwords** live in `~/Code/.shiori-e2e.env` (mode 600, never in the repository).
  `run.sh` writes them into `ios/Boukin/Shared/E2ESecrets.swift` (gitignored) before the
  build, so they never travel as a launch argument that Maestro would print in its logs.
- **The server refuses a password sign-in for any other email**
  (`server/system/auth/password-sign-in.ts`, in `server/middleware/auth.ts`): once the provider
  is on, anyone can create a password account on the Firebase project, and such an account
  gets a 401 on every request. Rejected alternative for now: an Identity Platform blocking
  function (`beforeCreate`) that would refuse the account itself; it needs a Cloud Function of
  its own, worth it only if strangers' password accounts ever pile up.
- **The bundle id stays `com.polyforms.shiori.app`**: on the simulator nobody else's Boukin is
  installed, and a `.e2e` id would need its own Firebase iOS app and a share extension id to
  match. Android keeps a separate `.e2e` id because the run shares the owner's own phone.

## What the user does once

1. **Turn the Email/Password provider on**: the `infra/auth.tf` change of this branch
   (`email { enabled = true, password_required = true }`), applied by the Deploy workflow on
   push, together with the server check. Never applied from the Mac.
2. **Set the passwords**, once the deploy is done:
   ```sh
   gcloud auth application-default login     # if the credentials have expired
   bun ios/e2e/set-test-passwords.ts
   ```
   It draws the random passwords, writes `~/Code/.shiori-e2e.env` (600) and adds one
   to B (and to the iOS reader if it exists tonight). `--rotate` draws new ones.
3. **Let pi6 in over SSH.** Done on 2026-12-02 except the first item, which needs the admin
   password:
   - System Settings > General > Sharing > **Remote Login** on, for this user only (or
     `sudo systemsetup -setremotelogin on`).
   - pi6's key is its own, made for this alone: `~/.claude/taches-donnees/shiori-e2e-ios/ssh/`
     in the holyclaude container (user `claude`). The Mac's `~/.ssh/authorized_keys` lets it in
     from pi6's address only, with no shell, no forwarding and one forced command:
     `restrict,from="192.168.1.33",command="/Users/thibaut/Code/shiori/ios/e2e/ssh-entry.sh" ssh-ed25519 … shiori-e2e-ios@pi6`
   - `ssh-entry.sh` takes the action as the SSH command: `run` (clone or update the night
     checkout `~/Code/shiori-e2e` to origin/main, copy the gitignored files from the working
     checkout, then that night checkout's own `run.sh`), `results` (the last run and the
     screens as a tar on stdout), `status` (GUI session, locks, passwords, sleep settings).
     From pi6:
     `ssh -i ~/.claude/taches-donnees/shiori-e2e-ios/ssh/id_ed25519 -o StrictHostKeyChecking=accept-new thibaut@192.168.1.225 run`
   - The Mac is reached by its address (the container has no mDNS): 192.168.1.225, reserved on
     the UniFi gateway on 2026-12-17 (client "MacBookPro Tibo (E2E iOS)"). The reservation follows
     the Wi-Fi MAC the Mac shows this network: its hardware address `bc:d0:74:1a:2a:cf`, the
     network's "Private Wi-Fi address" being off ("Non"). Leave it off: "Fixed" or "Rotating"
     shows another MAC and the reservation is lost (a rotating one lost it on 2026-12-13). Should it move anyway,
     the container's `~/.ssh/config` sends it through `find-mac.sh` (in the same data
     directory), which finds the Mac on 192.168.1.0/24 by its host key (alias `shiori-e2e-mac`).
4. **Keep the Mac reachable at night** (Terminal, the user's own password):
   - `sudo pmset -c sleep 0 disksleep 0 womp 1`: on power, the system never sleeps (the display
     may) and wakes for network access.
   - Or, to keep sleep: `sudo pmset repeat wakeorpoweron MTWRFSU 03:55:00` and the run at 4:00.
   - FileVault: after a reboot nobody is logged in and the simulator cannot start; `run.sh`
     stops with "no graphical session" (exit 2). Log in once after any reboot.

**The build** goes through `scripts/ios-lib.sh`, as every iOS build on the Mac: the build slot,
the compilation cache, one architecture (the simulator's id; `generic/platform=iOS Simulator`
compiled every file twice, x86_64 too) and the Apollo code regenerated only when the schema or an
operation changed (`ssh-entry.sh` regenerated it every night, which recompiled 450 files). The
e2e build keeps its own `build/dd` (`IOS_DERIVED_DATA_OVERRIDE`) and the working checkout's
packages. A night with no iOS change builds in seconds.

**The reset plays only after a failed night.** Before the flows, `run.sh` asks Firebase Auth
whether the iOS reader still exists (a password sign-in with the app's API key, the password sent
on stdin, never on a command line) and passes `RESET=0` to `00-reset` when it does not, the usual
case: the reset then does nothing rather than sign a reader up only to delete it (90 s). No answer
either way plays it.

**One part never inherits the other's session.** Both parts sign in the same email, and the simulator's
keychain keeps a session whatever server opened it. The e2e build notes the backend its session belongs
to and signs out when it starts on another one, so a local deletion that failed cannot redden production's
part with a token its server refuses. Between two Maestro sessions, `run.sh` ends the app itself.

`run.sh` keeps the Mac awake while it runs (`caffeinate -w`), stops with a clear message when
there is no GUI session, takes the build slot for the build alone
(`~/.cache/build-slot-1.lock`, shared by every project on the Mac) and the simulator for the whole run
(`build/ios-simulator.lock`: `local-app.sh` refuses to start and `ios-test.sh` waits, for either
would install its own app over the one being driven), and never creates a simulator: it uses the booted one, else the
existing `iPhone 17`, booted with DeviceHub open (`open -g`). pi6 reads exit 2 as "not run" and
an SSH failure as "Mac unreachable (asleep, off, or off the network)".

## What is tested

| Flow | Journey | Runs today |
|---|---|---|
| `showcase/60-tour` | the tour, on the Debug showcase library | yes |
| `showcase/20-book-page` | a book rated, reviewed, made a favourite, its menu | yes |
| `00-reset` | the iOS reader signed in (or up) and deleted | yes |
| `10-sign-up-and-friends` | B copies an invitation, the iOS reader signs up and pastes it | yes |
| `20-book-journey` | the Bel-Ami cover scanned to the pile, started, rated, reviewed, edited, deleted | yes |
| `30-scan` | the Bel-Ami cover picked from the photo library and read, shelved as read | yes |
| `40-goodreads` | a made-up Goodreads export of ten books previewed and imported from the settings | yes |
| `50-friend-library` | the iOS reader opens B's shelves: Amis, B's books, B's series | yes |
| `51-series-volumes` | a series walked volume by volume, rated, made a favourite, no longer followed, followed again | yes |
| `53-wishlist` | a volume wished for from its page, found on the wish list, taken off it | yes |
| `58-recommend-to-friend` | a book recommended to B | yes |
| `74-received-recommendation` | a book B recommends, found on the home and wished for | yes |
| `65-pile-from-library` | the pile, its books and its series | yes |
| `22-reading-lifecycle` | a page recorded, the book finished; another given up | yes |
| `62-library-filters` | the books by status, then by format | yes |
| `60-tour` | every main screen, on the iOS reader's data | yes |
| `67-offline` | the app opened with its server out of reach, then back | yes |
| `end/90-delete-account` | the iOS reader deleted, after every night | yes |
| `tablet/10-ipad` | on the iPad: rotation, sidebar, a list, the plus and its sheet | yes |
| `smoke-prod/01-prod-smoke` | against production: the iOS reader signed up, its home, its deletion | yes |

The flows run in the order of `flows/config.yaml`, and from `40-goodreads` on they walk what its import
brought: replay it first when one of them is replayed on a fresh reader.

The simulator build must be signed to reach the keychain, and an invitation copied as a URL must be
offered for pasting.

## Divergences from the Android flows

- **Sign-in**: `launchApp` with `-e2eAccount` instead of `clearState` + Google's account
  picker. An account already signed in is kept, another signed out first.
- **Back**: Maestro's `back` is Android's alone; `common/back.yaml` taps the navigation bar's
  back button, or swipes from the left edge.
- **Rating**: the stars read "Favori" (their SF Symbol) and take half stars: the right half of
  the fourth is tapped by position (`64%,89%`), its centre gives 3.5.
- **Remark**: a composer under the page (`composer-text`, sent by tapping its arrow by its label, "Enregistrer": by id the tap was missed), not a
  form with "Enregistrer".
- **Book journey**: iOS has no manual form since 2026-12-09 (a book is always added through
  the AI), so `20` starts from the same free Bel-Ami scan as `30` (the newest photo, answered
  by the local server's simulated models), shelved with the review's "Ajouter" > "À lire", renamed
  "Bel-Ami E2E" and deleted at the end, so `30` finds it absent again. It needs a reader who
  does not hold Bel-Ami: a fresh one, as at night. A typed title is not used: the
  production journey could not.
- **Invitation**: iOS's share sheet copies with "Copier"; the pasted invitation is read by the
  system Paste button ("Coller"), which asks no permission.
- **Profile guard**: the iOS reader has no Google name; the profile shows its onboarding first
  name `E2E-iOS`.
- **Share sheet**: it is a remote view whose elements Maestro places relative to the sheet, so
  "Copier" is tapped where it sits (`17%,89%`), not by its text.
- **Goodreads**: the export is ten made-up books, versioned (`assets/goodreads.csv`), its titles and
  shelves checked against the flows by `scripts/e2e-seed.unit.test.ts`. The system's file picker is
  another process: `run.sh` leaves the file in the app's documents and the e2e build reads it from there
  (`UITestEnvironment.goodreadsExport`).
- **Offline**: the simulator has no airplane mode and shares the Mac's network. `67-offline` launches the
  app with `-serverURL` on an address nobody listens to: the server is out of reach, the network is not.
- **Scan**: the add sheet's recent photos (`add-book-recent-photo-0`) instead of Android's gallery
  picker. The e2e build lists the test cover alone, found by its size (445 × 720,
  `RecentPhotos.swift`): the simulator is shared with other apps' suites, whose photos may be
  dated later. Replacing `cover.jpg` changes that size too; full photo access is granted by `run.sh`.
- Typing goes through the simulator's keyboard (no Gboard corrections seen so far).

## Cost

€0. The local server's models are simulated (`scripts/local/ai.ts`) and answer every scan with Bel-Ami. `20-book-journey` and `30-scan` pick Android's cover
(`android/e2e/assets/cover.jpg`), which `run.sh` adds to the simulator's photo library before every run.
The production journey opens the home of an empty library and scans nothing; the server refuses the test
accounts every paid call besides (`server/system/subscriber-gate.ts`). The showcase flows call no server.
