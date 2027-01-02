#!/usr/bin/env bash
# The app on the simulator, signed in on the local server: what a screen is checked and captured on.
#
#   scripts/local-app.sh                         # the real library (E2E-C; E2E-B where there is none)
#   scripts/local-app.sh --account a             # a, b, c, d: see docs/local-server.md
#   scripts/local-app.sh --appearance dark       # light or dark, in the app alone
#   scripts/local-app.sh --language en           # fr by default; en, de, es, it, pt-BR
#   scripts/local-app.sh --no-build              # the app this checkout built last
#   scripts/local-app.sh --no-launch             # all but the launch, whose arguments are printed
#   scripts/local-app.sh --shot <out.png>        # what the simulator shows now, nothing else
#
# Starts the local server of this checkout when none runs (two hours, log in build/local-server.log),
# builds and installs the app, and opens it. The page is then reached as a reader reaches it, by taps,
# with the simulator tool of the session. The server and the account ride the launch arguments; another
# account starts from a fresh install, for the last one's screens are kept on disk.
#
# Uses the simulator already booted, else boots the shared iPhone 17. SHIORI_SIMULATOR names another.
set -euo pipefail

usage() {
  sed -n '2,17p' "$0" >&2
  exit 2
}

account="" appearance="" language=fr build=1 launch=1 shot=""
while [ $# -gt 0 ]; do
  case "$1" in
    --account) account="${2:-}"; shift ;;
    --appearance) appearance="${2:-}"; shift ;;
    --language) language="${2:-}"; shift ;;
    --shot) shot="${2:-}"; [ -n "$shot" ] || usage; shift ;;
    --no-build) build=0 ;;
    --no-launch) launch=0 ;;
    *) usage ;;
  esac
  shift || usage
done
case "$account" in "" | a | b | c | d) ;; *) usage ;; esac
case "$appearance" in "" | light | dark) ;; *) usage ;; esac
case "$language" in
  fr) region=fr_FR ;;
  en) region=en_US ;;
  de) region=de_DE ;;
  es) region=es_ES ;;
  it) region=it_IT ;;
  pt-BR) region=pt_BR ;;
  *) usage ;;
