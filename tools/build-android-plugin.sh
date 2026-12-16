#!/usr/bin/env bash
# ---------------------------------------------------------------------------
#  Supermarché VR — construit le plugin Android QuestOta.aar (OTA APK Quest).
#  Requiert le module Android Build Support de Unity (android.jar + OpenJDK).
#  Sortie : native/SupermarcheVR/Assets/Plugins/Android/QuestOta.aar
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="$ROOT/native/android-plugin"
OUT_AAR="$ROOT/native/SupermarcheVR/Assets/Plugins/Android/QuestOta.aar"
UNITY_VERSION="${UNITY_VERSION:-6000.0.85f2}"

if [[ -z "${ANDROID_JAR:-}" ]]; then
  for base in "$HOME/Unity/Hub/Editor/$UNITY_VERSION/Editor/Data/PlaybackEngines/AndroidPlayer" \
              "/opt/unity/editors/$UNITY_VERSION/Editor/Data/PlaybackEngines/AndroidPlayer"; do
    if [[ -d "$base" ]]; then
      ANDROID_JAR="$(find "$base" -path '*/platforms/android-*/android.jar' | sort | tail -n 1)"
      if [[ -z "${JAVAC:-}" && -x "$base/OpenJDK/bin/javac" ]]; then
        JAVAC="$base/OpenJDK/bin/javac"
        JAR="$base/OpenJDK/bin/jar"
      fi
      break
    fi
  done
fi
JAVAC="${JAVAC:-javac}"
JAR="${JAR:-jar}"
if [[ -z "${ANDROID_JAR:-}" || ! -f "$ANDROID_JAR" ]]; then
  echo "✗ android.jar introuvable (définir ANDROID_JAR=/chemin/android.jar)" >&2
  exit 1
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/supermarchevr-aar.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/classes" "$WORK/aar"
"$JAVAC" -source 1.8 -target 1.8 -Xlint:-options -classpath "$ANDROID_JAR" -d "$WORK/classes" \
  "$SRC_DIR/OtaFileProvider.java" "$SRC_DIR/QuestOta.java"
"$JAR" cf "$WORK/aar/classes.jar" -C "$WORK/classes" .
cp "$SRC_DIR/AndroidManifest.xml" "$WORK/aar/AndroidManifest.xml"
mkdir -p "$(dirname "$OUT_AAR")"
rm -f "$OUT_AAR"
(cd "$WORK/aar" && zip -q -r "$OUT_AAR" AndroidManifest.xml classes.jar)
echo "✓ $OUT_AAR"
