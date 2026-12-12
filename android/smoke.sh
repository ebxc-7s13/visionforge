#!/usr/bin/env bash
set -eu
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
export ANDROID_USER_HOME="$HOME/.android"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
image='system-images;android-35;google_apis;x86_64'
sdkmanager "$image" "emulator" >/dev/null
echo no | avdmanager create avd -f -n vision -k "$image" -d pixel_5
if [[ ! -f "$ANDROID_AVD_HOME/vision.ini" ]]; then
  ini=$(find "$HOME" /tmp -name vision.ini -print -quit 2>/dev/null || true)
  test -n "$ini"
  export ANDROID_AVD_HOME="$(dirname "$ini")"
fi
emulator -list-avds
emulator -avd vision -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader -memory 3072 -cores 2 > /tmp/emu.log 2>&1 &
pid=$!
trap 'tail -25 /tmp/emu.log; kill "$pid" || true' EXIT
for i in {1..120}; do
  kill -0 "$pid"
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then break; fi
  sleep 2
done
adb shell input keyevent 82
adb install VisionForge-0.2.0-alpha.1.apk
adb install smoke.apk
adb shell am instrument -w io.github.ebxc.visionforge.smoke/io.github.ebxc.visionforge.alpha020.Smoke | tee /tmp/test.log
adb logcat -d -s chromium AndroidRuntime | tail -40
grep -q VISION_INFERENCE_PASS /tmp/test.log