esac
case "$shot" in "" | /*) ;; *) shot="$PWD/$shot" ;; esac

cd "$(dirname "$0")/.."
. scripts/ios-lib.sh
ios_lib_init
BUNDLE_ID=com.polyforms.shiori.app

step() { printf '==> %s\n' "$1" >&2; }

# --- The simulator: the one already up, whichever it is ---------------------------

booted=$(xcrun simctl list devices booted -j | python3 -c '
import json, sys
print("\n".join(d["udid"] for os, ds in json.load(sys.stdin)["devices"].items() if ".iOS-" in os for d in ds if d["state"] == "Booted"))')
if [ -n "${SHIORI_SIMULATOR:-}" ] || [ -z "$booted" ]; then
  udid=$(ios_simulator_id) || { echo "error: no simulator named ${SHIORI_SIMULATOR:-iPhone 17}" >&2; exit 1; }
  if [ -n "$booted" ] && [ "$booted" != "$udid" ]; then
    echo "error: another simulator is up, and one at a time is the rule ($booted)" >&2
    exit 1
  fi
else
  udid=$(head -1 <<<"$booted")
fi

if [ -n "$shot" ]; then
  [ -n "$booted" ] || { echo "error: no simulator is up" >&2; exit 1; }
  mkdir -p "$(dirname "$shot")"
  xcrun simctl io "$udid" screenshot "$shot" >/dev/null
  echo "$shot"
  exit 0
fi

# The night's end-to-end run holds the simulator for its whole length.
if [ -d "$MAIN_CHECKOUT/build/ios-simulator.lock" ]; then
  echo "error: the end-to-end run holds the simulator: $(cat "$MAIN_CHECKOUT/build/ios-simulator.lock/owner" 2>/dev/null)" >&2
  exit 1
fi

# --- The server and the app, side by side -------------------------------------------

# This checkout's own server: "<server port> <auth port> <its full account>" once its data is in,
# "starting" before that, nothing when none runs.
server() {
  bun -e '
    const { existsSync, readFileSync } = await import("node:fs")
    const { portsOf, readyFile, spaceOf } = await import("./scripts/local/space.ts")
    const space = spaceOf(process.cwd())
    if (space === undefined) process.exit(0)
    const { server, auth } = portsOf(space)
    console.log(existsSync(readyFile(space)) ? `${server} ${auth} ${readFileSync(readyFile(space), "utf8")}` : "starting")
  '
}

APP="$IOS_DERIVED_DATA/Build/Products/Debug-iphonesimulator/Shiori.app"
if [ "$build" = 0 ] && [ ! -d "$APP" ]; then
  echo "error: no build at $APP (run without --no-build)" >&2
  exit 1
fi

server_log="$WORKTREE/build/local-server.log"
server_pid=""
state=$(server)
if [ -z "$state" ]; then
  step "Starting the local server (log: $server_log)"
  mkdir -p "$WORKTREE/build"
  nohup bun --no-env-file scripts/local.ts >"$server_log" 2>&1 </dev/null &
  server_pid=$!
  disown
  # A run that fails before the app opens leaves no server behind.
  trap '[ $? -eq 0 ] || kill "$server_pid" 2>/dev/null || true' EXIT
else
  step "The local server of this checkout runs already (its code: bun run local --rebuild)"
fi

if [ "$build" = 1 ]; then
  step "Building (Debug, simulator)"
  built=$(scripts/ios-build.sh sim) || { echo "$built" >&2; exit 1; }
  APP=$(tail -1 <<<"$built")
fi

for _ in $(seq 120); do
  state=$(server)
  case "$state" in "" | starting) ;; *) break ;; esac
  if [ -n "$server_pid" ] && ! kill -0 "$server_pid" 2>/dev/null; then
    tail -20 "$server_log" >&2
    exit 1
  fi
  sleep 1
done
case "$state" in
  "" | starting) echo "error: the local server never answered: see $server_log" >&2; exit 1 ;;
esac
read -r server_port auth_port full_account <<<"$state"
if [ -z "$account" ]; then
  account=$full_account
elif [ "$account" = c ] && [ "$full_account" != c ]; then
  echo "error: no real library on this machine, so no account c (docs/local-server.md)" >&2
  exit 1
fi

# --- Boot, install, open ------------------------------------------------------------

if [ -z "$booted" ]; then
  step "Booting the simulator"
  # DeviceHub first: a device booted without it has no display, and SpringBoard crashes in a loop.
  if ! pgrep -xq DeviceHub; then
    open -g -a /Applications/Xcode.app/Contents/Applications/DeviceHub.app
    sleep 3
  fi
  xcrun simctl boot "$udid"
fi
xcrun simctl bootstatus "$udid" -b >/dev/null
last="$MAIN_CHECKOUT/build/local-app.$udid"
if [ -f "$last" ] && [ "$(cat "$last")" != "$account" ]; then
  xcrun simctl uninstall "$udid" "$BUNDLE_ID" 2>/dev/null || true
fi
xcrun simctl install "$udid" "$APP"
echo "$account" >"$last"
# The release alerts' permission dialog would cover the first screen.
xcrun simctl privacy "$udid" grant notifications "$BUNDLE_ID" 2>/dev/null || true

arguments=(
  -serverURL "http://127.0.0.1:$server_port"
  -uiTestAuthEmulator "127.0.0.1:$auth_port"
  -uiTestAccount "shiori.e2e.$account@gmail.com"
  -AppleLanguages "($language)" -AppleLocale "$region"
)
[ -n "$appearance" ] && arguments+=(-app-appearance "$appearance")

if [ "$launch" = 1 ]; then
  xcrun simctl launch --terminate-running-process "$udid" "$BUNDLE_ID" "${arguments[@]}" >/dev/null
  step "Boukin is open as shiori.e2e.$account@gmail.com on http://127.0.0.1:$server_port"
else
  step "Ready on $udid. Open $BUNDLE_ID with:"
  printf '%s\n' "${arguments[@]}"
fi
