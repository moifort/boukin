#!/bin/bash
# The iOS end-to-end run of Shiori on the Mac's simulator:
# - All Maestro journeys run locally against Firebase Auth + Firestore emulators and the Nitro
#   dev server (scripts/e2e.sh). Zero production reads, zero AI calls.
# - One short production smoke flow (< 3 min, no friend request) runs against production Cloud
#   Run + Firebase Auth + Firestore, from throwaway reader creation to deletion.
#
# - The iPad's own journey, on the Mac's iPad simulator once the iPhone's is off: what differs there
#   (rotation, sidebar, the plus in the corner), on the showcase library. No account, no server.
#
# Usage: ios/e2e/run.sh [--no-build] [--showcase] [--local-only] [--prod-smoke] [--tablet] [flow.yaml ...]
#   --no-build   reuse the last e2e build of this checkout
#   --showcase   the flows that run on the Debug showcase library (no account, no server)
#   --tablet     the iPad's journey alone
# Exit: 0 all green, 1 a flow failed, 2 the run could not start (session, lock, build, tools).
# Output: $E2E_DATA/runs/<stamp>/ (report.md, junit.xml, maestro.log, build.log, the failures'
# screenshots) and $E2E_DATA/screens/, every screen the flows captured.
set -uo pipefail

REPO=${SHIORI_NIGHT_CHECKOUT:-$(cd "$(dirname "$0")/../.." && pwd)}
# Locks live in the main checkout, shared by every worktree; the night clone (ssh-entry.sh) names
# the working checkout, so a run and the development sessions see the same locks. The absolute
# path: git answers a bare ".git" in a plain clone, which a cd from elsewhere cannot follow.
WORKING=${SHIORI_WORKING_CHECKOUT:-$(cd "$(git -C "$REPO" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)}
APP_ID=com.polyforms.shiori.app
E2E_DATA=${E2E_DATA:-$HOME/.claude/taches-donnees/shiori-e2e-ios}
SECRETS_ENV=${SHIORI_E2E_ENV:-$HOME/Code/.shiori-e2e.env}
DD=$REPO/build/dd
DEVICE_HUB=/Applications/Xcode.app/Contents/Applications/DeviceHub.app
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
export JAVA_HOME=${JAVA_HOME:-$(/opt/homebrew/bin/brew --prefix openjdk@25 2>/dev/null)/libexec/openjdk.jdk/Contents/Home}
export PATH=/opt/homebrew/bin:$JAVA_HOME/bin:$HOME/.maestro/bin:$PATH
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true

build=1 showcase=0 run_local=1 run_prod_smoke=1 run_tablet=1
while [ $# -gt 0 ]; do
  case $1 in
    --no-build) build=0 ;;
    --showcase) showcase=1; run_prod_smoke=0; run_tablet=0 ;;
    --local-only) run_prod_smoke=0; run_tablet=0 ;;
    --prod-smoke) run_local=0; run_tablet=0 ;;
    --tablet) run_local=0; run_prod_smoke=0 ;;
    *) break ;;
  esac
  shift
