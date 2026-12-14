#!/usr/bin/env bash
# Builds GeoAI.apk on Ubuntu/Debian. Install the tools first:
#   sudo apt-get install default-jdk-headless aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
set -euo pipefail
cd "$(dirname "$0")"
JAR="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
KEYSTORE="${KEYSTORE:-geoai.keystore}"
PASS="${KEYSTORE_PASS:-geoai-local}"
rm -rf build && mkdir -p build/classes

javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d build/classes app/src/com/geoai/app/*.java
dalvik-exchange --dex --output=build/classes.dex build/classes
aapt package -f -M app/AndroidManifest.xml -S app/res -A app/assets -I "$JAR" -F build/unsigned.apk
(cd build && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 build/unsigned.apk build/aligned.apk

[ -f "$KEYSTORE" ] || keytool -genkeypair -keystore "$KEYSTORE" -storepass "$PASS" -keypass "$PASS" \
  -alias geoai -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Geo AI"
apksigner sign --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --ks "$KEYSTORE" --ks-pass "pass:$PASS" --out build/GeoAI.apk build/aligned.apk
apksigner verify build/GeoAI.apk
echo "Built build/GeoAI.apk"
