#!/bin/bash
# Opens the app on a virtual iPhone and takes a picture. Fails if the app isn't running afterwards.
set -eu
app=$1 out=$2 id=com.koteshmarikala.kala
mkdir -p "$out"
phone=$(xcrun simctl list devices available -j | python3 -c "import json,sys; print(next(d['udid'] for v in json.load(sys.stdin)['devices'].values() for d in v if d['name'].startswith('iPhone')))")
xcrun simctl boot "$phone"; xcrun simctl bootstatus "$phone" -b >/dev/null
xcrun simctl install "$phone" "$app"
xcrun simctl launch "$phone" $id; sleep 25
xcrun simctl io "$phone" screenshot "$out/ios-1-welcome.png"
xcrun simctl spawn "$phone" launchctl list | grep -q "$id" || { echo "The app didn't stay open."; exit 1; }
