#!/bin/bash
# Keeps the e2e build on the simulator for the length of a run. Another project's session may install
# over it between two Maestro sessions, whatever the lock says, and a plain build cannot sign a test
# reader in. Put back, its data and its session stay; the run log says it happened.
#
#   ios/e2e/own-app.sh <simulator udid> <bundle id> <Boukin.app> <run folder> --note   after the install
#   ios/e2e/own-app.sh <simulator udid> <bundle id> <Boukin.app> <run folder>          before a session
#
# Every install has a folder of its own: the one noted tells whether the app is still this run's.
set -uo pipefail

udid=$1 bundle=$2 app=$3 run=$4
installed() { xcrun simctl get_app_container "$udid" "$bundle" app 2>/dev/null; }

if [ "${5:-}" != --note ]; then
  [ "$(installed)" = "$(cat "$run/installed-app" 2>/dev/null)" ] && exit 0
  printf '%s %s\n' "$(date '+%H:%M:%S')" \
    "warning: another session replaced the app during the run: the e2e build is installed again" |
    tee -a "$run/run.log"
  xcrun simctl terminate "$udid" "$bundle" >/dev/null 2>&1 || true
  xcrun simctl install "$udid" "$app" || exit 1
fi
installed >"$run/installed-app"
