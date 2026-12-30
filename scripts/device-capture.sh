#!/usr/bin/env bash
#
# Captures one showcase screen on the physical iPhone "TiPhone junior", in
# place of the simulator: builds if needed, installs if the build changed,
# opens the screen from the showcase fixtures (no server, no account), writes
# the PNG, and closes the app again.
#
#   scripts/device-capture.sh <screen> [light|dark] <out.png> [-- <app arguments>…]
#   scripts/device-capture.sh --batch <dir> <screen>[:light|:dark][@center|@bottom|@<0-1>]… [-- <app arguments>…]
#
#   --batch    several screens for one launch: the app opens once, then each
#              screen comes from a showcase link (shiori://showcase?screen=…,
#              ShowcaseSwitch) and lands in <dir>/<screen>[-<appearance>][-<anchor>].png
#              once two captures in a row agree. The appearance and the anchor
#              ride in the link; the arguments after -- apply to the whole run.
#              premium-member and premium-member-store, whose Premium state the
#              app reads at launch, get a launch of their own within the run.
#
#   <screen>   home | library | news | friends — the tab the app opens on;
#              or a page drawn alone from its fixtures, named as Android's
#              preview extras: goodreads | goodreads-explain | goodreads-reading
#              | goodreads-books | goodreads-done | goodreads-source
#              | subscription-trial | subscription-lapsed | premium
#              | libraries | libraries-all (the onboarding's libraries step)
#              | goodreads-same-book | goodreads-progress | goodreads-not-goodreads
#              | goodreads-empty | player-sleep | player-queue | settings | preparation | kindle | audible
#              | kindle-library | audible-library | kindle-source | audible-source
#              | scan-analyzing | shelf-detecting | title-searching
#              | review | add-sheet | scan-no-result | scan-failed | shelf-checklist
#              | settings-blocked | settings-not-asked | notifications | notifications-blocked | notifications-not-asked | settings-free | settings-audible-only | settings-exporting | settings-export-failed | settings-export-empty | grid-size | changelog | profile | profile-free | avatar-picker | premium-spent | premium-member | premium-member-store | book | friend-book | friend-book-unowned | author | author-empty | narrator | author-work | author-work-recording | annex-volume | narrated-recording | reading-progress
#              onboarding steps: onboarding-audible | onboarding-kindle | onboarding-goodreads
#              | onboarding-audible-connected | onboarding-audible-failed | onboarding-amazon
#              site extras: site-book | series | shelf | scan-review | player | wishlist | wishlist-books | wishlist-undated | wishlist-recommended | wish | wish-discovery
#              | pile | pile-books | pile-series | agenda | news-full | news-no-favorites | news-series-headline | suggestion | awaited-series | awaited-recommended | awaited-recommendable | awaited-recommended-words | awaited-unsold | awaited-on-sale | awaited-preorder | series-undated
#              | announced-volume-out | announced-volume-out-audio
#              | announced-by-publisher | announced-by-publisher-long | announced-by-platform
#              | statistics | statistics-first | genres | genres-first | genre | genre-popular | genre-pile | friend-page | friend-page-invite | friend-page-invited | friend-page-year | friend-pile | friend-loved | friend-liked | friend-loved-empty | friend-series-empty | series-empty | set-aside-empty | authors-empty | wishlist-series-empty | friend-wishlist | friend-wish | friends-one | friends-between | friends-empty | friends-many
#              | friends-five | friends-nine | friends-ten
#              reporting a wrong page: data-report | data-report-other | data-report-sent
#              recommending to a friend: recommend-book | recommend-book-sent | recommend-sheet
#              | recommend-sent | recommend-finished | friend-book-recommended
#              lists to send: library-share (with -- -showcase-anchor bottom), share-lists, share-lists-loved, share-lists-year, share-lists-empty
#              "Livres": books | books-loved | books-pile | books-genre | books-genre-empty
#              friends' comments on a book: book-friend-comments, friend-book-comments (with -- -showcase-anchor bottom)
#              a book given: book-gift (with -- -showcase-anchor bottom), gift-sheet, gift-sheet-filled
#              who recommended a book: recommendation-sheet, recommendation-sheet-filled
#              first-time bubbles: tip-author, tip-narrator, tip-series, tip-series-allowed, tip-listen,
#              tip-long-press, tip-statistics, tip-await-audio-add, tip-await-audio, tip-await-translation,
#              tip-hide-scan, tip-hide-shelf, tip-hide-kindle, tip-hide-audible, tip-hide-goodreads
#              covers with no photo, hard titles at every size: placeholder-covers, shelf-checklist-hard
#   -- -showcase-anchor center|bottom  opens a long page scrolled, for a stitched capture
#   [light|dark]  the appearance, whatever the phone is set to (default: the phone's)
#   -- …       more launch arguments for the app, e.g. -- -showcase-prompts audible
#
# The iPhone is the reader's own, signed in to a real account. The showcase
# never reaches the server (ShowcaseNetworkGuard), leaves the share
# extension's item alone and puts the app's defaults back on the next ordinary
# launch (ShowcaseDevice), so the account and its data are left untouched.
# Never uninstall the app to "start clean": that wipes the reader's sign-in.
#
# One session at a time: the lock is build/ios-device.lock in the main
# checkout, shared by every worktree. A dead owner's lock is taken over.
#
# Environment:
#   SHIORI_DEVICE   device name or id (default: TiPhone junior)
#   SETTLE          seconds between launch and capture (default: 5; --batch waits
#                   instead for two captures in a row to agree)
#   SETTLE_NEXT     --batch: seconds between a link and its first capture (default: 1)
#   SKIP_BUILD=1    capture the build already installed
set -euo pipefail

