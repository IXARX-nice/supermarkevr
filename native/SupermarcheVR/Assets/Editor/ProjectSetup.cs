// ---------------------------------------------------------------------------
//  Supermarché VR — configuration automatique du projet Unity (éditeur).
//  Crée la scène Main si absente, l'ajoute aux Build Settings et fournit un
//  menu pour resynchroniser /shared vers StreamingAssets.
// ---------------------------------------------------------------------------
#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace SupermarcheVR.EditorTools
{
    public static class ProjectSetup
    {
        public const string ScenePath = "Assets/Scenes/Main.unity";
        private const string SceneFolder = "Assets/Scenes";
        private const string SessionKey = "SupermarcheVR.AutoSetupDone";

        [InitializeOnLoadMethod]
        private static void AutoSetupOnLoad()
        {
            EditorApplication.delayCall += () =>
            {
                if (EditorApplication.isPlayingOrWillChangePlaymode) return;
                if (SessionState.GetBool(SessionKey, false)) return;
                SessionState.SetBool(SessionKey, true);

                if (!File.Exists(ScenePath))
                {
                    SetupProject();
                }
                else
                {
                    EnsureBuildSettings();
                }
            };
        }

        [MenuItem("Supermarché VR/Configurer le projet (scène Main)")]
        public static void SetupProject()
        {
            if (!File.Exists(ScenePath))
            {
                Directory.CreateDirectory(Path.Combine(Application.dataPath, "Scenes"));
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                var go = new GameObject("GameBootstrap");
                go.AddComponent<GameBootstrap>();
                if (!EditorSceneManager.SaveScene(scene, ScenePath))
                {
                    Debug.LogError("[Supermarché VR] Impossible d'enregistrer la scène " + ScenePath);
                    return;
                }
            }

            EnsureBuildSettings();
            PlayerSettings.companyName = "IXARX";
            PlayerSettings.productName = "Supermarche VR";
            PlayerSettings.bundleVersion = "0.1.0";
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("[Supermarché VR] Projet configuré : scène Main + Build Settings.");
        }

        public static void EnsureBuildSettings()
        {
            var current = EditorBuildSettings.scenes;
            bool found = false;
            if (current != null)
            {
                for (int i = 0; i < current.Length; i++)
                {
                    if (current[i] != null && current[i].path == ScenePath && current[i].enabled)
                    {
                        found = true;
                        break;
                    }
                }
            }
            if (!found)
            {
                EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            }
        }

        [MenuItem("Supermarché VR/Synchroniser /shared vers StreamingAssets")]
        public static void SyncSharedData()
        {
            string projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
            string sharedDir = Path.GetFullPath(Path.Combine(projectRoot, "..", "..", "shared"));
            string targetDir = Path.Combine(Application.dataPath, "StreamingAssets", "shared");
            if (!Directory.Exists(sharedDir))
            {
                Debug.LogError("[Supermarché VR] Dossier /shared introuvable : " + sharedDir);
                return;
            }
            Directory.CreateDirectory(targetDir);
            string[] files = { "tuning.json", "items.json", "recipes.json" };
            for (int i = 0; i < files.Length; i++)
            {
                string src = Path.Combine(sharedDir, files[i]);
                if (File.Exists(src))
                    File.Copy(src, Path.Combine(targetDir, files[i]), true);
                else
                    Debug.LogWarning("[Supermarché VR] Fichier absent : " + src);
            }
            AssetDatabase.Refresh();
            Debug.Log("[Supermarché VR] Données /shared synchronisées dans StreamingAssets/shared.");
        }
    }
}
#endif
