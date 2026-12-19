#!/usr/bin/env bash
# Every check a push to main needs, in one run that prints one line. Started in the background
# by the session that pushes, so the build output never enters its conversation: everything goes
# to build/pre-push.log, and the last line of the output is the verdict.
#
#   scripts/pre-push.sh           runs what the commits waiting on main need, stops at the first
#                                 failure, exits 1 on a failure
#   scripts/pre-push.sh --force   runs again a tree that already passed
#
# The server checks always run. The iOS suite and the Release compile run when the commits
# waiting on origin/main touch ios/ or shared/. The e2e suites never run here. A tree that
# passed is remembered (build/pre-push.passed, prose left out) and answers at once the next time.
# The iOS steps take the Mac's build slot themselves: never wrap this script in it.
set -uo pipefail

cd "$(dirname "$0")/.."
mkdir -p build
log=build/pre-push.log
passed=build/pre-push.passed

verdict() {
  echo "$1 (log: $log)"
  exit "$2"
}

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  : >"$log"
  git status --short --untracked-files=no >>"$log"
  verdict "✗ pre-push: the tree has uncommitted changes" 1
fi

head=$(git rev-parse --short HEAD)
# Prose is left out of the fingerprint: a commit of docs alone does not ask for the checks again.
tree=$(git ls-tree -r HEAD | grep -v -e '	docs/' -e '	CLAUDE\.md$' -e '	README\.md$' | git hash-object --stdin)
if [ "${1:-}" != --force ] && [ "$(cat "$passed" 2>/dev/null)" = "$tree" ]; then
  echo "✓ pre-push: $head already passed (nothing but prose changed since)"
  exit 0
fi

: >"$log"
start=$SECONDS
steps=0

step() {
  local name="$1"
  shift
  steps=$((steps + 1))
  printf '\n=== %s (%s)\n' "$name" "$(date '+%H:%M:%S')" >>"$log"
  "$@" >>"$log" 2>&1 || verdict "✗ pre-push: $name failed on $head" 1
}

git fetch --quiet origin main >>"$log" 2>&1 || true
changed=$(git diff --name-only origin/main...HEAD 2>/dev/null)

step "typecheck" sh -c 'bunx nitro prepare && bun check --no-script'
step "assets" bun run generate:assets
# One run per suffix: mock.module leaks across files in a single run.
step "unit tests" bun test --isolate .unit.test
step "integration tests" bun test --isolate .int.test
step "feature tests" bun test --isolate .feat.test
step "lint" bun run lint
if printf '%s\n' "$changed" | grep -q '^shared/schema.graphql$'; then
  step "schema compatibility" bun run schema:check
fi
if printf '%s\n' "$changed" | grep -Eq '^(ios|shared)/'; then
  step "iOS components" bun scripts/check-ios-components.ts
  step "iOS tests" scripts/ios-test.sh
  step "iOS Release compile" scripts/check-ios-release.sh
fi

echo "$tree" >"$passed"
verdict "✓ pre-push: $steps checks green on $head in $(((SECONDS - start) / 60)) min" 0
