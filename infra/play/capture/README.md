# Taking the Google Play screens again

`PlayPanels.kt` draws the eight screens of the store page on the App Store showcase's texts and
covers, in French or English. It is never part of the app: it is copied in for a capture, then
removed.

1. In a build slot, copy `PlayPanels.kt` into `android/app/src/main/java/com/polyforms/boukin/`, and
   add this line at the top of `DebugPreviews(name)`:
   `if (name.startsWith("play-")) return NavigationStack { PlayPanel(name.removePrefix("play-")) }`
2. `cd android && ./gradlew :app:assembleDebug`, install the APK on the emulator (`Pixel_9_Pro`).
3. Unpack `docs/screenshots/covers` (its `en/` folder included) into the app's `files/covers`, with
   `adb push` then `run-as com.polyforms.shiori.app tar xf`.
4. Hide the status bar's icons, which the panel draws itself:
   `adb shell cmd statusbar send-disable-flag clock system-icons notification-icons` (`none` puts
   them back), and set the language:
   `adb shell cmd locale set-app-locales com.polyforms.shiori.app --locales fr-FR` (or `en-US`).
5. Open each screen with the extras `--es preview play-<screen> --es appearance dark`, wait five
   seconds, and save it as `docs/screenshots/captures/{fr,en}/play/<screen>.png`. The screens:
   `series`, `import`, `scan`, `news`, `statistics`, `suggestion`, `friends`, `player`.
6. `bun scripts/play-panels.ts` writes `infra/play/graphics/{fr-FR,en-US}/phone/`.

No screen credits a real book with a prize it did not win.
