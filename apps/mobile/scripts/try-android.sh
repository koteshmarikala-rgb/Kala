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
# Keeps the virtual phone's own "isn't responding" messages off the screen. What KALA does wrong is still found in the log below.
adb shell settings put global hide_error_dialogs 1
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
adb shell am start -W -n $id/.MainActivity; sleep 15
# The virtual phone's own home screen sometimes stops responding while it starts up, and says so on top of KALA. That message is put away, but never one about KALA.
for i in 1 2 3; do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null
  grep -qE "text=\"[^\"]*isn.{1,6}t responding" /tmp/ui.xml && ! grep -qE "text=\"KALA isn" /tmp/ui.xml || break
  echo "Another app on the virtual phone isn't responding:"; grep -oE 'text="[^"]*responding[^"]*"' /tmp/ui.xml; tap "Close app"; sleep 5
done
shot 1-welcome
tap "Join or sign in"; sleep 8; shot 2-signin
# The button only shows when Google sign-in works for real, and it opens Google in the phone's browser.
tap "Continue with Google"; sleep 12; shot 2b-google; adb shell dumpsys activity activities | grep -m1 -E "ResumedActivity"
adb shell am start -W -n $id/.MainActivity; sleep 4; tap "Use my email"; sleep 2; tap "Email"; sleep 3; adb shell input text "someone@example"; sleep 2; shot 2c-email
adb shell am start -W -a android.intent.action.VIEW -d "kala://theatres" $id; sleep 6; shot 3-theatres
# A small pop-up opens over the page, and the back button closes only that.
tap "What’s this? Theatres"; sleep 2; shot 3c-popup
adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null; grep -qF 'Got it' /tmp/ui.xml || { echo "The pop-up didn't open"; missing=1; }
adb shell input keyevent 4; sleep 2; tap "Find a theatre"; sleep 1; adb shell input keyevent 4; sleep 1
adb shell input swipe 500 1500 500 1100; sleep 1; shot 3b-scrolled
adb shell am start -W -a android.intent.action.VIEW -d "kala://watch" $id; sleep 6; shot 4-watch
adb shell am start -W -a android.intent.action.VIEW -d "kala://signin?error_code=otp_expired" $id; sleep 2; shot 5-expired-link
# The opening picture, and the icon among the phone's other apps.
adb shell am force-stop $id; adb shell am start -n $id/.MainActivity >/dev/null; for i in 1 2 3; do shot 8-opening-$i; done
adb shell input keyevent 3; sleep 3; adb shell input swipe 540 1900 540 500 200; sleep 3; shot 8-icon
# Many people set larger letters on their phone.
adb shell settings put system font_scale 1.3; adb shell am force-stop $id; adb shell am start -W -n $id/.MainActivity; sleep 12; shot 7-large-welcome
adb shell am start -W -a android.intent.action.VIEW -d "kala://theatres" $id; sleep 6; shot 7-large-theatres
adb shell am start -W -a android.intent.action.VIEW -d "kala://signin" $id; sleep 4; shot 7-large-signin
adb shell settings put system font_scale 1.0; sleep 2
# So far so good: enough for someone to try this version, even if a video below fails.
[ $missing = 0 ] && [ -n "$(adb shell pidof $id)" ] && ! adb logcat -d | grep -q "FATAL EXCEPTION" && touch app-opened
# Shares a video the way a member does: from the phone's gallery, through the app. The app itself is squeezed when it's built, so a test of the video part alone isn't enough.
say() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null; grep -qF "$1" /tmp/ui.xml; }
video() { # $1: the file, $2: a name for the pictures
  adb shell am force-stop $id; adb shell "rm -f /sdcard/Movies/*.mp4"; adb push "$1" "/sdcard/Movies/$2.mp4" >/dev/null
  adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null; sleep 3
  adb shell am start -W -a android.intent.action.VIEW -d "kala://share" $id >/dev/null; sleep 10
  local before=$missing; missing=0; tap "Photo or video"; if [ $missing = 1 ]; then shot "6-$2"; echo "$2: NOT tried"; return; fi; missing=$before
  sleep 6; shot "6-$2-gallery"
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null
  read -r x y < <(python3 -c "
import re
for n in re.findall(r'<node [^>]*>', open('/tmp/ui.xml', encoding='utf8').read()):
    if re.search(r'content-desc=\"(Video|Media|Photo) (taken|item)?', n) :
        a, b, c, d = map(int, re.search(r'bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n).groups()); print((a + c) // 2, (b + d) // 2); break")
  [ -n "${x:-}" ] && adb shell input tap "$x" "$y" || { echo "No video in the gallery:"; grep -o 'content-desc="[^"]*"' /tmp/ui.xml | sort -u | head -40; }
  local end=$((SECONDS + 300)); while [ $SECONDS -lt $end ]; do sleep 3; if say "Choose something else"; then shot "6-$2"; echo "$2: ready to share"; return; fi; if say "be opened. It may" || say "still too large"; then break; fi; done
  shot "6-$2"; echo "$2: NOT ready to share"; missing=1
}
here=$(cd "$(dirname "$0")/.." && pwd)
video "$here/modules/kala-video/android/src/androidTest/assets/large.mp4" h264
video "$here/modules/kala-video/android/src/androidTest/assets/hevc.mp4" hevc
# No phone can read this kind (4:4:4 colour), so it has to go as it is.
video "$here/modules/kala-video/android/src/androidTest/assets/unusual.mp4" unusual
# A trailer from a video editor: three quarters of a minute, upright, and just under the largest size. It is made here because it is too large to keep.
[ -f /tmp/trailer.mp4 ] && video /tmp/trailer.mp4 trailer
adb logcat -d | grep "KALA media\|KalaVideo" | cut -c1-300 | tail -40
adb logcat -d > /tmp/log.txt; grep -E "ReactNativeJS|FATAL|AndroidRuntime" /tmp/log.txt | tail -60 | tee "$out/android-log.txt"
if grep -q "FATAL EXCEPTION\|ANR in $id" /tmp/log.txt || [ -z "$(adb shell pidof $id)" ] || [ $missing = 1 ]; then echo "The app didn't hold up."; exit 1; fi