done
flows=("$@")
explicit_flows=$([ ${#flows[@]} -gt 0 ] && echo 1 || echo 0)
[ "$explicit_flows" = 1 ] && run_prod_smoke=0 && run_tablet=0
if [ ${#flows[@]} -eq 0 ] && [ "$run_local" = 1 ]; then
  [ $showcase = 1 ] && flows=("$REPO/ios/e2e/flows/showcase") || flows=("$REPO/ios/e2e/flows")
fi

stamp=$(date '+%Y-%m-%d_%H%M%S')
RUN=$E2E_DATA/runs/$stamp
mkdir -p "$RUN"
ln -sfn "$RUN" "$E2E_DATA/runs/latest"
log() { printf '%s %s\n' "$(date '+%H:%M:%S')" "$*" | tee -a "$RUN/run.log"; }
abort() {
  log "ABORT: $*"
  printf '# E2E iOS — %s\n\n**Not run**: %s\n' "$stamp" "$*" >"$RUN/report.md"
  exit 2
}
run_start=$(date +%s)

# 0. A graphical session. The simulator needs the user's GUI session: after a reboot with
# FileVault, or at the login window, nobody is logged in and nothing can boot.
console_user=$(stat -f %Su /dev/console 2>/dev/null)
if [ "$console_user" != "$(id -un)" ]; then
  abort "no graphical session for $(id -un) (console: ${console_user:-none}): after a reboot, log in on the Mac once (FileVault), then run again"
fi
launchctl print "gui/$(id -u)" >/dev/null 2>&1 || abort "no GUI launchd domain for $(id -un): log in on the Mac once, then run again"
# Awake for the run, whatever the energy settings say; the assertion dies with this script.
caffeinate -dimsu -w $$ &
for tool in maestro xcodebuild java; do
  command -v $tool >/dev/null || abort "$tool not found (brew install mobile-dev-inc/tap/maestro openjdk@25)"
done

# The iOS run has its own throwaway reader and never touches Android's A: on 2026-12-02 the two
# suites shared it, and the iOS reset deleted A under the running Android suite. Refused before
# anything starts when a flow names Android's A.
if grep -rlF 'shiori.e2e.a@gmail.com' "$REPO/ios/e2e/flows" >/dev/null; then
  abort "a flow names Android's reader shiori.e2e.a@gmail.com: iOS uses shiori.e2e.a+ios@gmail.com only ($(grep -rlF 'shiori.e2e.a@gmail.com' "$REPO/ios/e2e/flows" | tr '\n' ' '))"
fi

# 1. Reserve the hub's iPhone 17. A physical phone cannot run this simulator build.
LOCK=$WORKING/build/ios-simulator.lock
[ -n "$WORKING" ] && mkdir -p "$WORKING/build" || abort "cannot create the lock folder $WORKING/build"
mkdir "$LOCK" 2>/dev/null || abort "hub iPhone 17 busy or lock unavailable"
trap 'rm -rf "$LOCK"' EXIT
printf 'ios/e2e/run.sh pid=%s checkout=%s started=%s\n' $$ "$REPO" "$(date '+%Y-%m-%d %H:%M:%S')" >"$LOCK/owner"

# Match the hardware type too. Reject ambiguous runtimes and keep the same UDID throughout.
hub_iphone_17() {
  xcrun simctl list devices available -j | python3 -c '
import json, sys
matches = [d for devices in json.load(sys.stdin)["devices"].values() for d in devices
           if d.get("isAvailable") and d.get("name") == "iPhone 17"
           and d.get("deviceTypeIdentifier") == "com.apple.CoreSimulator.SimDeviceType.iPhone-17"]
if len(matches) != 1 or not matches[0].get("udid"):
    sys.exit(1)
print(matches[0]["udid"], matches[0]["state"])'
}
target=$(hub_iphone_17) || abort "hub iPhone 17 missing or ambiguous"
read -r udid state <<<"$target"
case $state in Booted|Shutdown) ;; *) abort "hub iPhone 17 busy ($state)" ;; esac

# The iPad of the tablet's journey: the smallest one, where the layout has the least room.
hub_ipad() {
  xcrun simctl list devices available -j | python3 -c '
import json, sys
matches = [d for devices in json.load(sys.stdin)["devices"].values() for d in devices
           if d.get("isAvailable") and "SimDeviceType.iPad-mini" in d.get("deviceTypeIdentifier", "")]
if len(matches) != 1:
    sys.exit(1)
print(matches[0]["udid"])'
}

# 2. The e2e build: Debug plus the E2E condition, which compiles the email sign-in in. The
# passwords are written into the gitignored E2ESecrets.swift from ~/Code/.shiori-e2e.env, so
# they never travel as a launch argument Maestro would log.
#
# Built through scripts/ios-lib.sh, like every iOS build on this Mac: the build slot, one
# architecture (the simulator's own id: "generic/platform=iOS Simulator" compiled x86_64 too,
# 993 files twice), the compilation cache, and the Apollo code regenerated only when the schema
# or an operation changed (regenerated every night by ssh-entry.sh, it recompiled 450 files that
# had not changed). A night with no iOS change builds in seconds instead of three minutes.
E2E_PASSWORD_IOS='' E2E_PASSWORD_B=''
# shellcheck disable=SC1090
[ -f "$SECRETS_ENV" ] && . "$SECRETS_ENV"
cd "$REPO" || abort "cannot enter $REPO"
# The packages of the working checkout's own DerivedData, never a stale one of another path.
packages=''
for dd in "$HOME"/Library/Developer/Xcode/DerivedData/Shiori-*; do
  [ "$(plutil -extract WorkspacePath raw "$dd/info.plist" 2>/dev/null)" = "$WORKING/ios/Shiori.xcodeproj" ] \
    && [ -d "$dd/SourcePackages" ] && packages=$dd/SourcePackages
done
# shellcheck source=../../scripts/ios-lib.sh
. "$REPO/scripts/ios-lib.sh"
IOS_DERIVED_DATA_OVERRIDE=$DD IOS_SOURCE_PACKAGES_OVERRIDE=$packages ios_lib_init
if [ $build = 1 ]; then
  # A worktree takes the gitignored files from the main checkout first (the night clone has
  # them from ssh-entry.sh); the secrets are written after, so this run's passwords win.
  ios_copy_untracked
  secrets=$REPO/ios/Shiori/Shared/E2ESecrets.swift
  [ -n "$E2E_PASSWORD_B" ] || log "warning: no E2E_PASSWORD_B in $SECRETS_ENV: the account flows will fail at sign-in"
  esc() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
  contents="#if E2E
// Written by ios/e2e/run.sh from $SECRETS_ENV. Gitignored: never commit it.
enum E2ESecrets {
    static let passwords: [String: String] = [
        \"shiori.e2e.a+ios@gmail.com\": \"$(esc "$E2E_PASSWORD_IOS")\",
        \"shiori.e2e.b@gmail.com\": \"$(esc "$E2E_PASSWORD_B")\",
    ]
    static let createdOnDemand: Set<String> = [\"shiori.e2e.a+ios@gmail.com\"]
}
#endif"
  # Rewritten only when it changed: a new time would recompile it and what depends on it.
  if [ "$(cat "$secrets" 2>/dev/null)" != "$contents" ]; then
    (umask 077 && printf '%s\n' "$contents" >"$secrets")
  fi
  [ -f "$REPO/ios/Shiori/GoogleService-Info.plist" ] || abort "ios/Shiori/GoogleService-Info.plist missing (copy it from the main checkout)"
  [ -f "$REPO/ios/Shiori/Shared/Secrets.swift" ] || abort "ios/Shiori/Shared/Secrets.swift missing (copy it from the main checkout)"
  ios_generate_graphql >>"$RUN/build.log" 2>&1 || abort "Apollo code generation failed (see build.log)"
  log "building the e2e app (Debug + E2E)"
  build_start=$(date +%s)
  ios_xcodebuild "$RUN/build.log" build -configuration Debug -destination "id=$udid" \
    'SWIFT_ACTIVE_COMPILATION_CONDITIONS=$(inherited) E2E' CODE_SIGN_IDENTITY=-
  build_status=$?
  # ios_xcodebuild clears the EXIT trap it set for the slot: the simulator lock's comes back.
  trap 'rm -rf "$LOCK"' EXIT
  [ $build_status -eq 0 ] || abort "build failed: $(grep -m3 'error:' "$RUN/build.log" | tr '\n' ' ')"
  log "built in $(($(date +%s) - build_start)) s (${IOS_SLOT_WAITED:-0} s of it waiting for the build slot)"
fi
APP=$DD/Build/Products/Debug-iphonesimulator/Shiori.app
[ -d "$APP" ] || abort "no e2e build at $APP (run without --no-build)"

# Whether the iPhone is needed at all: not for the tablet's journey alone.
phone=1
[ $showcase = 0 ] && [ $run_local = 0 ] && [ $run_prod_smoke = 0 ] && phone=0

# 3. Recheck after the build. Never adopt a simulator another session started meanwhile.
if [ $phone = 1 ]; then
  [ "$(hub_iphone_17)" = "$target" ] || abort "hub iPhone 17 changed during build"
  if [ "$state" = Shutdown ]; then
    open -g -a "$DEVICE_HUB" || abort "DeviceHub does not open: no GUI session?"
    sleep 3
    xcrun simctl boot "$udid" 2>>"$RUN/run.log" || abort "simulator $udid does not boot"
  fi
  xcrun simctl bootstatus "$udid" -b >/dev/null 2>&1 || abort "simulator $udid never finished booting"
  log "simulator $udid ready"
  xcrun simctl install "$udid" "$APP" || abort "install failed"
  "$REPO/ios/e2e/own-app.sh" "$udid" "$APP_ID" "$APP" "$RUN" --note
  # The release-alert permission dialog would cover the first screen.
  xcrun simctl privacy "$udid" grant notifications "$APP_ID" 2>/dev/null || true
  # The scan flow picks the newest photo: the same Bel-Ami cover as Android's, added again every
  # run so it is always the newest (a screenshot or another photo first would be read, and paid).
  # The app re-encodes it (1000 px, JPEG 0.7) the same way every night, so the server answers from
  # its scan cache after the first iOS night: one Gemini scan, once.
  xcrun simctl privacy "$udid" grant photos "$APP_ID" 2>/dev/null || true
  xcrun simctl addmedia "$udid" "$REPO/android/e2e/assets/cover.jpg" 2>>"$RUN/run.log" \
    || log "the cover could not be added to the photo library: the scan flow will fail"
  # The export 40-goodreads imports: the e2e build reads it from there, the system's file picker
  # being another process (UITestEnvironment.goodreadsExport).
  documents=$(xcrun simctl get_app_container "$udid" "$APP_ID" data 2>>"$RUN/run.log")/Documents
  { mkdir -p "$documents" && cp "$REPO/ios/e2e/assets/goodreads.csv" "$documents/goodreads-e2e.csv"; } 2>>"$RUN/run.log" \
    || log "the Goodreads export could not be copied into the app: the import flow will fail"
  # Light, French, as Android's run.
  xcrun simctl ui "$udid" appearance light 2>/dev/null || true
fi
crashes_before=$(ls ~/Library/Logs/DiagnosticReports/SpringBoard-*.ips 2>/dev/null | wc -l)

# 4. The journeys
clear_local_defaults() {
  xcrun simctl spawn "$udid" defaults delete "$APP_ID" serverURL >/dev/null 2>&1 || true
  xcrun simctl spawn "$udid" defaults delete "$APP_ID" uiTestAuthEmulator >/dev/null 2>&1 || true
}
# The iPad this run started goes off whatever ends it: a failure, a time limit, an interruption.
ipad_to_shut=''
shut_ipad() {
  [ -z "$ipad_to_shut" ] || xcrun simctl shutdown "$ipad_to_shut" >/dev/null 2>&1 || true
  ipad_to_shut=''
}
cleanup_ios() {
  shut_ipad
  clear_local_defaults
  rm -rf "$LOCK"
}
trap cleanup_ios EXIT

status=0
if [ $showcase = 1 ]; then
  clear_local_defaults
  log "Maestro (showcase): ${flows[*]}"
  maestro --device "$udid" test "${flows[@]}" -e APP_ID=$APP_ID -e RESET=0 \
    --format junit --output "$RUN/junit.xml" --test-output-dir "$RUN/artifacts" \
    >>"$RUN/maestro.log" 2>&1
  status=$?
  log "Maestro (showcase) exit $status"
else
  # Phase A: all journeys against the local Nitro + Firebase emulators stack (0 EUR prod).
  if [ "$run_local" = 1 ]; then
    (cd "$REPO" && bun install --frozen-lockfile) >"$RUN/setup.log" 2>&1 || abort "bun install failed (setup.log)"
    xcrun simctl spawn "$udid" defaults write "$APP_ID" serverURL "http://127.0.0.1:3000"
    xcrun simctl spawn "$udid" defaults write "$APP_ID" uiTestAuthEmulator "127.0.0.1:9099"
    log "Maestro (local): ${flows[*]}"
    local_flows_args=''
    for f in "${flows[@]}"; do local_flows_args+=" $(printf '%q' "$f")"; done
    local_cmd="maestro --device $(printf '%q' "$udid") test$local_flows_args -e APP_ID=$APP_ID -e RESET=0 --format junit --output $(printf '%q' "$RUN/junit.xml") --test-output-dir $(printf '%q' "$RUN/artifacts") >>$(printf '%q' "$RUN/maestro.log") 2>&1"
    if [ "$explicit_flows" = 0 ]; then
      # The deletion is a second Maestro session. The app the first one left running is ended here:
      # XCTest can miss the exit of an app it did not launch, wait 60 s and stop its own driver.
      local_cmd+="; rc=\$?; xcrun simctl terminate $(printf '%q' "$udid") $APP_ID >/dev/null 2>&1 || true; $(printf '%q' "$REPO/ios/e2e/own-app.sh") $(printf '%q' "$udid") $APP_ID $(printf '%q' "$APP") $(printf '%q' "$RUN") >/dev/null; maestro --device $(printf '%q' "$udid") test $(printf '%q' "$REPO/ios/e2e/flows/end") -e APP_ID=$APP_ID -e RESET=0 --format junit --output $(printf '%q' "$RUN/junit-end.xml") --test-output-dir $(printf '%q' "$RUN/artifacts") >>$(printf '%q' "$RUN/maestro.log") 2>&1; end=\$?; echo \"A deleted: exit \$end\" >>$(printf '%q' "$RUN/run.log"); [ \$end -eq 0 ] || rc=1; exit \$rc"
    fi
    E2E_SERVER_LOG="$RUN/server.log" E2E_COMMAND="$local_cmd" \
      "$REPO/scripts/e2e.sh" >"$RUN/stack.log" 2>&1
    local_status=$?
    log "Maestro (local) exit $local_status"
    [ "$local_status" -ne 0 ] && status=1
    xcrun simctl terminate "$udid" "$APP_ID" 2>/dev/null || true
    clear_local_defaults
  fi

  # Phase B: short production smoke test (< 3 min, no friend request, creation -> deletion).
  if [ "$run_prod_smoke" = 1 ]; then
    clear_local_defaults
    "$REPO/ios/e2e/own-app.sh" "$udid" "$APP_ID" "$APP" "$RUN" >/dev/null
    log "prod smoke (iOS): creation -> deletion of E2E-iOS against production (budget < 180 s)"
    smoke_started=$(date +%s)
    maestro --device "$udid" test "$REPO/ios/e2e/flows/smoke-prod/01-prod-smoke.yaml" \
      -e APP_ID=$APP_ID -e RESET=1 \
      --format junit --output "$RUN/junit-smoke-prod.xml" --test-output-dir "$RUN/artifacts" \
      >>"$RUN/maestro.log" 2>&1
    prod_smoke_status=$?
    prod_smoke_seconds=$(($(date +%s) - smoke_started))
    log "prod smoke (iOS) exit $prod_smoke_status (${prod_smoke_seconds}s)"
    [ "$prod_smoke_status" -ne 0 ] && status=1
  fi
fi

# Phase C: the iPad. One simulator at a time on this Mac: the iPhone goes off first, and the iPad
# goes off after. The showcase library: what differs on an iPad is the layout, the journeys above
# already prove the account, the server and the data.
tablet_journey() {
  local ipad others appearance up=0
  ipad=$(hub_ipad) || { log "iPad: no iPad mini simulator, or several"; return 1; }
  [ $phone = 1 ] && { xcrun simctl shutdown "$udid" >/dev/null 2>&1 || true; }
  others=$(xcrun simctl list devices booted | grep '(Booted)' | grep -vc "$ipad")
  [ "$others" -eq 0 ] || { log "iPad: another simulator is up, one at a time is the rule"; return 1; }
  # Already up, it is someone's: used, and left as it was found.
  xcrun simctl list devices booted | grep -q "$ipad" && up=1
  open -g -a "$DEVICE_HUB" || { log "iPad: DeviceHub does not open"; return 1; }
  if [ $up = 0 ]; then
    sleep 3
    xcrun simctl boot "$ipad" 2>>"$RUN/run.log" || { log "iPad: $ipad does not boot"; return 1; }
  fi
  [ $up = 1 ] || ipad_to_shut=$ipad
  xcrun simctl bootstatus "$ipad" -b >/dev/null 2>&1 || { log "iPad: $ipad never finished booting"; return 1; }
  xcrun simctl install "$ipad" "$APP" || { log "iPad: install failed"; return 1; }
  xcrun simctl privacy "$ipad" grant notifications "$APP_ID" 2>/dev/null || true
  xcrun simctl privacy "$ipad" grant photos "$APP_ID" 2>/dev/null || true
  appearance=$(xcrun simctl ui "$ipad" appearance 2>/dev/null)
  xcrun simctl ui "$ipad" appearance light 2>/dev/null || true
  log "Maestro (iPad)"
  maestro --device "$ipad" test "$REPO/ios/e2e/flows/tablet" -e APP_ID=$APP_ID \
    --format junit --output "$RUN/junit-tablet.xml" --test-output-dir "$RUN/artifacts" \
    >>"$RUN/maestro.log" 2>&1
  local tablet=$?
  xcrun simctl ui "$ipad" appearance "${appearance:-light}" 2>/dev/null || true
  shut_ipad
  log "Maestro (iPad) exit $tablet"
  return $tablet
}
tablet_verdict='not asked'
if [ "$run_tablet" = 1 ]; then
  if tablet_journey; then tablet_verdict=green; else tablet_verdict='FAILED (see run.log)'; status=1; fi
fi
crashes_after=$(ls ~/Library/Logs/DiagnosticReports/SpringBoard-*.ips 2>/dev/null | wc -l)
[ "$crashes_after" -gt "$crashes_before" ] && log "warning: SpringBoard crashed during the run"
xcrun simctl terminate "$udid" "$APP_ID" 2>/dev/null

mkdir -p "$E2E_DATA/screens"
find "$RUN/artifacts" -path '*screens/*.png' -exec cp {} "$E2E_DATA/screens/" \; 2>/dev/null

# 5. The report
{
  printf '# E2E iOS — %s\n\n' "$stamp"
  printf -- '- Build: `%s`%s\n- Simulator: %s\n- iPad: %s\n- Verdict: **%s**\n\n' \
    "$(git -C "$REPO" rev-parse --short HEAD)" "$([ -n "$(git -C "$REPO" status --porcelain -- ios server)" ] && echo ' (uncommitted changes)')" \
    "$udid" "$tablet_verdict" "$([ $status -eq 0 ] && echo 'all green' || echo 'FAILED')"
  printf '| Flow | Result | Time |\n|---|---|---|\n'
  junits=$(ls "$RUN"/junit*.xml 2>/dev/null)
  [ -n "$junits" ] && python3 - $junits <<'PY'
import sys, xml.etree.ElementTree as ET
for case in (c for path in sys.argv[1:] for c in ET.parse(path).iter('testcase')):
    failure = case.find('failure') if case.find('failure') is not None else case.find('error')
    result = 'pass' if failure is None else 'FAIL: ' + (failure.get('message') or failure.text or '').strip().splitlines()[0][:160].replace('|', '/')
    print(f"| {case.get('name')} | {result} | {float(case.get('time') or 0):.0f} s |")
PY
  total=$(($(date +%s) - run_start))
  printf '\nTime: %dmin %02ds. Screens: %s\n' $((total / 60)) $((total % 60)) "$E2E_DATA/screens"
  shots=$(find "$RUN/artifacts" -name '*.png' -not -path '*/takeScreenshot/*' 2>/dev/null | sort)
  [ -n "$shots" ] && { printf '\nFailure screenshots:\n'; sed 's/^/- /' <<<"$shots"; }
} >"$RUN/report.md"
cat "$RUN/report.md"

# Fourteen runs kept (BSD head has no negative count).
ls -1d "$E2E_DATA"/runs/20* 2>/dev/null | sort -r | tail -n +15 | xargs rm -rf 2>/dev/null
[ $status -eq 0 ] && exit 0 || exit 1
