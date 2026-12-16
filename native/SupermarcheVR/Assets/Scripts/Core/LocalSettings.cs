// ---------------------------------------------------------------------------
//  Supermarché VR — réglages locaux (JSON dans persistentDataPath).
//  Aucune donnée réseau, aucun compte.
// ---------------------------------------------------------------------------
using System;
using System.IO;
using System.Text;
using UnityEngine;

namespace SupermarcheVR
{
    [Serializable]
    public class LocalSettingsData
    {
        public int schemaVersion = 1;
        public float masterVolume = 0.8f;
        public bool masterMuted = false;
        public float mouseSensitivity = 1f;
        public bool invertY = false;
        public bool headBob = true;
        public int fpsLimit = 60;
        public float renderScale = 1f;
        public bool adaptiveQuality = true;
        public string shadowQuality = "medium";
        public bool dominantHandLeft = false;
        public bool snapTurn = false;
        public string language = "fr";
    }

    public static class SettingsStore
    {
        public static LocalSettingsData Current { get; private set; } = new LocalSettingsData();

        public static string FilePath => Path.Combine(Application.persistentDataPath, "settings.json");

        public static void Load()
        {
            try
            {
                if (File.Exists(FilePath))
                {
                    var loaded = JsonUtility.FromJson<LocalSettingsData>(File.ReadAllText(FilePath, Encoding.UTF8));
                    if (loaded != null)
                    {
                        Current = loaded;
                        Normalize(Current);
                        return;
                    }
                }
            }
            catch (Exception e)
            {
                Debug.LogWarning("[SettingsStore] Lecture impossible, valeurs par défaut : " + e.Message);
            }
            Current = new LocalSettingsData();
        }

        public static bool Save(out string error)
        {
            error = null;
            try
            {
                Normalize(Current);
                string dir = Path.GetDirectoryName(FilePath);
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                string temp = FilePath + ".tmp";
                File.WriteAllText(temp, JsonUtility.ToJson(Current, true), Encoding.UTF8);
                if (File.Exists(FilePath)) File.Delete(FilePath);
                File.Move(temp, FilePath);
                return true;
            }
            catch (Exception e)
            {
                error = "Échec d'enregistrement des réglages : " + e.Message;
                Debug.LogWarning("[SettingsStore] " + error);
                return false;
            }
        }

        public static void ResetToDefaults()
        {
            Current = new LocalSettingsData();
        }

        private static void Normalize(LocalSettingsData s)
        {
            if (s.schemaVersion < 1) s.schemaVersion = 1;
            s.masterVolume = Mathf.Clamp01(s.masterVolume);
            s.mouseSensitivity = Mathf.Clamp(s.mouseSensitivity, 0.1f, 4f);
            s.renderScale = Mathf.Clamp(s.renderScale, 0.5f, 1f);
            if (s.fpsLimit != 0) s.fpsLimit = Mathf.Clamp(s.fpsLimit, 30, 144);
            if (string.IsNullOrEmpty(s.shadowQuality)) s.shadowQuality = "medium";
            if (string.IsNullOrEmpty(s.language)) s.language = "fr";
        }
    }
}
