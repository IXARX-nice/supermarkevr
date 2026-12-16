// ---------------------------------------------------------------------------
//  Supermarché VR — vérification des mises à jour au démarrage.
//  Lit version.json hébergé sur GitHub Pages (même dépôt que le legacy web).
//  La phase 0 vérifie et signale ; le téléchargement/application (bootstrapper
//  Windows + PackageInstaller Quest) est branché en phase 5.
// ---------------------------------------------------------------------------
using System;
using System.Collections;
using UnityEngine;
using UnityEngine.Networking;

namespace SupermarcheVR
{
    [Serializable]
    public class VersionAsset
    {
        public string file;
        public string url;
        public string sha256;
        public long size;
    }

    [Serializable]
    public class NativeAssets
    {
        public VersionAsset windows;
        public VersionAsset quest;
    }

    [Serializable]
    public class NativeVersionInfo
    {
        public string version;
        public int protocol;
        public string released;
        public NativeAssets assets;
    }

    [Serializable]
    public class WebVersionInfo
    {
        public string version;
        public bool frozen;
    }

    [Serializable]
    public class VersionManifest
    {
        public int schemaVersion;
        public NativeVersionInfo native;
        public WebVersionInfo web;
    }

    public class UpdateCheckResult
    {
        public bool succeeded;
        public bool updateAvailable;
        public string currentVersion = "";
        public string remoteVersion = "";
        public string error = "";
        public VersionManifest manifest;

        public VersionAsset PlatformAsset
        {
            get
            {
                if (manifest == null || manifest.native == null || manifest.native.assets == null)
                    return null;
#if UNITY_ANDROID && !UNITY_EDITOR
                return manifest.native.assets.quest;
#else
                return manifest.native.assets.windows;
#endif
            }
        }
    }

    public struct SemanticVersion : IComparable<SemanticVersion>
    {
        public int major;
        public int minor;
        public int patch;
        public string prerelease;

        public static bool TryParse(string text, out SemanticVersion version)
        {
            version = default(SemanticVersion);
            if (string.IsNullOrWhiteSpace(text)) return false;
            string s = text.Trim();
            if (s.StartsWith("v", StringComparison.OrdinalIgnoreCase)) s = s.Substring(1);
            string pre = "";
            int dash = s.IndexOf('-');
            if (dash >= 0)
            {
                pre = s.Substring(dash + 1);
                s = s.Substring(0, dash);
            }
            string[] parts = s.Split('.');
            if (parts.Length < 2 || parts.Length > 3) return false;
            int a, b;
            if (!int.TryParse(parts[0], out a) || !int.TryParse(parts[1], out b)) return false;
            int c = 0;
            if (parts.Length == 3 && !int.TryParse(parts[2], out c)) return false;
            version.major = a;
            version.minor = b;
            version.patch = c;
            version.prerelease = pre;
            return a >= 0 && b >= 0 && c >= 0;
        }

        public int CompareTo(SemanticVersion other)
        {
            int cmp = major.CompareTo(other.major);
            if (cmp != 0) return cmp;
            cmp = minor.CompareTo(other.minor);
            if (cmp != 0) return cmp;
            cmp = patch.CompareTo(other.patch);
            if (cmp != 0) return cmp;
            bool selfPre = !string.IsNullOrEmpty(prerelease);
            bool otherPre = !string.IsNullOrEmpty(other.prerelease);
            if (selfPre != otherPre) return selfPre ? -1 : 1;
            if (!selfPre) return 0;
            return string.CompareOrdinal(prerelease, other.prerelease);
        }

        public override string ToString()
        {
            string s = major + "." + minor + "." + patch;
            return string.IsNullOrEmpty(prerelease) ? s : s + "-" + prerelease;
        }
    }

    public static class UpdateChecker
    {
        public const string DefaultVersionUrl = "https://ixarx-nice.github.io/supermarkevr/version.json";

        public static string CurrentVersion
        {
            get
            {
                string v = Application.version;
                return string.IsNullOrEmpty(v) ? "0.1.0" : v;
            }
        }

        public static IEnumerator CheckRoutine(string url, Action<UpdateCheckResult> onDone, float timeoutSeconds = 8f)
        {
            var result = new UpdateCheckResult { currentVersion = CurrentVersion };
            if (string.IsNullOrWhiteSpace(url))
            {
                result.error = "URL de version.json vide.";
                onDone?.Invoke(result);
                yield break;
            }

            string requestUrl = url + (url.Contains("?") ? "&" : "?") + "t=" + DateTime.UtcNow.Ticks;
            using (var request = UnityWebRequest.Get(requestUrl))
            {
                request.timeout = Mathf.Max(1, Mathf.RoundToInt(timeoutSeconds));
                yield return request.SendWebRequest();

                if (request.result != UnityWebRequest.Result.Success)
                {
                    result.error = "Vérification impossible : " + request.error;
                    onDone?.Invoke(result);
                    yield break;
                }

                try
                {
                    var manifest = JsonUtility.FromJson<VersionManifest>(request.downloadHandler.text);
                    if (manifest == null || manifest.native == null || string.IsNullOrWhiteSpace(manifest.native.version))
                    {
                        result.error = "version.json invalide.";
                        onDone?.Invoke(result);
                        yield break;
                    }

                    result.manifest = manifest;
                    result.remoteVersion = manifest.native.version;
                    SemanticVersion current, remote;
                    if (!SemanticVersion.TryParse(result.currentVersion, out current) ||
                        !SemanticVersion.TryParse(result.remoteVersion, out remote))
                    {
                        result.error = "Version illisible (" + result.currentVersion + " / " + result.remoteVersion + ").";
                        onDone?.Invoke(result);
                        yield break;
                    }

                    result.updateAvailable = remote.CompareTo(current) > 0;
                    result.succeeded = true;
                    onDone?.Invoke(result);
                }
                catch (Exception e)
                {
                    result.error = "Lecture de version.json impossible : " + e.Message;
                    onDone?.Invoke(result);
                }
            }
        }
    }
}