usage() {
  sed -n '8,43p' "$0" >&2
  exit 2
}

# The launch argument that names a screen: -showcase-tab or -showcase-screen.
screen_flag() {
  case "$1" in
    home | library | news | friends) echo -showcase-tab ;;
    goodreads | goodreads-explain | goodreads-reading | goodreads-books | goodreads-done | goodreads-source \
      | subscription-trial | subscription-lapsed | premium | libraries | libraries-all \
      | goodreads-same-book | goodreads-progress | goodreads-not-goodreads | goodreads-empty | player-sleep | player-queue \
      | settings | preparation | kindle | audible | kindle-library | audible-library | kindle-source \
      | scan-analyzing | shelf-detecting | title-searching \
      | audible-source | review | add-sheet | scan-no-result | scan-failed | shelf-checklist | settings-blocked | settings-not-asked | notifications | notifications-blocked | notifications-not-asked | settings-free | settings-audible-only | settings-exporting | settings-export-failed | settings-export-empty | grid-size | changelog | profile | profile-free | avatar-picker \
      | premium-spent | premium-member | premium-member-store | book | friend-book | friend-book-unowned | author | author-empty | narrator | author-work | author-work-recording | annex-volume | narrated-recording | reading-progress | reading-progress-saving \
      | onboarding-audible | onboarding-kindle | onboarding-goodreads | onboarding-audible-connected \
      | onboarding-audible-failed | onboarding-amazon \
      | site-book | series | shelf | scan-review | player | wishlist | wishlist-books | wishlist-undated | wishlist-recommended | wish | wish-discovery | influencer | influencer-pending | influencers | influencers-az | influencers-loved | influencers-loved-empty | wishlist-series | pile | pile-books | pile-series | agenda | news-full | news-no-favorites | news-series-headline | suggestion \
      | awaited-series | awaited-recommended | awaited-recommendable | awaited-recommended-words | awaited-unsold | awaited-on-sale | awaited-preorder | series-not-heard | series-undated | announced-volume-out | announced-volume-out-audio | announced-by-publisher | announced-by-publisher-long | announced-by-platform | statistics | statistics-first | genres | genres-first | genre | genre-popular | genre-pile | friend-page | friend-page-invite | friend-page-invited | friend-page-year | friend-pile | friend-loved | friend-liked | friend-loved-empty | friend-series-empty | series-empty | set-aside-empty | authors-empty | wishlist-series-empty | friend-wishlist | friend-wish | friends-one | friends-between | friends-empty | friends-many | friends-five | friends-nine | friends-ten \
      | recommend-book | recommend-book-sent | recommend-sheet | recommend-sent | recommend-finished \
      | data-report | data-report-other | data-report-sent \
      | friend-book-recommended | book-friend-comments | friend-book-comments | book-gift | gift-sheet | gift-sheet-filled | recommendation-sheet | recommendation-sheet-filled | library-share | share-lists | share-lists-loved | share-lists-year | share-lists-empty | books | books-loved | books-pile | books-genre | books-genre-empty \
      | demo-book | demo-series | demo-sync | demo-sync-done | demo-scan | placeholder-covers | shelf-checklist-hard \
      | tip-author | tip-narrator | tip-series | tip-series-allowed | tip-listen | tip-long-press | tip-statistics \
      | tip-await-audio-add | tip-await-audio | tip-await-translation \
      | tip-hide-scan | tip-hide-shelf | tip-hide-kindle | tip-hide-audible | tip-hide-goodreads)
      echo -showcase-screen ;;
    *) echo "error: unknown screen '$1' (home, library, news, friends, goodreads…)" >&2; exit 2 ;;
  esac
}

