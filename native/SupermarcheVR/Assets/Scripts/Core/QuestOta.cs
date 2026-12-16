// ---------------------------------------------------------------------------
//  Supermarché VR — mise à jour OTA sur Quest (Android).
//  Télécharge l'APK publié dans la release GitHub, vérifie son SHA-256 puis
//  ouvre l'installateur Android via le plugin Java QuestOta.aar.
//  L'utilisateur doit confirmer l'installation (règle Android obligatoire).
// ---------------------------------------------------------------------------
using System;
using System.Collections;
using System.IO;
using System.Security.Cryptography;
using UnityEngine;
using UnityEngine.Networking;

namespace SupermarcheVR
{
    public static class QuestOta
    {
        public const string ApkFileName = "update.apk";
        public const string PartFileName = "update.apk.part";

        public static string ApkPath => Path.Combine(Application.persistentDataPath, ApkFileName);
        public static string PartPath => Path.Combine(Application.persistentDataPath, PartFileName);

        public static IEnumerator DownloadAndInstallRoutine(
            string url,
            string expectedSha256,
            Action<float> onProgress,
            Action<string> onStatus,
            Action<bool, string> onDone)
        {
            if (string.IsNullOrWhiteSpace(url))
            {
                onDone?.Invoke(false, "URL de l'APK absente de version.json.");
                yield break;
            }

            try
            {
                if (File.Exists(PartPath)) File.Delete(PartPath);
                if (File.Exists(ApkPath)) File.Delete(ApkPath);
            }
            catch (Exception e)
            {
                Debug.LogWarning("[QuestOta] Nettoyage impossible : " + e.Message);
            }

            using (var request = UnityWebRequest.Get(url))
            {
                request.downloadHandler = new DownloadHandlerFile(PartPath);
                onStatus?.Invoke("Téléchargement de la mise à jour…");
                var operation = request.SendWebRequest();
                while (!operation.isDone)
                {
                    onProgress?.Invoke(Mathf.Clamp01(request.downloadProgress));
                    yield return null;
                }
                onProgress?.Invoke(1f);

                if (request.result != UnityWebRequest.Result.Success)
                {
                    TryDelete(PartPath);
                    onDone?.Invoke(false, "Téléchargement impossible : " + request.error);
                    yield break;
                }
            }

            if (!string.IsNullOrWhiteSpace(expectedSha256))
            {
                onStatus?.Invoke("Vérification de l'intégrité…");
                string actual = ComputeSha256(PartPath);
                if (!string.Equals(actual, expectedSha256.Trim(), StringComparison.OrdinalIgnoreCase))
                {
                    TryDelete(PartPath);
                    onDone?.Invoke(false, "SHA-256 invalide pour l'APK téléchargé.");
                    yield break;
                }
            }

            try
            {
                if (File.Exists(ApkPath)) File.Delete(ApkPath);
                File.Move(PartPath, ApkPath);
            }
            catch (Exception e)
            {
                TryDelete(PartPath);
                onDone?.Invoke(false, "Installation impossible : " + e.Message);
                yield break;
            }

            onStatus?.Invoke("Ouverture de l'installateur Android…");
            bool started = InstallDownloaded();
            onDone?.Invoke(started, started
                ? "Confirmez l'installation dans la fenêtre Android."
                : "Impossible d'ouvrir l'installateur Android.");
        }

        public static bool InstallDownloaded()
        {
            if (!File.Exists(ApkPath))
            {
                Debug.LogWarning("[QuestOta] APK introuvable : " + ApkPath);
                return false;
            }
#if UNITY_ANDROID && !UNITY_EDITOR
            try
            {
                using (var unityPlayer = new AndroidJavaClass("com.unity3d.player.UnityPlayer"))
                using (var activity = unityPlayer.GetStatic<AndroidJavaObject>("currentActivity"))
                using (var plugin = new AndroidJavaClass("com.ixarx.supermarchevr.QuestOta"))
                {
                    plugin.CallStatic("installApk", activity, ApkPath);
                }
                return true;
            }
            catch (Exception e)
            {
                Debug.LogWarning("[QuestOta] Échec de l'installateur Android : " + e);
                return false;
            }
#else
            Debug.LogWarning("[QuestOta] Installation APK disponible uniquement sur Android/Quest.");
            return false;
#endif
        }

        private static string ComputeSha256(string filePath)
        {
            using (var stream = File.OpenRead(filePath))
            using (var sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(stream);
                var sb = new System.Text.StringBuilder(hash.Length * 2);
                for (int i = 0; i < hash.Length; i++) sb.Append(hash[i].ToString("x2"));
                return sb.ToString();
            }
        }

        private static void TryDelete(string path)
        {
            try { if (File.Exists(path)) File.Delete(path); } catch (Exception) { }
        }
    }
}
