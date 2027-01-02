#!/bin/bash
# The nightly end-to-end run of Boukin on the test Pixel:
# - All 33 journeys, and the 3,000-event monkey when E2E_MONKEY=1, run locally against Firebase Auth + Firestore
#   emulators and the Nitro dev server (scripts/e2e.sh), reached over USB (`adb reverse`). Zero
#   production reads, zero AI calls.
# - One short production smoke flow (< 3 min, no friend request) runs against production Cloud
#   Run + Firebase Auth + Firestore, from throwaway account A's creation to its deletion.
#
# Usage: android/e2e/run.sh [--no-install] [--maestro] [--local-only] [--prod-smoke] [flow.yaml ...]
# Exit: 0 all green, 1 a flow failed, 2 the run could not start (phone, APK, tools).
# Output: $E2E_DATA/runs/<stamp>/ with report.md, junit.xml, maestro.log and the screenshots of
# every failed step; $E2E_DATA/runs/latest points at it.
set -uo pipefail
# A caller run by `bash -s` holds the rest of its own text on this standard input: `adb shell` would
# swallow it, the exit code printed after a red suite included.
exec </dev/null

REPO=$(cd "$(dirname "$0")/../.." && pwd)
APP_ID=com.polyforms.shiori.app.e2e
OWNER_APP=com.polyforms.shiori.app
E2E_DATA=${E2E_DATA:-$HOME/.claude/taches-donnees/shiori-e2e-android}
CATCH_UP_DONE=${CATCH_UP_DONE:-$HOME/.claude/taches-donnees/shiori-android-catch-up/done}
SERIAL=${ANDROID_SERIAL:-48191FDJH0013W}
GH_REPO=moifort/boukin
TOOLS=/opt/outils

export JAVA_HOME=${JAVA_HOME:-$TOOLS/jre25}
export PATH=$TOOLS/bun/bin:$TOOLS/android/bin:$TOOLS/maestro/bin:$JAVA_HOME/bin:$PATH
# Maestro compares screenshots through Java AWT (waitForAnimationToEnd). Inherited from the
# container, DISPLAY=:99 points AWT at an Xvfb that may not be running, and the first comparison
# then fails the flow ("Can't connect to X11 window server"). No window is ever drawn: headless.
# Each Maestro session also writes its driver APK (60 to 120 MB) to Java's temp directory and
# does not always delete it; /tmp is a small tmpfs, so the temp directory is on disk, and what a
# run left there is deleted (never what a run still going, which holds the phone, is writing).
unset DISPLAY
JAVA_TMP=$E2E_DATA/java-tmp
mkdir -p "$JAVA_TMP" && find "$JAVA_TMP" -mindepth 1 -mmin +180 -delete
export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:+$JAVA_TOOL_OPTIONS }-Djava.awt.headless=true -Djava.io.tmpdir=$JAVA_TMP"
export ANDROID_SERIAL=$SERIAL
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true

install=1
use_maestro=0
run_local=1
run_prod_smoke=1
while [ $# -gt 0 ]; do
  case "${1:-}" in
    --no-install) install=0; shift ;;
    --maestro) use_maestro=1; shift ;;
    --local-only) run_prod_smoke=0; shift ;;
    --prod-smoke) run_local=0; shift ;;
    *) break ;;
  esac
