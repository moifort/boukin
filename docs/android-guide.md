# Android Guide

The Android app is a mirror of the iOS app. iOS is where features are designed, built and
validated; `android/` is never edited during feature or fix work (CLAUDE.md, Workflow rule
10). Android catches up through the nightly catch-up on pi6, and once more at each release.

## Stack

- **Kotlin, Jetpack Compose**, minSdk 29, target and compile SDK 37, AGP 9, JDK 25
- **Apollo Kotlin**, reading the iOS app's own operation documents
  (`ios/Boukin/Features/*/GraphQL/*.graphql`) and `shared/schema.graphql`. The only
  Android-only operations live in `android/app/src/main/graphql/` (the Play purchase sync).
- **Firebase Auth** with Google sign-in, **Play Billing** for Premium, **FCM** for alerts,
  **Sentry**, **Coil** for covers.
- **Sentry reports production only**, as on iOS: a release build, given its DSN at build time,
  installed by Google Play (`DistributionChannel.reportsToSentry`). Debug, e2e and benchmark
  builds and a release APK pushed by adb never report. Android cannot tell a Play testing track
  from production at runtime (the same bundle is promoted), so a Play tester's copy still
  reports. The release workflow sends the R8 mapping to Sentry (`boukin-android`) under an id the
  bundle carries in its manifest, so a crash reads with the source's names. Firebase Analytics is
  off in debug builds, e2e included (`Analytics.start`).
- One emulator, `Pixel_9_Pro` (Android 37, Play Store image), created once and reused.

## The mirror

Every Swift file has a Kotlin file of the same name in the same place:

| iOS | Android |
|---|---|
| `ios/Boukin/Shared/…` | `android/app/src/main/java/com/polyforms/boukin/shared/…` |
| `ios/Boukin/Features/Book/BookScreen.swift` | `…/features/book/BookScreen.kt` |
| `components/{organisms,pages}/X.swift` | `components/{organisms,pages}/X.kt` |
| `{Domain}Client` struct of closures, `.live` | `{Domain}Client` interface, `live` |
| `@Observable` view model | a class of `mutableStateOf` fields, suspend actions |
| `NotificationCenter` `.boukinDataDidChange` | `DataChanges.notices` (a `SharedFlow`) |
| `navigationDestination(item:)` | `currentNavigator.push { Screen(…) }` |
| `.sheet` | `BoukinSheet`, `.fullScreenCover` → `FullScreenCover` |
| SF Symbol names | the same names, through `Symbol("…")` (`styles/Symbols.kt`) |
| `String(localized: "À lire")` | `L("À lire")` — same French key, same catalogue |

The one rule of the iOS guide holds: a composable is pure (renders from values) or connected
(the `…Screen` that owns its view model). Porting a diff is reading the Swift file and editing
the Kotlin file of the same name.

## Components

Atomic design, as on iOS: `shared/components/{atoms,molecules,organisms,styles}` and, in each
feature, `components/{molecules,organisms,pages}`. Everything under a `components/` folder is
pure: it never calls `GraphQLClient` or a client's `live`, holds no view model, never touches
`DataChanges`, `AppContext` or `PushRegistrar`; the `…Screen` beside the folder does.

Every file declaring a composable ends with a `@Preview` drawn inside `PreviewSurface` (the
theme, a navigator, the grouped background) from `DebugFixtures`, never from the server.
`bun scripts/check-android-components.ts` enforces both rules, and that every window (the activity,
a sheet, a full-screen cover) hands its test tags to the end-to-end flows with
`Modifier.tagsAreIdentifiers()`. The Build Android workflow runs it.

## The catch-up

**Every night.** `shiori-android-catch-up` (pi6, 4:00) ports the iOS commits of `main` to the
Kotlin file of the same name in one `claude/android-<date>` pull request, merged once CI is
green.

