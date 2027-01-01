#!/usr/bin/env bash
#
# Local end-to-end stack: Firebase Auth + Firestore emulators, seeded with E2E-B and shared
# catalogue entries (scripts/e2e-seed.ts), the simulated models of `bun run local`
# (scripts/local/ai.ts) and the Nitro dev server on :3000.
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
# Outside the spaces of `bun run local` (3200 to 3209).
AI_PORT="${E2E_AI_PORT:-3001}"
COMMAND="${E2E_COMMAND:-}"

port_taken() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -ti "tcp:$1" -sTCP:LISTEN >/dev/null 2>&1
  else
    (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
  fi
}

# Find a real JDK (macOS ships a /usr/bin/java stub that prints an error).
if ! java -version >/dev/null 2>&1; then
  for candidate in /opt/outils/jre25/bin /srv/appdata/t3/outils/jre25/bin /opt/homebrew/opt/openjdk@25/bin /opt/homebrew/opt/openjdk/bin /usr/local/opt/openjdk/bin; do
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
  echo "==> Starting Nitro dev server on :$NITRO_PORT (project=$PROJECT_ID, log=$SERVER_LOG)"
  set -m
  NODE_OPTIONS="--require $PWD/scripts/e2e-keep-alive.cjs" PORT="$NITRO_PORT" \
    bun run dev >"$SERVER_LOG" 2>&1 &
  SERVER_PID=$!
  bun scripts/local/ai.ts "$AI_PORT" >>"$SERVER_LOG" 2>&1 &
  AI_PID=$!
  set +m
  # shellcheck disable=SC2317
  cleanup() {
    kill -TERM -"$SERVER_PID" 2>/dev/null || kill "$SERVER_PID" 2>/dev/null || true
    kill -TERM -"$AI_PID" 2>/dev/null || kill "$AI_PID" 2>/dev/null || true
    wait "$SERVER_PID" "$AI_PID" 2>/dev/null || true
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

  if ! port_taken "$AI_PORT" || ! kill -0 "$AI_PID" 2>/dev/null; then
    echo "error: the simulated models do not listen on :$AI_PORT" >&2
    tail -20 "$SERVER_LOG" >&2
    exit 1
  fi

  if [ "${E2E_SKIP_SEED:-0}" != "1" ]; then
    echo "==> Seeding local emulators (scripts/e2e-seed.ts)"
    bun scripts/e2e-seed.ts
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
for port in "$NITRO_PORT" "$AUTH_PORT" "$FIRESTORE_PORT" "$AI_PORT"; do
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
export NITRO_GOOGLE_API_KEY=simulated
export NITRO_ANTHROPIC_API_KEY=simulated
export NITRO_AI_SIMULATOR_URL="http://127.0.0.1:$AI_PORT"
export NITRO_SENTRY_DSN=
export NITRO_DEV_USER_ID=
export NITRO_PUBLIC_BASE_URL="http://127.0.0.1:$NITRO_PORT"
export NITRO_TEST_USER_EMAILS="shiori.e2e.a@gmail.com,shiori.e2e.a+ios@gmail.com,shiori.e2e.b@gmail.com,shiori.e2e.c@gmail.com"
export NITRO_PREMIUM_USER_EMAILS="shiori.e2e.a@gmail.com,shiori.e2e.a+ios@gmail.com,shiori.e2e.b@gmail.com,shiori.e2e.c@gmail.com"

# Pinned to the version verified on pi6 (Node/Java 25) and macOS; --ignore-scripts skips
# building the optional native `re2` dependency.
FIREBASE_TOOLS=firebase-tools@15.40.0
exec bunx --ignore-scripts "$FIREBASE_TOOLS" emulators:exec \
  --only "auth,firestore" \
  --project "$PROJECT_ID" \
  "$SELF --inner"