done
flows=("$@")
full_run=$([ $# -eq 0 ] && [ "$run_local" = 1 ] && echo 1 || echo 0)
[ ${#flows[@]} -eq 0 ] && [ "$run_local" = 1 ] && flows=("$REPO/android/e2e/flows")
[ $# -gt 0 ] && run_prod_smoke=0
fast_runner="$REPO/android/e2e/fast-runner.ts"
if [ "$use_maestro" -eq 0 ] && { ! command -v bun >/dev/null 2>&1 || [ ! -f "$fast_runner" ]; }; then
  use_maestro=1
fi

stamp=$(date '+%Y-%m-%d_%H%M')
# A whole night goes to runs/ and is what runs/latest points at; a run of chosen flows (a retry,
# a flow being written) goes to runs/partial/, so it never pushes a night out of the fourteen kept
# nor moves runs/latest.
if [ "$full_run" = 1 ]; then
  RUN=$E2E_DATA/runs/$stamp
  mkdir -p "$RUN"
  ln -sfn "$RUN" "$E2E_DATA/runs/latest"
else
  RUN=$E2E_DATA/runs/partial/$stamp
  mkdir -p "$RUN"
fi
log() { printf '%s %s\n' "$(date '+%H:%M:%S')" "$*" | tee -a "$RUN/run.log"; }
# Where the night's time goes: each phase's length, for the report.
run_start=$(date +%s)
phase_start=$run_start
phases=()
phase_done() { # <label>: the time since the previous phase ended, kept for the report
  local now; now=$(date +%s)
  phases+=("$1|$((now - phase_start))")
  phase_start=$now
}
duration() { printf '%dmin %02ds' $(($1 / 60)) $(($1 % 60)); }
abort() {
  log "ABORT: $*"
  printf '# E2E Android — %s\n\n**Not run**: %s\n' "$stamp" "$*" >"$RUN/report.md"
  exit 2
}

# 0. The phone to this run alone. A Mac session may hold it through remote-adb.sh (its relay takes
# the same lock); wait for it a quarter of an hour, then take the phone back from a session left
# open for two hours or more, else skip the night. The lock is fd 9: every adb and Maestro call
# closes it, so an adb server this run starts never inherits it and holds the phone forever.
LOCK=$E2E_DATA/phone.lock
HOLDER=$E2E_DATA/phone.holder
adb() { command adb "$@" 9>&-; }
exec 9>>"$LOCK"
if ! flock -n 9; then
  held=$(cat "$HOLDER" 2>/dev/null)
  log "phone held by a Mac session ($held): waiting 15 min at most"
  if ! flock -w 900 9; then
    held=$(cat "$HOLDER" 2>/dev/null)
    since=$(sed -n 's/.*since=\([0-9]*\).*/\1/p' <<<"$held")
    pid=$(sed -n 's/.*pid=\([0-9]*\).*/\1/p' <<<"$held")
    if [ -n "$since" ] && [ $(($(date +%s) - since)) -ge 7200 ] && [ -n "$pid" ] && kill "$pid" 2>/dev/null && flock -w 30 9; then
      log "phone taken back from a Mac session left open ($held)"
    else
      abort "the phone is in use by a Mac session ($held): run again once it is given back (remote-adb.sh down)"
    fi
  fi
fi
printf 'who=night-run since=%s pid=%s\n' "$(date +%s)" $$ >"$HOLDER"

# adb's key lives in the persistent volume: the phone trusts it once, across container rebuilds.
if [ ! -L "$HOME/.android" ]; then
  mkdir -p "$E2E_DATA/android-home"
  rm -rf "$HOME/.android"
  ln -s "$E2E_DATA/android-home" "$HOME/.android"
fi

# 1. The phone
adb start-server >/dev/null 2>&1
state=$(timeout 60 sh -c 'until s=$(adb get-state 2>/dev/null) && [ "$s" = device ]; do sleep 2; done; echo device' 9>&- || adb get-state 2>&1)
[ "$state" = device ] || abort "Pixel $SERIAL not reachable ($state): check the USB cable and the debugging authorisation"
battery=$(adb shell dumpsys battery | awk -F': ' '/  level/{print $2}' | tr -d '\r')
log "Pixel ready, battery ${battery}%"
[ "${battery:-0}" -ge 15 ] || abort "battery at ${battery}%: below 15 %, the run would not finish"

# 2. The build of main to test: the newest green Build Android run on main keeps it.
catch_up="not finished"
[ -f "$CATCH_UP_DONE" ] && [ "$(head -1 "$CATCH_UP_DONE")" = "$(date '+%Y-%m-%d')" ] && catch_up="finished: $(sed -n 2p "$CATCH_UP_DONE")"
if [ $install -eq 1 ]; then
  run_json=$(gh run list -R $GH_REPO --workflow build-android.yml --branch main --status success \
    --limit 10 --json databaseId,headSha,createdAt) || abort "gh cannot list the Build Android runs"
  apk_run='' apk_sha='' apk_at=''
  for id in $(jq -r '.[].databaseId' <<<"$run_json"); do
    if gh api "repos/$GH_REPO/actions/runs/$id/artifacts" --jq '.artifacts[] | select(.name=="boukin-e2e-apk" and (.expired|not)) | .id' | grep -q .; then
      apk_run=$id
      apk_sha=$(jq -r ".[] | select(.databaseId==$id) | .headSha" <<<"$run_json")
      apk_at=$(jq -r ".[] | select(.databaseId==$id) | .createdAt" <<<"$run_json")
      break
    fi
  done
  [ -n "$apk_run" ] || abort "no boukin-e2e-apk artifact on the last green Build Android runs of main"
  log "APK of main ${apk_sha:0:8} (run $apk_run, $apk_at)"
  if [ "$(cat "$E2E_DATA/installed-sha" 2>/dev/null)" != "$apk_sha" ] || ! adb shell pm path $APP_ID >/dev/null 2>&1; then
    rm -rf "$E2E_DATA/apk" && mkdir -p "$E2E_DATA/apk"
    gh run download "$apk_run" -R $GH_REPO -n boukin-e2e-apk -D "$E2E_DATA/apk" >/dev/null || abort "APK download failed"
    # -r keeps the test account's session; a signature change needs an uninstall, then a new sign-in.
    if ! out=$(adb install -r -d "$E2E_DATA/apk/app-e2e.apk" 2>&1); then
      grep -q INSTALL_FAILED_UPDATE_INCOMPATIBLE <<<"$out" || abort "install failed: $out"
      adb uninstall $APP_ID >/dev/null
      adb install "$E2E_DATA/apk/app-e2e.apk" >/dev/null || abort "install failed after uninstall"
    fi
    echo "$apk_sha" >"$E2E_DATA/installed-sha"
    log "installed"
  fi
else
  apk_sha=$(cat "$E2E_DATA/installed-sha" 2>/dev/null || echo unknown)
fi
adb shell pm path $APP_ID >/dev/null 2>&1 || abort "$APP_ID is not installed"
phase_done "Phone and install"
# The release-alert permission dialog would cover the first screen.
adb shell pm grant $APP_ID android.permission.POST_NOTIFICATIONS 2>/dev/null

# The video: one recording of a whole night, from A's sign-up to its deletion, so a session can
# watch the journey as a reader lives it and look for what the assertions do not see (layout,
# wording, a spinner that lingers). The phone records itself (screenrecord, no limit since
# Android 14), at half its resolution and 1 Mbit/s: an hour weighs 450 MB at most, far less
# when the screen rests. Stopped by SIGINT, which writes the file's index; a killed recorder
# leaves a file no player opens. Kept as journey.mp4 beside the report, for the last
# $VIDEO_NIGHTS nights only: pi6's card has little room.
VIDEO_ON_PHONE=/sdcard/e2e-journey.mp4
VIDEO_NIGHTS=3
video_start=''
raw_video=''
#
# Only the e2e app may show in it: the owner's notifications never. For the run, Do Not Disturb
# silences everything (no heads-up over the app), the status bar shows no notification icon and
# its shade cannot be pulled down (a Maestro swipe or a monkey gesture from the top edge would
# otherwise open it on whatever the phone received); all three are put back on exit, whatever
# happened. When the phone refuses any of them, nothing is filmed.
source "$REPO/android/e2e/guard-client.sh"
record_start() {
  if [ "$guard_mode" != private ]; then
    log "warning: notification privacy unavailable, no video tonight"
    return 0
  fi
  # A film shows the phone's pickers until ffmpeg blacks them out: without it nothing is filmed.
  # Do Not Disturb stays on all the same, a heads-up would cover what a step taps.
  if ! command -v ffmpeg >/dev/null; then
    log "no ffmpeg here: the journey is not filmed"
    return 0
  fi
  # The launcher, not whatever app was left in front: clearing the e2e app (an account switch)
  # would otherwise uncover that app in the film.
  adb shell input keyevent KEYCODE_HOME
  adb shell rm -f "$VIDEO_ON_PHONE"
  adb shell "nohup screenrecord --time-limit 0 --size 540x1200 --bit-rate 1M $VIDEO_ON_PHONE </dev/null >/dev/null 2>&1 & echo \$! >$guard_dir/recorder"
  # The host's clock, which Maestro's command timestamps use too: chapters are placed with it.
  video_start=$(date +%s.%N)
  sleep 1
  if recorder_active; then
    log "recording the journey"
    # Which window has the focus, about every half second, for as long as it films: whatever is
    # not the e2e app (the launcher, a system picker, the shade, the share sheet) is blacked out
    # before the film is kept (video-masks.py). One persistent adb shell avoids thousands of forks.
    touch "$RUN/.filming"
    ( adb shell 'while true; do dumpsys window 2>/dev/null | grep -m1 mCurrentFocus; sleep 0.5; done' </dev/null 2>/dev/null |
      while IFS= read -r focus; do
        [ -e "$RUN/.filming" ] || break
        focus=${focus%$'\r'}
        printf '%s %s\n' "$(date +%s.%N)" "${focus##* }"
      done >"$RUN/focus.log" ) 9>&- &
    focus_pid=$!
  else
    log "warning: screenrecord did not start, no video tonight"
    video_start=''
  fi
}
recorder_active() {
  adb shell "tr '\000' '\n' </proc/\$(cat $guard_dir/recorder)/cmdline | grep -Fxq '$VIDEO_ON_PHONE'" 2>/dev/null
}
record_stop() {
  [ -n "$video_start" ] || return 0
  recorder_active && adb shell "kill -INT \$(cat $guard_dir/recorder)"
  rm -f "$RUN/.filming"
  if [ -n "${focus_pid:-}" ]; then
    pkill -P "$focus_pid" 2>/dev/null || true
    kill "$focus_pid" 2>/dev/null || true
    wait "$focus_pid" 2>/dev/null || true
  fi
  local waited=0
  while recorder_active && [ $waited -lt 30 ]; do sleep 1; waited=$((waited + 1)); done
  if [ "${1:-}" != discard ]; then
    # Unlink before writing a single frame. Even SIGKILL during masking leaves no raw file.
    local temp
    if temp=$(mktemp "$RUN/.journey.XXXXXX") && exec 7<>"$temp" && rm "$temp" &&
      adb exec-out cat "$VIDEO_ON_PHONE" >&7; then
      raw_video=/proc/self/fd/7
    else
      log "warning: the video could not be pulled"
    fi
  fi
  adb shell rm -f "$VIDEO_ON_PHONE" "$guard_dir/recorder"
  recorded_from=$video_start
  video_start=''
}

# 3. The phone owns the settings snapshot and expires it even if the host is killed.
driver_pid=''
stop_driver() {
  if [ -n "$driver_pid" ]; then
    kill "$driver_pid" 2>/dev/null || true
    wait "$driver_pid" 2>/dev/null || true
    driver_pid=''
  fi
  adb forward --remove tcp:7001 >/dev/null 2>&1 || true
  adb shell am force-stop dev.mobile.maestro.test >/dev/null 2>&1 || true
}
start_driver() {
  [ "$use_maestro" -eq 0 ] || return 0
  # The Maestro CLI uninstalls its driver when it ends, so any --maestro run takes it away: it is
  # put back from the CLI's own jar, or this run would fall back to the CLI and its 80 minutes.
  if [ -z "$(adb shell pm path dev.mobile.maestro.test 2>/dev/null)" ] || [ -z "$(adb shell pm path dev.mobile.maestro 2>/dev/null)" ]; then
    local apks; apks=$(mktemp -d "$JAVA_TMP/driver.XXXXXX")
    if python3 -I -m zipfile -e "$TOOLS/maestro/lib/maestro-client.jar" "$apks" 2>/dev/null &&
      adb install -r -t -g "$apks/maestro-app.apk" >/dev/null 2>&1 &&
      adb install -r -t -g "$apks/maestro-server.apk" >/dev/null 2>&1; then
      log "Maestro's driver installed again"
    else
      log "warning: Maestro's driver could not be installed, falling back to the slow maestro CLI"
      use_maestro=1
    fi
    rm -rf "$apks"
    [ "$use_maestro" -eq 0 ] || return 0
  fi
  adb shell "am force-stop dev.mobile.maestro; am force-stop dev.mobile.maestro.test" >/dev/null 2>&1 || true
  adb forward tcp:7001 tcp:7001 >/dev/null 2>&1 || true
  adb shell "am instrument -w -e port 7001 -e class 'dev.mobile.maestro.MaestroDriverService#grpcServer' dev.mobile.maestro.test/androidx.test.runner.AndroidJUnitRunner" </dev/null >/dev/null 2>&1 &
  driver_pid=$!
}

release_phone() {
  stop_driver
  record_stop discard
  adb reverse --remove tcp:3000 >/dev/null 2>&1 || true
  adb reverse --remove tcp:9099 >/dev/null 2>&1 || true
  adb shell 'rm -f /data/local/tmp/e2e-shot-*.raw'
  adb shell am force-stop $APP_ID
  adb shell input keyevent KEYCODE_SLEEP
  guard_stop || { log "ERROR: could not confirm phone settings restoration"; return 1; }
  log "phone settings restored"
}
restore() {
  if [ -n "$guard_pid" ]; then release_phone || exit 1; fi
}
trap restore EXIT
# The local stack, in a process group of its own: the guard's signal (the cable pulled, the phone taken
# back) must end the journeys and the monkey at once, where bash would wait for a foreground child.
local_pid=''
stop_local() {
  [ -n "$local_pid" ] || return 0
  kill -TERM -- "-$local_pid" 2>/dev/null || true
  wait "$local_pid" 2>/dev/null || true
  local_pid=''
}
trap 'log "stopped: the phone no longer answers, or the run was interrupted"; stop_local; exit 1' HUP INT TERM
guard_start || abort "could not arm the phone settings guard"
log "phone settings guarded, animations disabled"
# A night that died in the offline flow may have left airplane mode on.
adb shell cmd connectivity airplane-mode disable
adb shell svc wifi enable
adb shell input keyevent KEYCODE_WAKEUP
# The processor dozes between two taps: held at a steady speed, the screen is read twice as fast.
# The app, a debug build interpreted at first, is compiled ahead: it starts a third faster (~4 s once).
adb shell cmd package compile -m speed -f $APP_ID >/dev/null 2>&1
adb shell wm dismiss-keyguard

# The cover the scan flow picks from the gallery: always the same bytes, so after the first
# night the server answers from its scan cache (no Gemini call, see android/e2e/README.md).
# The picker shows the newest photo first, by date taken or else by date modified; the cover
# has no date taken and `adb push` keeps the file's own date, so it is touched to now. A
# checkout older than any picture on the phone (a monkey screenshot of 2026-12-01) made the
# picker hand that screenshot to the scan, a paid call, on 2026-12-02.
adb shell mkdir -p /sdcard/Pictures/BoukinE2E
adb push "$REPO/android/e2e/assets/cover.jpg" /sdcard/Pictures/BoukinE2E/cover.jpg >/dev/null
adb shell touch /sdcard/Pictures/BoukinE2E/cover.jpg
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE \
  -d file:///sdcard/Pictures/BoukinE2E/cover.jpg >/dev/null
# The Goodreads export the import flow picks (150 lines, reviews and notes emptied), kept on
# pi6 only: the repository is public.
[ -f "$E2E_DATA/goodreads-e2e.csv" ] || abort "missing $E2E_DATA/goodreads-e2e.csv"
adb push "$E2E_DATA/goodreads-e2e.csv" /sdcard/Download/goodreads-e2e.csv >/dev/null
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE \
  -d file:///sdcard/Download/goodreads-e2e.csv >/dev/null

# Maestro starts on the e2e app, never on the launcher or the lock screen: a chapter's
# common/home.yaml swipes down to unfold a folded tab bar, and over the launcher that swipe opens
# the system shade, which then covers the relaunched app (the deletion of A failed three times
# that way on 2026-12-15, in partial runs started from the launcher). The shade is closed, the
# keyguard dismissed, and the app brought forward when another window has the focus.
app_forward() {
  adb shell input keyevent KEYCODE_WAKEUP
  adb shell cmd statusbar collapse >/dev/null 2>&1
  adb shell wm dismiss-keyguard
  if ! adb shell dumpsys window | grep -q "mCurrentFocus=.*$APP_ID"; then
    adb shell monkey -p $APP_ID -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 1
  fi
}

# Skip 00-reset on full runs when the previous run already confirmed A's deletion (as on iOS).
# Partial runs always pass RESET=1 unless the caller overrides RESET.
A_DELETED=$E2E_DATA/a-deleted
if [ -z "${RESET:-}" ]; then
  if [ "$full_run" = 1 ] && [ -f "$A_DELETED" ]; then
    RESET=0
  else
    RESET=1
  fi
fi
rm -f "$A_DELETED"

run_maestro() { # <junit> <local:0|1> <flows...>
  local junit=$1 local_mode=$2; shift 2
  app_forward
  if [ "$use_maestro" -eq 0 ]; then
    bun "$fast_runner" --device "$SERIAL" --reuse-server "$@" -e APP_ID=$APP_ID -e RESET=$RESET -e LOCAL="$local_mode" \
      --format junit --output "$RUN/$junit" --test-output-dir "$RUN/artifacts" \
      >>"$RUN/maestro.log" 2>&1 9>&-
  else
    maestro --device "$SERIAL" test "$@" -e APP_ID=$APP_ID -e RESET=$RESET -e LOCAL="$local_mode" \
      --format junit --output "$RUN/$junit" --test-output-dir "$RUN/artifacts" \
      >>"$RUN/maestro.log" 2>&1 9>&-
  fi
}

# 4. Phase A: all journeys + 3,000-event monkey against the local Nitro + Firebase emulators stack.
# Phase B: one short production smoke test (< 3 min, no friend request, creation -> deletion of A).
status=0
monkey_status=0
monkey_from=''
seed=$(date +%Y%m%d)
prod_smoke_status=0
prod_smoke_seconds=0
start_driver
[ "$full_run" = 1 ] && record_start

if [ "$run_local" = 1 ]; then
  (cd "$REPO" && bun install --frozen-lockfile) >"$RUN/setup.log" 2>&1 || abort "bun install failed (setup.log)"
  # Point E2eApplication at http://127.0.0.1:3000 + Auth emulator :9099 via files/e2e-target.
  adb shell pm clear "$APP_ID" >/dev/null
  adb shell pm grant "$APP_ID" android.permission.POST_NOTIFICATIONS 2>/dev/null
  adb shell "run-as $APP_ID sh -c 'mkdir -p files && printf local > files/e2e-target'" \
    || abort "could not write local e2e-target marker"
  adb reverse tcp:3000 tcp:3000 >/dev/null && adb reverse tcp:9099 tcp:9099 >/dev/null \
    || abort "adb reverse refused"

  # Fresh emulators hold no leftover account A, so 00-reset is skipped in local mode.
  export REPO APP_ID RUN E2E_DATA use_maestro fast_runner full_run
  local_cmd=$(printf '%q' "$REPO/android/e2e/play-local.sh")
  for flow in "${flows[@]}"; do local_cmd+=" $(printf '%q' "$flow")"; done
  # The emulators' tools unpack in the temp directory: on disk, /tmp being a memory disk on pi6.
  mkdir -p "$E2E_DATA/tmp"
  set -m
  TMPDIR=$E2E_DATA/tmp RESET=0 E2E_PROJECT_ID=demo-boukin E2E_SERVER_LOG="$RUN/server.log" E2E_COMMAND="$local_cmd" \
    "$REPO/scripts/e2e.sh" </dev/null >"$RUN/stack.log" 2>&1 9>&- &
  local_pid=$!
  set +m
  wait "$local_pid"
  local_rc=$?
  local_pid=''
  local_from=$phase_start
  if [ -f "$RUN/.local-result" ]; then
    . "$RUN/.local-result"
  else
    log "the local stack never played the journeys: see stack.log and server.log"
  fi
  [ "$local_rc" -ne 0 ] && status=1
  [ "$monkey_status" -ne 0 ] && status=1

  adb shell am force-stop "$APP_ID"
  adb reverse --remove tcp:3000 >/dev/null 2>&1 || true
  adb reverse --remove tcp:9099 >/dev/null 2>&1 || true
  # The comparator of the routine reads « Deletion of A » as the mark of a whole night.
  if [ "$full_run" = 1 ] && [ -f "$RUN/.local-result" ]; then
    phases+=("Local stack|$(($(date +%s) - local_from - journeys_seconds - monkey_seconds - deletion_seconds - owner_seconds))" \
      "Journeys|$journeys_seconds" "Monkey|$monkey_seconds" "Deletion of A|$deletion_seconds" \
      "A real library|$owner_seconds")
    phase_start=$(date +%s)
  else
    phase_done "Local journeys"
  fi
fi

if [ "$run_prod_smoke" = 1 ]; then
  # Clear files/e2e-target so E2eApplication boots against real production Cloud Run + Firebase.
  adb shell cmd connectivity airplane-mode disable
  adb shell svc wifi enable
  adb shell pm clear "$APP_ID" >/dev/null
  adb shell pm grant "$APP_ID" android.permission.POST_NOTIFICATIONS 2>/dev/null
  log "prod smoke: creation -> deletion of A against production (budget < 180 s)"
  smoke_started=$(date +%s)
  RESET=1 timeout 180 bash -c '
    APP_ID="$1" SERIAL="$2" use_maestro="$3" fast_runner="$4" RUN="$5" FLOW="$6"
    if [ "$use_maestro" -eq 0 ]; then
      bun "$fast_runner" --device "$SERIAL" --reuse-server "$FLOW" -e APP_ID="$APP_ID" -e RESET=1 -e LOCAL=0 \
        --format junit --output "$RUN/junit-smoke-prod.xml" --test-output-dir "$RUN/artifacts" \
        >>"$RUN/maestro.log" 2>&1
    else
      maestro --device "$SERIAL" test "$FLOW" -e APP_ID="$APP_ID" -e RESET=1 -e LOCAL=0 \
        --format junit --output "$RUN/junit-smoke-prod.xml" --test-output-dir "$RUN/artifacts" \
        >>"$RUN/maestro.log" 2>&1
    fi
  ' _ "$APP_ID" "$SERIAL" "$use_maestro" "$fast_runner" "$RUN" "$REPO/android/e2e/flows/smoke-prod/01-prod-smoke.yaml" 9>&-
  prod_smoke_status=$?
  prod_smoke_seconds=$(($(date +%s) - smoke_started))
  [ "$prod_smoke_status" -eq 0 ] && date '+%Y-%m-%d_%H%M' >"$A_DELETED"
  [ "$prod_smoke_status" -ne 0 ] && status=1
  log "prod smoke exit $prod_smoke_status (${prod_smoke_seconds}s)"
  phase_done "Prod smoke"
fi

[ "$full_run" = 1 ] && record_stop

release_phone || status=1

# The video's chapters: where each flow starts in it (Maestro's own timestamp of the flow's first
# command, on this host's clock), written into the file for a player's chapter menu and into the
# report for a session that jumps to a flow.
video_report=''
if [ -s "$raw_video" ]; then
  length=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$raw_video" 2>/dev/null)
  video_report=$(python3 - "$RUN" "$recorded_from" "${monkey_from:-}" "${length:-0}" <<'PY'
import glob, json, os, sys
run, start, monkey, length = sys.argv[1], float(sys.argv[2]), sys.argv[3], float(sys.argv[4] or 0)
chapters = []
for path in glob.glob(os.path.join(run, 'artifacts', '*', '*', 'commands.json')):
    stamps = [c['metadata']['timestamp'] for c in json.load(open(path)) if c.get('metadata', {}).get('timestamp')]
    if stamps:
        chapters.append((min(stamps) / 1000 - start, os.path.basename(os.path.dirname(path))))
if monkey:
    chapters.append((float(monkey) - start, 'Monkey'))
chapters = sorted((max(0, t), name) for t, name in chapters)
with open(os.path.join(run, 'chapters.txt'), 'w') as meta:
    meta.write(';FFMETADATA1\n')
    for i, (t, name) in enumerate(chapters):
        # The last chapter ends with the video: a later end would lengthen the file.
        end = chapters[i + 1][0] if i + 1 < len(chapters) else max(length, t + 1)
        meta.write(f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={int(t * 1000)}\nEND={int(end * 1000)}\ntitle={name}\n')
for t, name in chapters:
    print(f'| {int(t // 3600)}:{int(t % 3600 // 60):02d}:{int(t % 60):02d} | {name} |')
PY
)
  # The system pickers, the launcher and the monkey are blacked out (video-masks.py): they show
  # the phone's own photos, files and accounts. That re-encodes the film, about half an hour on
  # the Pi, after the phone is released. A film that cannot be masked is not kept: only the
  # masked copy ever has a path.
  masks=$(python3 "$REPO/android/e2e/video-masks.py" "$RUN" "$recorded_from" "${monkey_from:-}" "$APP_ID")
  log "video: masking $(wc -l <"$RUN/masks.txt" 2>/dev/null || echo 0) stretches"
  if [ -n "$masks" ] && command -v ffmpeg >/dev/null && nice ffmpeg -v error -y \
      -i "$raw_video" -i "$RUN/chapters.txt" -map 0:v -map_chapters 1 \
      -vf "drawbox=enable='$masks':x=0:y=0:w=iw:h=ih:color=black:t=fill" -fps_mode passthrough \
      -c:v libx264 -preset ultrafast -crf 32 -movflags +faststart "$RUN/journey.mp4" 2>>"$RUN/run.log"; then
    log "video: masked"
  else
    log "warning: the video could not be masked, so it is not kept"
    rm -f "$RUN/journey.mp4"
  fi
  exec 7>&-
fi

# The screenshot library: every screen the journeys captured, one file per screen, replaced
# each night (never piled up night after night). A partial run only refreshes the screens it took.
[ "$full_run" = 1 ] && rm -rf "$E2E_DATA/screens"
mkdir -p "$E2E_DATA/screens"
find "$RUN/artifacts" -path '*/takeScreenshot/screens/*.png' -exec cp {} "$E2E_DATA/screens/" \;

# 5. The report
{
  printf '# E2E Android — %s\n\n' "$stamp"
  printf -- '- APK: main `%s`\n- Android catch-up tonight: %s\n- Battery at start: %s%%\n- Verdict: **%s**\n\n' \
    "${apk_sha:0:8}" "$catch_up" "$battery" "$([ $status -eq 0 ] && echo 'all green' || echo 'FAILED')"
  printf '| Flow | Result | Time |\n|---|---|---|\n'
  junits=$(ls "$RUN"/junit.xml "$RUN"/junit-link-*.xml "$RUN"/junit-end.xml "$RUN"/junit-owner.xml "$RUN"/junit-smoke-prod.xml 2>/dev/null)
  if [ -n "$junits" ]; then
    # shellcheck disable=SC2086 # one path per line, none with a space
    python3 - $junits <<'PY'
import sys, xml.etree.ElementTree as ET
for case in (c for path in sys.argv[1:] for c in ET.parse(path).iter('testcase')):
    failure = case.find('failure') if case.find('failure') is not None else case.find('error')
    result = 'pass' if failure is None else 'FAIL: ' + (failure.get('message') or failure.text or '').strip().splitlines()[0][:160].replace('|', '/')
    print(f"| {case.get('name')} | {result} | {float(case.get('time') or 0):.0f} s |")
PY
  fi
  if [ "$full_run" = 1 ]; then
    monkey_verdict=pass
    [ "$monkey_status" -eq 0 ] || monkey_verdict='FAIL: crash or ANR, see monkey-crash.log'
    [ -n "$monkey_from" ] || monkey_verdict='not played (E2E_MONKEY=1 plays it)'
    printf '| Monkey (3000 events, seed %s) | %s | |\n' "$seed" "$monkey_verdict"
  fi
  if [ -f "$RUN/.owner-result" ]; then
    printf '| A real library, every page asked of the server | %s | |\n' "$(cat "$RUN/.owner-result")"
  fi
  total=$(( $(date +%s) - run_start ))
  printf '\n## Time\n\n- Started %s, ended %s: **%s** in all\n' \
    "$(date -d "@$run_start" '+%H:%M' 2>/dev/null || date -r "$run_start" '+%H:%M')" "$(date '+%H:%M')" "$(duration $total)"
  for p in "${phases[@]}"; do printf -- '- %s: %s\n' "${p%%|*}" "$(duration "${p##*|}")"; done
  if [ -f "$RUN/journey.mp4" ]; then
    printf '\n## Video\n\n`%s` (%s MB, %s), from the first flow to A'"'"'s deletion. Each flow starts at:\n\n| At | Flow |\n|---|---|\n%s\n' \
      "$RUN/journey.mp4" "$(( $(wc -c <"$RUN/journey.mp4") / 1000000 ))" \
      "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$RUN/journey.mp4" 2>/dev/null | awk '{printf "%dmin %02ds", $1/60, $1%60}')" \
      "$video_report"
    printf '\nBlacked out (seconds of the video: the phone'"'"'s own pickers, launcher and monkey):\n\n```\n%s\n```\n' \
      "$(cat "$RUN/masks.txt")"
  fi
  printf '\nScreens captured: %s (in %s)\n' "$(ls "$E2E_DATA/screens" | wc -l)" "$E2E_DATA/screens"
  # The failures' own screenshots, taken by Maestro where a step failed.
  shots=$(find "$RUN/artifacts" -name '*.png' -not -path '*/takeScreenshot/*' 2>/dev/null | sort)
  if [ -n "$shots" ]; then
    printf '\nFailure screenshots:\n'
    sed 's/^/- /' <<<"$shots"
  fi
} >"$RUN/report.md"
cat "$RUN/report.md"

# Fourteen nights kept, and the partial runs of the last three days; the videos of the last
# $VIDEO_NIGHTS nights only.
ls -1d "$E2E_DATA"/runs/20* 2>/dev/null | head -n -$VIDEO_NIGHTS | while read -r night; do rm -f "$night/journey.mp4"; done
ls -1d "$E2E_DATA"/runs/20* 2>/dev/null | head -n -14 | xargs -r rm -rf
find "$E2E_DATA/runs/partial" -mindepth 1 -maxdepth 1 -type d -mtime +3 -exec rm -rf {} + 2>/dev/null
[ $status -eq 0 ] && exit 0 || exit 1
