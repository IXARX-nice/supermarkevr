// ---------------------------------------------------------------------------
//  Supermarché VR — builds automatisés (Windows PC VR et APK Quest unique).
//  Utilisé en local et en CI :
//    Unity -batchmode -nographics -quit -projectPath native/SupermarcheVR \
//      -executeMethod SupermarcheVR.EditorTools.BuildTools.BuildWindows
//  Variables d'environnement optionnelles :
//    SUPERMARCHEVR_VERSION             version produit (défaut 0.1.0)
//    SUPERMARCHEVR_BUILD_DIR           dossier de sortie (défaut ./build)
//    ANDROID_KEYSTORE_PATH             chemin absolu du keystore
//    ANDROID_KEYSTORE_PASS             mot de passe du keystore
//    ANDROID_KEYALIAS_NAME             alias (défaut supermarchevr)
//    ANDROID_KEYALIAS_PASS             mot de passe de l'alias
// ---------------------------------------------------------------------------
#if UNITY_EDITOR
using System;
using System.IO;
using System.Reflection;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace SupermarcheVR.EditorTools
{
    public static class BuildTools
    {
        private const string WindowsExeName = "SupermarcheVR.exe";
        private const string QuestApkName = "SupermarcheVR-Quest.apk";

        public static string Version => GetEnv("SUPERMARCHEVR_VERSION", "0.1.0");
        public static string BuildDir
        {
            get
            {
                string dir = GetEnv("SUPERMARCHEVR_BUILD_DIR", "");
                if (string.IsNullOrEmpty(dir))
                    dir = Path.Combine(Path.GetDirectoryName(GetProjectPath()), "build");
                return Path.GetFullPath(dir);
            }
        }

        private static string GetProjectPath()
        {
            return Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
        }

        private static string GetEnv(string name, string fallback)
        {
            string value = Environment.GetEnvironmentVariable(name);
            return string.IsNullOrEmpty(value) ? fallback : value;
        }

        [MenuItem("Supermarché VR/Build Windows (PC VR)")]
        public static void BuildWindows()
        {
            PrepareProject();
            EnsureOpenXRSettings();
            string outDir = Path.Combine(BuildDir, "windows");
            Directory.CreateDirectory(outDir);
            string location = Path.Combine(outDir, WindowsExeName);
            ConfigurePlayerSettings(BuildTarget.StandaloneWindows64);

            var options = new BuildPlayerOptions
            {
                scenes = new[] { ProjectSetup.ScenePath },
                locationPathName = location,
                target = BuildTarget.StandaloneWindows64,
                options = BuildOptions.None
            };
            RunBuild(options, "Windows");
        }

        [MenuItem("Supermarché VR/Build Quest (APK unique)")]
        public static void BuildQuest()
        {
            PrepareProject();
            string outDir = Path.Combine(BuildDir, "quest");
            Directory.CreateDirectory(outDir);
            string location = Path.Combine(outDir, QuestApkName);

            ConfigureAndroidSettings();
            ConfigurePlayerSettings(BuildTarget.Android);

            var options = new BuildPlayerOptions
            {
                scenes = new[] { ProjectSetup.ScenePath },
                locationPathName = location,
                target = BuildTarget.Android,
                options = BuildOptions.None
            };
            RunBuild(options, "Quest");
        }

        public static void BuildAll()
        {
            BuildWindows();
            BuildQuest();
        }

        public static void PrepareProject()
        {
            Directory.CreateDirectory(Path.Combine(Application.dataPath, "Scenes"));
            if (!File.Exists(ProjectSetup.ScenePath))
            {
                ProjectSetup.SetupProject();
            }
            else
            {
                ProjectSetup.EnsureBuildSettings();
            }
            EnsureOpenXRSettings();
            ConfigurePlayerSettings(EditorUserBuildSettings.activeBuildTarget);
            AssetDatabase.SaveAssets();
        }

        // OpenXR échoue au premier build batch si son asset de réglages
        // (Assets/XR/Settings/OpenXR Package Settings.asset) n'est pas encore
        // enregistré dans EditorBuildSettings. On l'initialise par réflexion
        // (classe interne du package OpenXR) avant chaque build.
        private static void EnsureOpenXRSettings()
        {
            try
            {
                Type settingsType = null;
                foreach (var assembly in AppDomain.CurrentDomain.GetAssemblies())
                {
                    settingsType = assembly.GetType("UnityEditor.XR.OpenXR.OpenXRPackageSettings");
                    if (settingsType != null) break;
                }
                if (settingsType == null)
                {
                    Debug.LogWarning("[BuildTools] Type OpenXRPackageSettings introuvable (package OpenXR absent ?).");
                    return;
                }
                var method = settingsType.GetMethod("GetOrCreateInstance",
                    BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static);
                if (method != null)
                {
                    method.Invoke(null, null);
                    AssetDatabase.SaveAssets();
                    Debug.Log("[BuildTools] Réglages OpenXR initialisés/enregistrés.");
                }
            }
            catch (Exception e)
            {
                Debug.LogWarning("[BuildTools] Initialisation OpenXR impossible : " + e.Message);
            }
        }

        private static void ConfigurePlayerSettings(BuildTarget target)
        {
            string version = Version;
            PlayerSettings.companyName = "IXARX";
            PlayerSettings.productName = "Supermarche VR";
            PlayerSettings.bundleVersion = version;
            PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Standalone, "com.ixarx.supermarchevr");
            PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, "com.ixarx.supermarchevr");

            // PC Windows (Mono, pas de dépendance externe pour la phase 0).
            if (target == BuildTarget.StandaloneWindows64)
            {
                PlayerSettings.SetScriptingBackend(BuildTargetGroup.Standalone, ScriptingImplementation.Mono2x);
                EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Standalone, BuildTarget.StandaloneWindows64);
            }

            PlayerSettings.Android.bundleVersionCode = ComputeVersionCode(version);
            PlayerSettings.Android.forceInternetPermission = true;
            PlayerSettings.Android.forceSDCardPermission = false;
            EditorUserBuildSettings.buildAppBundle = false;

            PlayerSettings.colorSpace = ColorSpace.Gamma;
        }

        private static void ConfigureAndroidSettings()
        {
            EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel29;
            PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevelAuto;
            PlayerSettings.Android.androidIsGame = true;

            string keystorePath = ResolveKeystorePath();
            if (!string.IsNullOrEmpty(keystorePath) && File.Exists(keystorePath))
            {
                PlayerSettings.Android.useCustomKeystore = true;
                PlayerSettings.Android.keystoreName = keystorePath;
                PlayerSettings.Android.keystorePass = GetEnv("ANDROID_KEYSTORE_PASS", "");
                PlayerSettings.Android.keyaliasName = GetEnv("ANDROID_KEYALIAS_NAME", "supermarchevr");
                PlayerSettings.Android.keyaliasPass = GetEnv("ANDROID_KEYALIAS_PASS", "");
                Debug.Log("[BuildTools] Keystore Android configuré : " + keystorePath);
            }
            else
            {
                PlayerSettings.Android.useCustomKeystore = false;
                Debug.LogWarning("[BuildTools] Aucun keystore fourni (ANDROID_KEYSTORE_PATH / ANDROID_KEYSTORE_NAME) : Unity utilisera le keystore de débogage.");
            }
        }

        // Résout le keystore Android :
        //   - ANDROID_KEYSTORE_PATH : chemin absolu (usage local) ;
        //   - ANDROID_KEYSTORE_NAME : nom relatif au projet (convention GameCI,
        //     ex. user.keystore placé à la racine du projet Unity).
        private static string ResolveKeystorePath()
        {
            string path = Environment.GetEnvironmentVariable("ANDROID_KEYSTORE_PATH");
            if (!string.IsNullOrEmpty(path)) return path;

            string name = Environment.GetEnvironmentVariable("ANDROID_KEYSTORE_NAME");
            if (string.IsNullOrEmpty(name)) return "";
            if (Path.IsPathRooted(name)) return name;
            return Path.Combine(GetProjectPath(), name);
        }

        private static int ComputeVersionCode(string version)
        {
            string[] parts = version.Split('.', '-');
            int major = 0, minor = 0, patch = 0;
            if (parts.Length > 0) int.TryParse(parts[0], out major);
            if (parts.Length > 1) int.TryParse(parts[1], out minor);
            if (parts.Length > 2) int.TryParse(parts[2], out patch);
            return Math.Max(1, major * 10000 + minor * 100 + patch);
        }

        private static void RunBuild(BuildPlayerOptions options, string label)
        {
            Debug.Log("[BuildTools] Démarrage du build " + label + " vers " + options.locationPathName);
            BuildReport report = BuildPipeline.BuildPlayer(options);
            BuildSummary summary = report.summary;
            Debug.Log("[BuildTools] Build " + label + " : " + summary.result +
                      " (" + summary.totalSize + " octets, " + summary.totalTime + ")");
            if (summary.result != BuildResult.Succeeded)
            {
                if (Application.isBatchMode) EditorApplication.Exit(1);
                throw new Exception("Échec du build " + label + " : " + summary.result);
            }
        }
    }
}
#endif