# The picker sheet inherits the launch appearance. Reopen it for each scheme.
needs_own_launch() {
  case "$1" in avatar-picker | premium-member | premium-member-store) return 0 ;; *) return 1 ;; esac
}

BATCH_DIR=""
SPECS=()
if [ "${1:-}" = "--batch" ]; then
  shift
  BATCH_DIR="${1:-}"
  [ -n "$BATCH_DIR" ] || usage
  shift
  while [ $# -gt 0 ] && [ "$1" != "--" ]; do
    SPECS+=("$1")
    shift
  done
  [ ${#SPECS[@]} -gt 0 ] || usage
  [ "${1:-}" = "--" ] && shift
  EXTRA_ARGS=("$@")
  for spec in "${SPECS[@]}"; do
    name="${spec%%[:@]*}"
    screen_flag "$name" >/dev/null || exit 2
  done
  case "$BATCH_DIR" in
    /*) ;;
    *) BATCH_DIR="$PWD/$BATCH_DIR" ;;
  esac
  SCREEN="batch of ${#SPECS[@]}"
else
  SCREEN="${1:-}"
  [ -n "$SCREEN" ] || usage
  shift
  APPEARANCE=""
  case "${1:-}" in
    light | dark) APPEARANCE="$1"; shift ;;
  esac
  OUT="${1:-}"
  [ -n "$OUT" ] || usage
  shift
  [ "${1:-}" = "--" ] && shift
  EXTRA_ARGS=("$@")
  SCREEN_FLAG=$(screen_flag "$SCREEN") || exit 2
  case "$OUT" in
    /*) ;;
    *) OUT="$PWD/$OUT" ;;
  esac
fi

cd "$(dirname "$0")/.."
# Where the build goes, its settings and the Mac's build slot: the same for every script.
. scripts/ios-lib.sh
ios_lib_init

DEVICE="${SHIORI_DEVICE:-TiPhone junior}"
BUNDLE_ID="com.polyforms.shiori.app"
SETTLE="${SETTLE:-5}"
DERIVED_DATA="$IOS_DERIVED_DATA"
APP="$DERIVED_DATA/Build/Products/Debug-iphoneos/Shiori.app"
COVERS_ON_DEVICE="Library/Caches/showcase-covers"

step() {
  printf '==> %s\n' "$1" >&2
}

elapsed() {
  printf '    %ss\n' "$(($(date +%s) - $1))" >&2
}

# --- The lock -----------------------------------------------------------------

LOCK="$MAIN_CHECKOUT/build/ios-device.lock"
mkdir -p "$MAIN_CHECKOUT/build" "$WORKTREE/build"
waited=0
until mkdir "$LOCK" 2>/dev/null; do
  owner_pid=$(sed -n 's/^pid=//p' "$LOCK/owner" 2>/dev/null || true)
  # A lock with no owner file for half a minute was left by a run that died
  # between the mkdir and the write: it would hold every other session forever.
  lock_age=$(($(date +%s) - $(stat -f %m "$LOCK" 2>/dev/null || date +%s)))
  if { [ -n "$owner_pid" ] && ! kill -0 "$owner_pid" 2>/dev/null; } \
    || { [ -z "$owner_pid" ] && [ "$lock_age" -gt 30 ]; }; then
    echo "    the lock's owner (${owner_pid:-none}) is gone: taking it over" >&2
    rm -rf "$LOCK"
    continue
  fi
  if [ "$waited" -eq 0 ]; then
    echo "    the iPhone is in use, waiting:" >&2
    sed 's/^/      /' "$LOCK/owner" >&2 2>/dev/null || true
  fi
  if [ "$waited" -ge 900 ]; then
    echo "error: the iPhone has been busy for 15 minutes; see $LOCK/owner" >&2
    exit 1
  fi
  sleep 5
  waited=$((waited + 5))
done
printf 'pid=%s\nworktree=%s\nstarted=%s\nscreen=%s\n' \
  "$$" "$WORKTREE" "$(date '+%Y-%m-%d %H:%M:%S')" "$SCREEN" >"$LOCK/owner"
trap 'rm -rf "$LOCK"' EXIT

# --- The iPhone ---------------------------------------------------------------

step "Checking $DEVICE"
devices_json=$(mktemp)
xcrun devicectl list devices -q -j "$devices_json" >/dev/null
DEVICE_ID=$(bun -e '
  const { result } = JSON.parse(await Bun.file(process.argv[1]).text())
  const wanted = process.argv[2]
  const device = result.devices.find((d) => d.hardwareProperties.reality === "physical"
    && [d.deviceProperties.name, d.identifier, d.hardwareProperties.udid].includes(wanted))
  if (!device) { console.log(""); process.exit(0) }
  const state = device.connectionProperties.tunnelState
  const ready = device.connectionProperties.pairingState === "paired"
    && device.deviceProperties.developerModeStatus === "enabled"
  console.log(ready && state !== "unavailable" ? device.identifier : "")
' "$devices_json" "$DEVICE")
rm -f "$devices_json"
if [ -z "$DEVICE_ID" ]; then
  echo "error: $DEVICE is not seen, not paired or not in Developer Mode." >&2
  echo "       Plug it in by USB, unlock it, and answer \"Trust\" if it asks." >&2
  exit 1
fi

# --- Build and install --------------------------------------------------------

# Never a build behind origin/main on the phone: it would take back what main shipped.
scripts/require-current-main.sh

if [ "${SKIP_BUILD:-}" != 1 ]; then
  step "Building (Debug, generic iOS device)"
  t=$(date +%s)
  # scripts/ios-build.sh: the shared settings and compilation cache, the gitignored files and
  # the Apollo code of a slot, and the Mac's build slot, released the moment the build ends.
  if ! built=$(scripts/ios-build.sh device); then
    echo "$built" >&2
    exit 1
  fi
  APP=$(echo "$built" | tail -1)
  elapsed "$t"
fi
[ -d "$APP" ] || { echo "error: no build at $APP" >&2; exit 1; }
# A worktree without the gitignored Firebase config builds an app that dies at
# launch: never put that on the reader's phone.
if [ ! -f "$APP/GoogleService-Info.plist" ]; then
  echo "error: the build has no GoogleService-Info.plist (copy ios/Shiori/GoogleService-Info.plist" >&2
  echo "       from the main checkout, then build again); nothing installed." >&2
  exit 1
fi

# Installs only when the build on the phone is this one. The stamp is shared by
# every worktree: another session's install replaces it, and this run installs
# its own build again rather than capturing theirs.
stamp="$MAIN_CHECKOUT/build/ios-device.installed"
digest="$WORKTREE $(shasum -a 256 "$APP/Shiori" "$APP/Info.plist" | shasum -a 256 | cut -c1-16)"
if [ "$(cat "$stamp" 2>/dev/null)" != "$digest" ]; then
  step "Installing (keeps the account and its data)"
  t=$(date +%s)
  xcrun devicectl device install app -q --device "$DEVICE_ID" "$APP" >/dev/null
  echo "$digest" >"$stamp"
  elapsed "$t"
fi

# --- The covers ---------------------------------------------------------------

# The showcase reads its covers off disk; the iPhone gets its own copy once.
files_json=$(mktemp)
xcrun devicectl device info files -q --device "$DEVICE_ID" \
  --domain-type appDataContainer --domain-identifier "$BUNDLE_ID" \
  --subdirectory "$COVERS_ON_DEVICE" -j "$files_json" >/dev/null 2>&1 || true
# By name, not by count: another branch's covers may stand on the phone, and hide
# that this one's are missing.
on_mac=$(find docs/screenshots/covers -name '*.jpg' | wc -l | tr -d ' ')
missing=$(find docs/screenshots/covers -name '*.jpg' | bun -e '
  const names = (await Bun.stdin.text()).trim().split("\n")
  let held = []
  try {
    held = JSON.parse(await Bun.file(process.argv[1]).text()).result.files ?? []
  } catch {}
  const known = new Set(held.map((file) => file.relativePath ?? file.name))
  console.log(names.filter((name) => !known.has(name.replace("docs/screenshots/covers/", ""))).length)
' "$files_json")
rm -f "$files_json"
if [ "$missing" -gt 0 ]; then
  step "Copying the showcase covers ($on_mac files, $missing missing)"
  t=$(date +%s)
  xcrun devicectl device copy to -q --device "$DEVICE_ID" \
    --domain-type appDataContainer --domain-identifier "$BUNDLE_ID" \
    --source docs/screenshots/covers/. --destination "$COVERS_ON_DEVICE" >/dev/null
  elapsed "$t"
fi

# --- Capture ------------------------------------------------------------------

lock_json=$(mktemp)
xcrun devicectl device info lockState -q --device "$DEVICE_ID" -j "$lock_json" >/dev/null
locked=$(bun -e '
  const { result } = JSON.parse(await Bun.file(process.argv[1]).text())
  console.log(result.passcodeRequired ? "yes" : "no")
' "$lock_json")
rm -f "$lock_json"
if [ "$locked" = yes ]; then
  echo "error: $DEVICE is locked. Unlock it (Face ID) and run again;" >&2
  echo "       Settings > Display & Brightness > Auto-Lock > Never keeps it so." >&2
  exit 1
fi

# Launches the showcase afresh (the reader's app, if open, is closed first) and
# remembers its pid, to close it again at the end.
pid=""
launch() {
  local launch_json
  launch_json=$(mktemp)
  xcrun devicectl device process launch -q --device "$DEVICE_ID" --terminate-existing \
    -j "$launch_json" "$BUNDLE_ID" -- -showcase "$@" ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"} >/dev/null
  pid=$(bun -e '
    const { result } = JSON.parse(await Bun.file(process.argv[1]).text())
    console.log(result.process?.processIdentifier ?? "")
  ' "$launch_json")
  rm -f "$launch_json"
}

capture() {
  xcrun devicectl device capture screenshot -q --device "$DEVICE_ID" --destination "$1" >/dev/null
}

# The showcase leaves the screen; the reader's own app is back on the next opening.
close_showcase() {
  [ -n "$pid" ] && xcrun devicectl device process terminate -q --device "$DEVICE_ID" --pid "$pid" >/dev/null 2>&1 || true
}

if [ -z "$BATCH_DIR" ]; then
  step "Opening $SCREEN${APPEARANCE:+ ($APPEARANCE)} from the showcase"
  t=$(date +%s)
  args=("$SCREEN_FLAG" "$SCREEN")
  [ -n "$APPEARANCE" ] && args+=(-showcase-appearance "$APPEARANCE")
  launch "${args[@]}"
  sleep "$SETTLE"
  mkdir -p "$(dirname "$OUT")"
  capture "$OUT"
  elapsed "$t"
  close_showcase
  echo "$OUT"
  exit 0
fi

# --- Batch: one launch, a link per screen -------------------------------------

mkdir -p "$BATCH_DIR"
SETTLE_NEXT="${SETTLE_NEXT:-1}"
scratch=$(mktemp -d)
trap 'rm -rf "$LOCK" "$scratch"' EXIT
t_all=$(date +%s)
launched=""
for spec in "${SPECS[@]}"; do
  name="${spec%%[:@]*}"
  appearance=""
  anchor=""
  case "$spec" in *:*) appearance="${spec#*:}"; appearance="${appearance%%@*}" ;; esac
  case "$spec" in *@*) anchor="${spec#*@}"; anchor="${anchor%%:*}" ;; esac
  out="$BATCH_DIR/$name${appearance:+-$appearance}${anchor:+-$anchor}.png"
  step "$name${appearance:+ ($appearance)}${anchor:+ @$anchor}"
  t=$(date +%s)
  if [ -z "$launched" ] || needs_own_launch "$name" || [ "$launched" = own ]; then
    args=("$(screen_flag "$name")" "$name")
    [ -n "$appearance" ] && args+=(-showcase-appearance "$appearance")
    [ -n "$anchor" ] && args+=(-showcase-anchor "$anchor")
    launch "${args[@]}"
    if needs_own_launch "$name"; then launched=own; else launched=yes; fi
    sleep 2
  else
    xcrun devicectl device process launch -q --device "$DEVICE_ID" \
      --payload-url "shiori://showcase?screen=$name&appearance=$appearance&anchor=$anchor" \
      "$BUNDLE_ID" >/dev/null
    sleep "$SETTLE_NEXT"
  fi
  # Settled once two captures in a row agree: covers and transitions are in.
  capture "$scratch/a.png"
  for _ in 1 2 3 4 5 6 7 8; do
    capture "$scratch/b.png"
    cmp -s "$scratch/a.png" "$scratch/b.png" && break
    mv "$scratch/b.png" "$scratch/a.png"
  done
  mv "$scratch/b.png" "$out" 2>/dev/null || mv "$scratch/a.png" "$out"
  elapsed "$t"
  echo "$out"
done
close_showcase
printf '==> %s screens in %ss\n' "${#SPECS[@]}" "$(($(date +%s) - t_all))" >&2
