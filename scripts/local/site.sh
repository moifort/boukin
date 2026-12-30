#!/usr/bin/env bash
# The permanent local site (docs/local-server.md): `main`, on the fixed ports of `bun run local --site`,
# rebuilt within five minutes of a merge with its data kept. Run by boukin-local.service in a clone of
# its own, which nobody edits.
set -euo pipefail

# Read whole before it runs: the checkout below replaces this very file.
main() {
  cd "$(dirname "$0")/../.."
  git fetch -q origin main
  git checkout -q --detach origin/main
  bun install --frozen-lockfile
  bun run local --site &
  local site=$! wanted day
  day=$(date +%F)
  while sleep 300; do
    kill -0 "$site" 2>/dev/null || exit 1
    # Afresh every day, just after midnight: the data it then writes is kept for every session's starts.
    [ "$(date +%F)" = "$day" ] || exit 0
    git fetch -q origin main || continue
    wanted=$(git rev-parse origin/main)
    [ "$wanted" = "$(git rev-parse HEAD)" ] && continue
    echo "==> main is now $wanted"
    git checkout -q --detach "$wanted"
    # A build that fails leaves the previous one running; the next merge tries again.
    { bun install --frozen-lockfile && bun run local --rebuild; } || echo "error: $wanted not served" >&2
  done
}
main
