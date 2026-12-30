#!/usr/bin/env bash
#
# Local end-to-end stack: Firebase Auth + Firestore emulators, seeded with E2E-B and shared
# catalogue entries (scripts/e2e-seed.ts), plus the Nitro dev server on :3000 with scan stubs.
# Nothing in this stack reaches production GCP or paid AI APIs.
#
# Usage:
#   E2E_COMMAND='<command>' scripts/e2e.sh
#   E2E_PROJECT_ID=shiori-polyforms E2E_COMMAND='<command>' scripts/e2e.sh
#
# Requires: bun, a JDK (the Firestore emulator runs on the JVM).
set -euo pipefail

# Absolute, because the second phase is re-entered by `emulators:exec` in a subshell.
SELF="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
cd "$(dirname "$SELF")/.."

NITRO_PORT="${E2E_NITRO_PORT:-3000}"
AUTH_PORT="${E2E_AUTH_PORT:-9099}"
FIRESTORE_PORT="${E2E_FIRESTORE_PORT:-8080}"
COMMAND="${E2E_COMMAND:-}"
# The emulators' ports and rules; `bun run local` gives its own, so that several stacks run side by side.
FIREBASE_CONFIG="${E2E_FIREBASE_CONFIG:-$PWD/firebase.json}"
# The simulated models (scripts/local/ai.ts). Without them the scan answers a fixed book and every
# other step is refused.
AI_SIMULATOR_URL="${E2E_AI_SIMULATOR_URL:-}"

port_taken() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -ti "tcp:$1" -sTCP:LISTEN >/dev/null 2>&1
  else
    (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
  fi
}

# Find a real JDK (macOS ships a /usr/bin/java stub that prints an error).
if ! java -version >/dev/null 2>&1; then
  for candidate in /opt/outils/jre21/bin /srv/appdata/t3/outils/jre21/bin /opt/homebrew/opt/openjdk@21/bin /opt/homebrew/opt/openjdk/bin /usr/local/opt/openjdk/bin; do
    if [ -x "$candidate/java" ]; then
      export PATH="$candidate:$PATH"
      break
    fi
  done
fi
if ! java -version >/dev/null 2>&1; then
  echo "error: the Firestore emulator needs a JDK." >&2
  exit 1
fi

# The emulators must run under the Firebase project the app sends as token audience:
# - Android e2e in local mode uses `demo-shiori` (never a real project).
# - iOS reads `PROJECT_ID` from `ios/Shiori/GoogleService-Info.plist` (or `E2E_PROJECT_ID`).
if [ -n "${E2E_PROJECT_ID:-}" ]; then
  PROJECT_ID="$E2E_PROJECT_ID"
elif [ -f ios/Shiori/GoogleService-Info.plist ] && [ -x /usr/libexec/PlistBuddy ]; then
  PROJECT_ID=$(/usr/libexec/PlistBuddy -c 'Print :PROJECT_ID' ios/Shiori/GoogleService-Info.plist)
else
  PROJECT_ID="demo-shiori"
fi

