#!/usr/bin/env bash

set -euo pipefail

release_dir="${1:?Android release directory is required.}"
evidence_dir="${2:?Android evidence directory is required.}"
apk="$(find "$release_dir" -type f -name '*.apk' -print -quit)"

test -s "$apk"
adb install "$apk"
adb logcat -c
adb shell monkey -p pk.principaldesk.app -c android.intent.category.LAUNCHER 1
sleep 12

pid="$(adb shell pidof pk.principaldesk.app | tr -d '\r')"
test -n "$pid"

adb exec-out screencap -p > "$evidence_dir/principaldesk-android-smoke.png"
adb logcat -d > "$evidence_dir/principaldesk-android-logcat.txt"

if grep -E 'FATAL EXCEPTION|Process: pk\.principaldesk\.app.*has died' \
  "$evidence_dir/principaldesk-android-logcat.txt"; then
  exit 1
fi