**At each release.** Before the tag, Android must hold every iOS commit: list the iOS commits
since the previous release (`git log <previous tag>..HEAD -- ios shared`) and port each one the
nightly catch-up has not, regenerate the strings (`bun scripts/android-strings.ts`), then run
the checks of [Lint](#lint).

### What the nightly catch-up may touch

The nightly catch-up (`shiori-android-catch-up`) changes `android/` and nothing else: never
`ios/`, `server/`, `shared/` (schema included), `scripts/` or the docs. Its pull request must
not start the iOS check, which takes about an hour. When an iOS commit asks for something
outside `android/` once Android is ported (an operation field to drop, a field to deprecate,
a fixture to remove), Android only stops reading it in Kotlin; the cleanup itself is listed
in the night's report and left to an iOS or server session. A field Android no longer reads
but the shared operation still selects is harmless: the server keeps answering it.

## Lint

Android Lint runs before every commit that touches `android/` (the catch-up's; a ticket never
does), with the unit tests and the debug
build, and in the Build Android and Release Android workflows; an error fails them.

```bash
cd android && ./gradlew :app:lintDebug :app:testDebugUnitTest :app:assembleDebug
```

The report is `android/app/build/reports/lint-results-debug.txt`. An error is fixed at its
cause: no baseline file. A check wrong for this app is disabled alone in the `lint { }` block of
`app/build.gradle.kts`, with a comment saying why; today only `NonObservableLocale`, since a
language change recreates the activity. Media3's unstable APIs are opted into in
`AudiblePlayer.kt` alone (`@file:OptIn(UnstableApi::class)`).

## Copy

Strings come from the iOS catalogue: `bun scripts/android-strings.ts` writes
`assets/strings.json`, looked up by the French key. Swift interpolations keep their catalogue
key (`L("%lld pages", n)`, `L("Sort le %@", day)`). The few sentences only Android says
(Google where iOS says Apple, Play where it says the App Store) live in
`assets/strings.android.json`, French key and English translation, kept by hand.

## Look

The iOS system palette (`styles/Theme.kt`), Apple's text sizes, glass approximated by
translucent fills (`styles/Glass.kt`), the floating tab bar and the floating bar of a pushed
screen. Android conventions win only where the platform imposes them: the back gesture,
system bars, the share sheet, permissions, date pickers.

The app is portrait only, as on the iPhone (`screenOrientation` of `MainActivity`). Android
ignores that lock on a screen at least 600 dp wide (a tablet, an open foldable), with no opt-out
since target SDK 37: there the app still turns.

A fade that changes — disabled, in progress, set aside — is `graphicsLayer { alpha = … }`, never
`Modifier.alpha(…)`: the latter drops its layer at 1, and in a sheet the reshaped node stopped
drawing. `scripts/check-android-components.ts` refuses it in components.

The design conventions of [ios-guide.md](ios-guide.md#design-conventions) hold on Android
word for word — large cards at one fixed height, a card never growing past its frame, the date
box on every Actualité card, a series' countdown over its name, and the rest: a port follows them, and
a rule added there is a rule here.

## The first package

`com/polyforms/shiori/widgets/PlacedWidgets.kt` keeps the app's first package for the widget
receivers and the nightly worker alone: Android and WorkManager know them by their full class name,
and under another one an update removes the widgets a reader placed. Never move them.
The manifest's alias `com.polyforms.shiori.MainActivity` is the launcher's entry for the same reason.

## Checking a screen

A debug build opens a page from its fixtures:

```bash
adb shell am start -n com.polyforms.shiori.app/com.polyforms.boukin.MainActivity --es preview book
```

and the App Store fixtures with `--ez showcase true`. The app's language is set per app:
`adb shell cmd locale set-app-locales com.polyforms.shiori.app --locales fr-FR`.

## Releasing on Google Play

**The account is an organisation**, owned by `thibaut@polyforms.co`, for
the user's sole proprietorship (entreprise individuelle, SIREN registered since 2017) through its
free D-U-N-S number. An organisation account has no closed-test requirement: production opens
once the listing and declarations are complete. A personal account would have needed 12 testers
opted in to a closed test for 14 days in a row first.

**One tag releases both stores, through CI alone.** `v<version>` starts `release-ios.yml` and
`release-android.yml` with the same version and the same notes; each sends its app to its
store's review, and each store publishes by itself once it accepts. Before the tag: the release
catch-up above, the changed screens captured on the emulator, the build installed on the user's
Pixel 8 and their validation. Google Play cannot go back to an earlier version: a bad release is
answered by a newer one. `android-v<version>` reruns Android alone; a manual run of Release
Android sends a build to a testing track, never to production. While Google has not accepted the
app's first release, a release is iOS alone, tagged `ios-v<version>`. The Android workflow:

- refuses a tag whose version is not the first heading of both changelogs, and sends their first
  section as Play's "What's new" (`scripts/play-notes.ts`: plain text, 500 characters each, only
  whole sentences);
- builds a signed App Bundle with R8 (`bundleRelease`), `versionCode` = 1000 + the run number
  (Play refuses a code it has seen), `versionName` = the tag's version;
- releases with `scripts/play-release.ts`, to **production** on a tag: the bundle, its R8 mapping,
  its notes and the store listing of `infra/play/` in one Play edit, so all of it reaches the store
  or none does. The texts, the icon, the feature graphic and the phone screenshots of the listed
  languages replace what Play Console shows, a change made there by hand included. The video, the
  contact details, the declarations (data safety, content rating) and the prices stay in the
  Console. A run to a testing track only has Play check the listing;
- refuses to send anything while Google reviews another change of the app, which would cancel that
  review. A `v*` tag sends nothing when Google already has the version, so it can be posted again for
  the other store; `android-v*` sends it again, since a version Google refused stays listed there.

The API only knows an app that already has a bundle: the very first one is uploaded by hand in
the Console, built locally as the workflow does with `-Pboukin.versionCode=1000`, below every code
the workflow gives.

Play accepts only drafts until the app's first release, sent by hand in the Console, is on sale.
The repository variable `PLAY_RELEASE_STATUS` is then set to `completed`, and a tag goes to
review by itself; without it, the workflow refuses the tag before building anything.

**Signing.** Play App Signing holds the app signing key. The upload key lives outside git, in `~/Code/.shiori-android/` (`upload.jks`, `upload.env`,
mode 600, alias `upload`). CI reads it from the secrets `ANDROID_UPLOAD_KEYSTORE` (base64),
`ANDROID_UPLOAD_KEYSTORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS`, `ANDROID_UPLOAD_KEY_PASSWORD`.
A lost upload key is reset through Play Console support, never by changing the app signing key.

**Fingerprints.** Google sign-in (Firebase) and the invitation App Links
(`/.well-known/assetlinks.json`) trust the certificates listed in the repository variables
`ANDROID_CERT_SHA1` / `ANDROID_CERT_SHA256` (bare hex JSON lists), applied by the Deploy
workflow: the debug key, the upload key, and the Play app signing keys (Play Console > Protected
with Play > App signing). Play holds three: the classic key, its post-quantum twin and the first
key it issued; all of them are listed, since a phone can get a build signed with any.

**Access.** The upload signs in as `shiori-play-publisher` (`infra/android.tf`) through Workload
Identity Federation: no key to store or rotate. Only a job of the GitHub environment
`google-play` can, and that environment is open to `main` and the tags `v*` and `android-v*`
alone. Play Console lists it as a user of this app allowed to release to production and to the
testing tracks, and to manage the store presence: whoever can push a `v*` tag can release.
The server verifies purchases with its own runtime service
account, which Play Console lists with "View financial data" and "Manage orders and
subscriptions".
