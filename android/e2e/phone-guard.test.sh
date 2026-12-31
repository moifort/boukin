#!/bin/bash
# Host-side exercise of the phone script using fake Android services, without adb or a phone.
set -euo pipefail
script=$(cd "$(dirname "$0")" && pwd)/phone-guard.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
export PATH="$tmp:$PATH"
mkdir defaults
printf '0.5\n' >defaults/window_animation_scale
printf '1.5\n' >defaults/transition_animation_scale
# Animator scale is deliberately absent. Restoration must delete it.
printf '3\n' >defaults/stay_on_while_plugged_in
printf '2\n' >defaults/user_rotation
printf '1\n' >defaults/accelerometer_rotation
printf '0\n' >defaults/zen_mode
cp -r defaults actual

cat >settings <<'SH'
#!/bin/sh
case "$1" in
  get) cat "actual/$3" 2>/dev/null || echo null ;;
  put)
    if [ "$3" = transition_animation_scale ] && [ -f refuse ]; then exit 1; fi
    echo "$4" >"actual/$3" ;;
  delete) rm -f "actual/$3" ;;
esac
SH
cat >cmd <<'SH'
#!/bin/sh
case "$*" in
  'notification set_dnd none') echo 2 >actual/zen_mode ;;
  'notification set_dnd off') echo 0 >actual/zen_mode ;;
  'statusbar send-disable-flag none') rm -f actual/hidden ;;
  'statusbar send-disable-flag '*) touch actual/hidden ;;
esac
SH
cat >svc <<'SH'
#!/bin/sh
if [ "$1" = power ]; then echo 2 >actual/stay_on_while_plugged_in; fi
SH
printf '#!/bin/sh\n/bin/sleep 0.02\n' >sleep
chmod +x settings cmd svc sleep

sh "$script" normal 1 &
pid=$!
for i in {1..100}; do
  if grep -qx 'normal ready private' status 2>/dev/null; then break; fi
  sleep 1
done
grep -qx 'normal ready private' status
for key in animator_duration_scale transition_animation_scale window_animation_scale; do
  grep -qx 0 "actual/$key"
done
grep -qx 2 actual/zen_mode
[ -f actual/hidden ]
if sh "$script" concurrent 1; then exit 1; fi
touch normal.stop
wait "$pid"
grep -qx 'normal restored' status
diff -r defaults actual

# Lose the host. Expiry must work without any further commands from it.
sh "$script" expired 1
grep -qx 'expired restored' status
diff -r defaults actual

# Simulate a failed write halfway through startup and a failed restore. The next guard
# must recover the saved values before it can take its own snapshot.
touch refuse
if sh "$script" rejected 1; then exit 1; fi
grep -qx 'rejected failed' status
[ -s original ]
rm refuse
echo 0 >actual/window_animation_scale
touch retry.stop
sh "$script" retry 0
grep -qx 'retry restored' status
diff -r defaults actual

# No shell-created rule must replace the owner's priority-only setting.
echo 1 >defaults/zen_mode
echo 1 >actual/zen_mode
sh "$script" existing 1 &
pid=$!
for i in {1..100}; do
  if grep -qx 'existing ready plain' status 2>/dev/null; then break; fi
  sleep 1
done
grep -qx 'existing ready plain' status
# The shade is closed all the same: the owner's player is behind it.
[ -f actual/hidden ]
grep -qx 1 actual/zen_mode
touch existing.stop
wait "$pid"
grep -qx 'existing restored' status
diff -r defaults actual
