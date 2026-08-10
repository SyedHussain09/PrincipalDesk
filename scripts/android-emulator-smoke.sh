#!/usr/bin/env bash

set -euo pipefail

release_dir="${1:?Android release directory is required.}"
evidence_dir="${2:?Android evidence directory is required.}"
apk="$(find "$release_dir" -type f -name '*.apk' -print -quit)"

test -s "$apk"

# A hosted emulator can report boot completion before its package/settings
# services are ready. Wait for a stable shell so transient ADB reconnects do not
# prevent the actual signed-APK install and launch assertions from running.
adb wait-for-device
boot_ready=false
for _ in {1..60}; do
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]] \
    && adb shell 'pm path android >/dev/null' >/dev/null 2>&1; then
    boot_ready=true
    break
  fi
  sleep 2
done

if [[ "$boot_ready" != "true" ]]; then
  echo "Android package service did not become ready." >&2
  exit 1
fi

install_ready=false
install_output=""
for _ in {1..3}; do
  if install_output="$(adb install --no-streaming -r "$apk" 2>&1)"; then
    printf '%s\n' "$install_output"
    install_ready=true
    break
  fi

  printf '%s\n' "$install_output" >&2
  if grep -q 'INSTALL_FAILED_' <<<"$install_output"; then
    break
  fi

  adb wait-for-device
  sleep 2
done

if [[ "$install_ready" != "true" ]]; then
  echo "The signed Android package could not be installed." >&2
  exit 1
fi

adb logcat -c

# Android's monkey command can return a non-zero shell status even after it
# successfully injects the requested launcher event. Treat the event evidence as
# the dispatch result, then keep the stricter PID, stability, and crash checks
# below as the actual app-health gate.
set +e
launch_output="$(
  adb shell monkey -p pk.principaldesk.app -c android.intent.category.LAUNCHER 1 2>&1
)"
launch_status=$?
set -e
printf '%s\n' "$launch_output"

if ! grep -Eq 'Events injected: [1-9][0-9]*' <<<"$launch_output"; then
  echo "Android did not inject the PrincipalDesk launcher event (status $launch_status)." >&2
  exit 1
fi

pid=""
for _ in {1..30}; do
  pid="$(adb shell pidof pk.principaldesk.app 2>/dev/null | tr -d '\r' | awk '{print $1}')"
  if [[ -n "$pid" ]]; then
    break
  fi
  sleep 1
done
test -n "$pid"

sleep 5
stable_pid="$(adb shell pidof pk.principaldesk.app 2>/dev/null | tr -d '\r' | awk '{print $1}')"
if [[ "$stable_pid" != "$pid" ]]; then
  echo "PrincipalDesk did not remain stable after launch." >&2
  exit 1
fi

adb exec-out screencap -p > "$evidence_dir/principaldesk-android-smoke.png"
adb logcat -d > "$evidence_dir/principaldesk-android-logcat.txt"

if grep -E 'FATAL EXCEPTION|Process: pk\.principaldesk\.app.*has died' \
  "$evidence_dir/principaldesk-android-logcat.txt"; then
  exit 1
fi
