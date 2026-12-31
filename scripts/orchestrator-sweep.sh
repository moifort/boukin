#!/usr/bin/env bash
# The parent session's mechanical checks, in one command and a few lines: what waits on main,
# the build slots with who holds them, stray worktrees and branches, heavy processes and open
# pull requests. Files left uncommitted come with the age of the oldest one: an age tells which
# session to look for, it never says that the work can go.
# A line starting with "!" is something to act on; the rest is state.
#
#   scripts/orchestrator-sweep.sh           everything
#   scripts/orchestrator-sweep.sh --local   without GitHub
#
# It reads and never changes anything. The one check it cannot make is counting the free
# standbys: sessions are listed by the app (list_sessions), not by the shell.
set -uo pipefail

cd "$(dirname "$0")/.."
root=$(pwd)
local_only=0
[ "${1:-}" = --local ] && local_only=1

modified_at() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1" 2>/dev/null; }

# ", oldest change 18 h ago" for the tracked files a checkout holds uncommitted. A file deleted
# has no date left: nothing is said when they all are.
oldest_change() {
  local oldest="" at minutes
  while IFS= read -r -d '' file; do
    at=$(modified_at "$1/$file") || continue
    if [ -z "$oldest" ] || [ "$at" -lt "$oldest" ]; then oldest=$at; fi
  done < <(git -C "$1" diff --name-only -z HEAD 2>/dev/null)
  [ -n "$oldest" ] || return 0
  minutes=$((($(date +%s) - oldest) / 60))
  if [ "$minutes" -lt 120 ]; then echo ", oldest change $minutes min ago"
  elif [ "$minutes" -lt 2880 ]; then echo ", oldest change $((minutes / 60)) h ago"
  else echo ", oldest change $((minutes / 1440)) days ago"; fi
}

# main: what waits for the push, and whether the tree is clean.
ahead=$(git rev-list --count origin/main..main 2>/dev/null || echo "?")
dirty=$(git status --porcelain --untracked-files=no | wc -l | tr -d ' ')
line="main: $ahead commit(s) ahead of origin/main"
[ "$dirty" -gt 0 ] && line="! $line, $dirty tracked file(s) uncommitted$(oldest_change "$root")"
echo "$line"

# Worktrees: the build slots stay, anything else is stray.
git worktree list --porcelain | awk '/^worktree /{print $2}' | while read -r path; do
  [ "$path" = "$root" ] && continue
  name=${path#"$root"/}
  branch=$(git -C "$path" branch --show-current 2>/dev/null)
  changes=$(git -C "$path" status --porcelain --untracked-files=no 2>/dev/null | wc -l | tr -d ' ')
  state="${branch:-detached}"
  [ "$changes" -gt 0 ] && state="$state, $changes uncommitted$(oldest_change "$path")"
  case "$name" in
    build/wt-[1-4])
      # A slot's branch carries the name of the session that took it. Detached, on main or on a
      # branch named after the slot, nothing says who that is.
      case "$branch" in
        "" | main | "$name" | wt-[1-4] | slot-[1-4]) holder="holder unknown" ;;
        *) holder="held by ${branch##*/}" ;;
      esac
      echo "slot $name: $state, $holder" ;;
    *) echo "! stray worktree $name: $state" ;;
  esac
done

# Branches no worktree holds: a ticket's leftover.
held=$(git worktree list --porcelain | sed -n 's|^branch refs/heads/||p')
git for-each-ref --format='%(refname:short)' refs/heads | while read -r branch; do
  [ "$branch" = main ] && continue
  printf '%s\n' "$held" | grep -qx "$branch" && continue
  merged=unmerged
  git merge-base --is-ancestor "$branch" main 2>/dev/null && merged=merged
  echo "! branch $branch held by no worktree ($merged)"
done

# Heavy processes and the build slot: what a waiting session really waits on.
slot="$HOME/.cache/build-slot-1.lock"
if [ -d "$slot" ]; then
  echo "build slot: $(cat "$slot/owner" 2>/dev/null || echo taken)"
else
  echo "build slot: free"
fi
heavy=$(pgrep -fl 'xcodebuild|devicectl|gradlew|GradleDaemon|bun test' 2>/dev/null |
  grep -v 'pgrep\|orchestrator-sweep' | awk '{print $2}' | xargs -n1 basename 2>/dev/null |
  sort | uniq -c | awk '{printf "%s×%s ", $2, $1}')
echo "heavy processes: ${heavy:-none}"

[ "$local_only" -eq 1 ] && exit 0

# Open pull requests: a green one nobody merged is work waiting.
gh pr list --state open --limit 30 --json number,headRefName,statusCheckRollup 2>/dev/null |
  python3 -c '
import json, sys
try:
    pulls = json.load(sys.stdin)
except Exception:
    print("pull requests: gh did not answer")
    sys.exit(0)
if not pulls:
    print("pull requests: none open")
for pull in pulls:
    checks = pull.get("statusCheckRollup") or []
    states = {(c.get("conclusion") or c.get("status") or c.get("state") or "").upper() for c in checks}
    if not checks:
        state, mark = "no check", "!"
    elif states & {"FAILURE", "CANCELLED", "TIMED_OUT", "ERROR"}:
        state, mark = "red", "!"
    elif states & {"IN_PROGRESS", "QUEUED", "PENDING"}:
        state, mark = "running", " "
    else:
        state, mark = "green, not merged", "!"
    print("%s PR #%s %s: %s" % (mark, pull["number"], pull["headRefName"], state))
' | sed 's/^  //'
