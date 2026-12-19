#!/usr/bin/env bash
#
# Refuses to put a build on the person's phone from a checkout that lacks a commit of
# origin/main. The phone keeps whichever build was installed last, so a branch cut from an
# older main would quietly take back what main has shipped since (assets, screens, fixes).
# Called by every script that installs on the phone, before it builds.
#
# Usage: scripts/require-current-main.sh   (exit 1 and a message when behind)
set -euo pipefail
cd "$(dirname "$0")/.."

git fetch --quiet origin main 2>/dev/null ||
  echo "warning: origin unreachable, checked against the last fetched origin/main" >&2

if ! git merge-base --is-ancestor origin/main HEAD; then
  behind=$(git rev-list --count HEAD..origin/main)
  echo "error: this checkout lacks ${behind} commit(s) of origin/main; nothing installed." >&2
  echo "       Rebase first (git rebase origin/main), then install again: an older build" >&2
  echo "       would take back from the phone what main has shipped since." >&2
  exit 1
fi
