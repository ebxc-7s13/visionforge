# VisionForge Android · 0.2.0-alpha.1

This alpha installs alongside the older APK as **VisionForge 0.2**. Export your previous settings before switching. You can now choose a system-exposed camera using **USB / webcam**, try **Motion** without a model, and draw a rectangular entry/exit zone. Animals, Electronics and Bags filter the existing AI labels. Direct network URLs are unsupported. See the [camera guide](https://github.com/ebxc-7s13/visionforge/blob/main/docs/cameras.md).

Download VisionForge-0.2.0-alpha.1.apk from this release on Android 10 or later. Keep Android System WebView and Chrome updated. Open the APK and approve installation for your chosen source only if you trust the file. The accompanying SHA-256 file checks the exact download. This is a sideloaded alpha, outside Google Play.

Tap **Load & start** on Demo with an internet connection. Google hosts the model weights. The app checks the digest and caches each downloaded model locally. Try Rear camera and grant camera access only when needed. Choose **Open file** to process local media. Use CSV or Save JSON to save via the system dialog. Closing the camera releases the stream. No account, audio recording or cloud inference. Use Android Settings → Apps → VisionForge → Storage to erase all local data.

The APK embeds the React app, demo and WASM runtime in a local HTTPS-origin WebView. WebGL2 and a modern Chromium engine are required. Camera behavior varies by hardware. This release uses a one-build signing key, discarded after CI. Future versions need a separate installation. Export settings and logs before uninstalling. No automatic updates. Speed estimates require a fixed camera and calibration. Detector labels can be wrong. No safety or enforcement use.

On iPhone, open https://ebxc-7s13.github.io/visionforge/ in Safari and use Share → Add to Home Screen. This is a web app. iOS device testing is pending.

## Build from source

Use Linux, JDK 17, Node 24 and the Android SDK with platform 35 and build-tools 35.0.0. Set ANDROID_HOME. Run npm ci, npm run build and bash android/build.sh. Set VF_KEYSTORE and VF_PASSWORD for a persistent private key with alias visionforge. Otherwise the script uses a temporary key. Never commit keys or passwords. For tests use TEST_APK=1 bash android/build.sh followed by bash android/smoke.sh on an isolated KVM runner with Android SDK emulator tools. The companion instrumentation APK stays out of the release.
