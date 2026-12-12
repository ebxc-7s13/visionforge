#!/usr/bin/env bash
set -euo pipefail
: "${ANDROID_HOME:?Android SDK required}"
sdk="$ANDROID_HOME/platforms/android-35/android.jar"
export PATH="$ANDROID_HOME/build-tools/35.0.0:$PATH"
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
mkdir -p "$d/res/drawable-nodpi" "$d/classes"
cp public/512.png "$d/res/drawable-nodpi/icon.png"
aapt2 compile --dir "$d/res" -o "$d/resources.zip"
aapt2 link -I "$sdk" --manifest android/AndroidManifest.xml -A dist -o "$d/base.apk" "$d/resources.zip"
javac --release 8 -classpath "$sdk" -d "$d/classes" android/MainActivity.java
jar cf "$d/code.jar" -C "$d/classes" .
d8 --release --min-api 29 --lib "$sdk" --output "$d" "$d/code.jar"
(cd "$d"; zip -q base.apk classes.dex)
zipalign -f 4 "$d/base.apk" "$d/aligned.apk"
if [[ -z "${VF_KEYSTORE:-}" ]]; then
  VF_KEYSTORE="$d/alpha.p12"
  export VF_PASSWORD="$(openssl rand -hex 32)"
  keytool -genkeypair -keystore "$VF_KEYSTORE" -storepass:env VF_PASSWORD -keypass:env VF_PASSWORD -alias visionforge -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=VisionForge Android Alpha 020'
fi
apk=VisionForge-0.2.0-alpha.1.apk
apksigner sign --ks "$VF_KEYSTORE" --ks-pass env:VF_PASSWORD --ks-key-alias visionforge --out "$apk" "$d/aligned.apk"
apksigner verify --verbose --print-certs "$apk"
aapt dump badging "$apk" | head -n 10 || true
unzip -tq "$apk"
sha256sum "$apk" > "$apk.sha256"
if [[ "${TEST_APK:-}" == 1 ]]; then
  mkdir -p "$d/test/classes"
  cat > "$d/test/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="io.github.ebxc.visionforge.smoke">
<uses-sdk android:minSdkVersion="29" android:targetSdkVersion="35"/>
<application android:label="VisionForge test"/>
<instrumentation android:name="io.github.ebxc.visionforge.alpha020.Smoke" android:targetPackage="io.github.ebxc.visionforge.alpha020"/>
</manifest>
XML
  aapt2 link -I "$sdk" --manifest "$d/test/AndroidManifest.xml" -o "$d/test/test.apk"
  javac --release 8 -classpath "$sdk" -d "$d/test/classes" android/Smoke.java
  jar cf "$d/test/code.jar" -C "$d/test/classes" .
  d8 --min-api 29 --lib "$sdk" --output "$d/test" "$d/test/code.jar"
  (cd "$d/test"; zip -q test.apk classes.dex)
  zipalign -f 4 "$d/test/test.apk" "$d/test/aligned.apk"
  apksigner sign --ks "$VF_KEYSTORE" --ks-pass env:VF_PASSWORD --ks-key-alias visionforge --out smoke.apk "$d/test/aligned.apk"
fi
