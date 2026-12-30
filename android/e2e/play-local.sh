#!/bin/bash
# Runs the local Android E2E journeys and the 3,000-event monkey inside `scripts/e2e.sh`, with the
# local Nitro dev server (:3000) and Firebase Auth/Firestore emulators (:9099, :8080) up and
# reverse-forwarded to the Pixel. Called by android/e2e/run.sh, which holds the phone lock.
set -uo pipefail

REPO=${REPO:?}
APP_ID=${APP_ID:?}
RUN=${RUN:?}
SERIAL=${ANDROID_SERIAL:?}
use_maestro=${use_maestro:?}
fast_runner=${fast_runner:?}
full_run=${full_run:?}
RESET=${RESET:-0}

adb() { command adb "$@" 9>&-; }
log() { printf '%s %s\n' "$(date '+%H:%M:%S')" "$*" | tee -a "$RUN/run.log"; }

app_forward() {
  adb shell input keyevent KEYCODE_WAKEUP
  adb shell cmd statusbar collapse >/dev/null 2>&1
  adb shell wm dismiss-keyguard
  if ! adb shell dumpsys window | grep -q "mCurrentFocus=.*$APP_ID"; then
    adb shell monkey -p "$APP_ID" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    sleep 1
  fi
}

run_maestro_local() { # <junit> <flows...>
  local junit=$1; shift
  app_forward
  if [ "$use_maestro" -eq 0 ]; then
    bun "$fast_runner" --device "$SERIAL" --reuse-server "$@" -e APP_ID="$APP_ID" -e RESET="$RESET" -e LOCAL=1 \
      --format junit --output "$RUN/$junit" --test-output-dir "$RUN/artifacts" \
      >>"$RUN/maestro.log" 2>&1 9>&-
  else
    maestro --device "$SERIAL" test "$@" -e APP_ID="$APP_ID" -e RESET="$RESET" -e LOCAL=1 \
      --format junit --output "$RUN/$junit" --test-output-dir "$RUN/artifacts" \
      >>"$RUN/maestro.log" 2>&1 9>&-
  fi
}

run_link_flow() { # <flow.yaml>
  local flow=$1 link
  link=$(sed -n 's/^# link: //p' "$flow" | head -1)
  [ -n "$link" ] || { log "no '# link:' line in $flow"; return 1; }
  log "link: $link → $APP_ID, then $(basename "$flow")"
  adb shell am start -W -a android.intent.action.VIEW -d "'$link'" "$APP_ID" >>"$RUN/maestro.log" 2>&1
  run_maestro_local "junit-link-$(basename "$flow" .yaml).xml" "$flow"
}

# Each part's length, for the report's « Time » section.
journeys_from=$(date +%s)
journeys_seconds=0 monkey_seconds=0 deletion_seconds=0

status=0
plain=()
for flow in "$@"; do
  if [[ $flow == */links/*.yaml ]]; then
    run_link_flow "$flow" || status=1
  else
    plain+=("$flow")
  fi
done
if [ ${#plain[@]} -gt 0 ]; then
  log "Maestro (local): ${plain[*]}"
  run_maestro_local junit.xml "${plain[@]}"
  status=$(( status || $? ))
fi
if [ "$full_run" = 1 ]; then
  for flow in "$REPO"/android/e2e/flows/links/*.yaml; do
    [ -e "$flow" ] && { run_link_flow "$flow" || status=1; }
  done
fi
journeys_seconds=$(($(date +%s) - journeys_from))
log "Maestro (local) exit $status"

monkey_status=0
monkey_from=''
seed=$(date +%Y%m%d)
# The phone is somebody's: the monkey's random keys (« play » among them) reach the player of the
# owner's audiobook and lose their place, and its gestures reach the home screen. The keys are off
# and the shade is closed (phone-guard.sh), but it plays only when asked (E2E_MONKEY=1), until a run
# watched with the owner shows that nothing starts.
if [ "$full_run" = 1 ] && [ "${E2E_MONKEY:-0}" = 1 ]; then
  adb shell pm revoke "$APP_ID" android.permission.CAMERA 2>/dev/null
  adb logcat -c
  log "monkey (local): 3000 events, seed $seed"
  monkey_from=$(date +%s.%N)
  adb shell touch /sdcard/Download/.e2e-monkey-start
  adb shell monkey -p "$APP_ID" -s "$seed" --throttle 25 --pct-syskeys 0 --pct-appswitch 0 --pct-anyevent 0 \
    -v 3000 >"$RUN/monkey.log" 2>&1
  for f in $(adb shell "find /sdcard/Pictures /sdcard/DCIM -type f -newer /sdcard/Download/.e2e-monkey-start 2>/dev/null" | tr -d '\r'); do
    log "monkey left $f: deleted"
    adb shell rm -f "$f"
    adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file://$f" >/dev/null
  done
  if grep -qE "// CRASH|// NOT RESPONDING|ANR in" "$RUN/monkey.log"; then
    monkey_status=1
    adb logcat -d -b crash >"$RUN/monkey-crash.log" 2>&1
    adb exec-out screencap -p >"$RUN/monkey-crash.png"
  fi
  monkey_seconds=$(($(date +%s) - ${monkey_from%.*}))
  log "monkey (local) exit $monkey_status"
fi
if [ "$full_run" = 1 ]; then
  # Re-enable connectivity after offline flow/monkey, then delete local A to exercise deletion too.
  deletion_from=$(date +%s)
  adb shell cmd connectivity airplane-mode disable
  adb shell svc wifi enable
  run_maestro_local junit-end.xml "$REPO/android/e2e/flows/end"
  end_status=$?
  deletion_seconds=$(($(date +%s) - deletion_from))
  log "deletion of A (local) exit $end_status"
  [ "$end_status" -ne 0 ] && status=1
  [ "$monkey_status" -ne 0 ] && status=1
fi

printf 'local_status=%s\nmonkey_status=%s\nmonkey_from=%s\nseed=%s\n' \
  "$status" "$monkey_status" "$monkey_from" "$seed" >"$RUN/.local-result"
printf 'journeys_seconds=%s\nmonkey_seconds=%s\ndeletion_seconds=%s\n' \
  "$journeys_seconds" "$monkey_seconds" "$deletion_seconds" >>"$RUN/.local-result"
exit "$status"