# Second phase: runs inside `emulators:exec`, with both emulators up.
if [ "${1:-}" = "--inner" ]; then
  # Fail-fast guard: without both emulator hosts, firebase-admin would target production.
  : "${FIRESTORE_EMULATOR_HOST:?refusing to start: FIRESTORE_EMULATOR_HOST is unset}"
  : "${FIREBASE_AUTH_EMULATOR_HOST:?refusing to start: FIREBASE_AUTH_EMULATOR_HOST is unset}"

  if port_taken "$NITRO_PORT"; then
    echo "error: something already listens on :$NITRO_PORT — stop it and retry." >&2
    exit 1
  fi

  SERVER_LOG="${E2E_SERVER_LOG:-$(mktemp "${TMPDIR:-/tmp}/shiori-e2e-server.XXXXXX")}"
  # When `bun run local` builds the server in parallel with the emulators, seed first (it talks
  # only to Auth and Firestore), then wait for the build to land before booting Nitro.
  if [ -n "${E2E_BUILD_MARKER:-}" ]; then
    if [ "${E2E_SKIP_SEED:-0}" != "1" ]; then
      echo "==> Seeding local emulators (scripts/e2e-seed.ts)"
      bun scripts/e2e-seed.ts
    fi
    for _ in $(seq 360); do
      if [ -f "${E2E_BUILD_MARKER}.ok" ]; then break; fi
      if [ -f "${E2E_BUILD_MARKER}.err" ]; then
        echo "error: local server build failed:" >&2
        cat "${E2E_BUILD_MARKER}.err" >&2
        exit 1
      fi
      sleep 0.5
    done
    if [ ! -f "${E2E_BUILD_MARKER}.ok" ]; then
      echo "error: local server build did not finish in time" >&2
      exit 1
    fi
  fi

  echo "==> Starting Nitro dev server on :$NITRO_PORT (project=$PROJECT_ID, log=$SERVER_LOG)"
  set -m
  if [ -n "${E2E_BUILT_SERVER:-}" ]; then
    # `bun run local --rebuild` puts a new build in its place, leaves `.restart` beside it, then ends it:
    # started again, its data kept. Any other end is a crash, and stays one.
    (
      trap 'kill "$!" 2>/dev/null; exit 0' TERM
      while :; do
        PORT="$NITRO_PORT" bun "$E2E_BUILT_SERVER/server/index.mjs" >>"$SERVER_LOG" 2>&1 &
        echo "$!" >"$E2E_BUILT_SERVER.pid"
        ended=0
        wait "$!" || ended=$?
        if ! rm "$E2E_BUILT_SERVER.restart" 2>/dev/null; then
          echo "error: the local server ended (exit $ended): see $SERVER_LOG" >&2
          exit "$ended"
        fi
      done
    ) &
  else
    NODE_OPTIONS="--require $PWD/scripts/e2e-keep-alive.cjs" PORT="$NITRO_PORT" \
      bun run dev >"$SERVER_LOG" 2>&1 &
  fi
  SERVER_PID=$!
  set +m
  # shellcheck disable=SC2317
  cleanup() {
    kill -TERM -"$SERVER_PID" 2>/dev/null || kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  }
  trap cleanup EXIT

  for _ in $(seq 180); do
    if curl -fsS "http://127.0.0.1:$NITRO_PORT/app-config" >/dev/null 2>&1; then break; fi
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
      echo "error: the Nitro dev server died on startup" >&2
      cat "$SERVER_LOG" >&2
      exit 1
    fi
    sleep 1
  done
  if ! curl -fsS "http://127.0.0.1:$NITRO_PORT/app-config" >/dev/null 2>&1; then
    echo "error: the Nitro dev server never answered on :$NITRO_PORT" >&2
    cat "$SERVER_LOG" >&2
    exit 1
  fi

  if [ -z "${E2E_BUILD_MARKER:-}" ] && [ "${E2E_SKIP_SEED:-0}" != "1" ]; then
    echo "==> Seeding local emulators (scripts/e2e-seed.ts)"
    bun scripts/e2e-seed.ts
  fi
  if [ "${E2E_SKIP_SEED:-0}" != "1" ] && [ "${E2E_SKIP_CHECK:-0}" != "1" ]; then
    bun scripts/e2e-check.ts shiori.e2e.b@gmail.com
  fi

  if [ -z "$COMMAND" ]; then
    echo "error: set E2E_COMMAND to the command to run against the local stack" >&2
    exit 1
  fi

  set +e
  echo "==> Running $COMMAND"
  bash -c "$COMMAND"
  STATUS=$?
  set -e

  if [ "$STATUS" -ne 0 ]; then
    echo "==> E2E command failed (exit $STATUS) — last 200 lines of server log:" >&2
    tail -200 "$SERVER_LOG" >&2 || true
  fi
  exit "$STATUS"
fi

# First phase: ensure ports are free, then boot emulators and re-enter `--inner`.
for port in "$NITRO_PORT" "$AUTH_PORT" "$FIRESTORE_PORT"; do
  if port_taken "$port"; then
    echo "error: port :$port is already in use — stop whatever holds it and retry." >&2
    exit 1
  fi
done

echo "==> Starting Firebase emulators (auth:$AUTH_PORT, firestore:$FIRESTORE_PORT) for $PROJECT_ID"

export GCLOUD_PROJECT="$PROJECT_ID"
export GOOGLE_CLOUD_PROJECT="$PROJECT_ID"
export FIRESTORE_EMULATOR_HOST="127.0.0.1:$FIRESTORE_PORT"
export FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:$AUTH_PORT"
export NITRO_GOOGLE_API_KEY=stub
if [ -n "$AI_SIMULATOR_URL" ]; then
  export NITRO_AI_SIMULATOR_URL="$AI_SIMULATOR_URL" NITRO_ANTHROPIC_API_KEY=simulated NITRO_SCAN_STUB=
else
  export NITRO_AI_SIMULATOR_URL= NITRO_ANTHROPIC_API_KEY= NITRO_SCAN_STUB=bel-ami
fi
export NITRO_SENTRY_DSN=
export NITRO_DEV_USER_ID="${E2E_DEV_USER_ID:-}"
export NITRO_PUBLIC_BASE_URL="${E2E_PUBLIC_URL:-http://127.0.0.1:$NITRO_PORT}"
export NITRO_TEST_USER_EMAILS="shiori.e2e.a@gmail.com,shiori.e2e.a+ios@gmail.com,shiori.e2e.b@gmail.com,shiori.e2e.c@gmail.com,shiori.e2e.d@gmail.com"
# E2E-D has no subscription: the wall is what it sees.
export NITRO_PREMIUM_USER_EMAILS="shiori.e2e.a@gmail.com,shiori.e2e.a+ios@gmail.com,shiori.e2e.b@gmail.com,shiori.e2e.c@gmail.com"

# Pinned to the version verified on pi6 (Node/Java 21) and macOS; --ignore-scripts skips
# building the optional native `re2` dependency.
FIREBASE_TOOLS=firebase-tools@15.40.0
IMPORT_ARGS=()
if [ -n "${E2E_FIREBASE_IMPORT:-}" ]; then
  IMPORT_ARGS=(--import "$E2E_FIREBASE_IMPORT")
fi
exec bunx --ignore-scripts "$FIREBASE_TOOLS" emulators:exec \
  --only "auth,firestore" \
  --project "$PROJECT_ID" \
  --config "$FIREBASE_CONFIG" \
  "${IMPORT_ARGS[@]}" \
  "$SELF --inner"
