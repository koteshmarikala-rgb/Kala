#!/bin/bash
# Opens the app on a running virtual phone, looks around as a visitor, and takes pictures. Fails if the app crashes.
set -u
apk=$1 out=$2 id=com.koteshmarikala.kala
mkdir -p "$out"
# People install a new version over the one they have, so do the same here. It fails if Android would ask them to uninstall first.
if curl -sfL -o /tmp/before.apk https://github.com/koteshmarikala-rgb/kala/releases/download/app-test/kala.apk && adb install /tmp/before.apk; then echo "The version before this one is on the phone."; else echo "There's no version before this one to try."; fi
adb install -r "$apk" || exit 1
adb shell dumpsys package $id | grep -m1 versionCode
adb logcat -c
shot() { adb exec-out screencap -p > "$out/android-$1.png"; }
# Taps the middle of whatever carries these words.
tap() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null
  read -r x y < <(python3 - "$1" <<'P'
import re, sys
s = open('/tmp/ui.xml', encoding='utf8').read()
for n in sorted(re.findall(r'<node [^>]*>', s), key=lambda n: 'EditText' not in n): # A field rather than the words above it.
    if f'text="{sys.argv[1]}"' in n or f'content-desc="{sys.argv[1]}"' in n:
        a, b, c, d = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups()); print((a + c) // 2, (b + d) // 2); break
P
)
  [ -n "${x:-}" ] && adb shell input tap "$x" "$y" || { echo "Couldn't find: $1"; missing=1; }
}
missing=0
adb shell am start -W -n $id/.MainActivity; sleep 15; shot 1-welcome
tap "Join or sign in"; sleep 8; shot 2-signin
# The button only shows when Google sign-in works for real, and it opens Google in the phone's browser.
tap "Continue with Google"; sleep 12; shot 2b-google; adb shell dumpsys activity activities | grep -m1 -E "ResumedActivity"
adb shell am start -W -n $id/.MainActivity; sleep 4; tap "Use my email"; sleep 2; tap "Email"; sleep 3; adb shell input text "someone@example"; sleep 2; shot 2c-email
adb shell am start -W -a android.intent.action.VIEW -d "kala://theatres" $id; sleep 6; shot 3-theatres
adb shell input swipe 500 1500 500 1100; sleep 1; shot 3b-scrolled
adb shell am start -W -a android.intent.action.VIEW -d "kala://watch" $id; sleep 6; shot 4-watch
adb shell am start -W -a android.intent.action.VIEW -d "kala://signin?error_code=otp_expired" $id; sleep 2; shot 5-expired-link
adb logcat -d > /tmp/log.txt; grep -E "ReactNativeJS|FATAL|AndroidRuntime" /tmp/log.txt | tail -60 | tee "$out/android-log.txt"
if grep -q "FATAL EXCEPTION" /tmp/log.txt || [ -z "$(adb shell pidof $id)" ] || [ $missing = 1 ]; then echo "The app didn't hold up."; exit 1; fi
