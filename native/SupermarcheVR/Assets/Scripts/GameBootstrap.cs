// ---------------------------------------------------------------------------
//  Supermarché VR — point d'entrée de la scène Main (phase 0 : socle).
//  Charge /shared, la sauvegarde et les réglages, vérifie version.json,
//  affiche un panneau de diagnostic et expose l'hébergement/rejoindre UGS.
//  La scène de jeu XR complète remplace ce bootstrap en phase 1.
// ---------------------------------------------------------------------------
using System.Collections;
using UnityEngine;
using UnityEngine.Rendering;

namespace SupermarcheVR
{
    [DisallowMultipleComponent]
    public class GameBootstrap : MonoBehaviour
    {
        private const float AutoSaveInterval = 60f;
        private const float UpdateCheckTimeout = 8f;

        private MultiplayerManager multiplayer;
        private GameSaveData saveData;
        private UpdateCheckResult updateResult;
        private string sharedStatus = "Chargement des données partagées…";
        private string saveStatus = "";
        private string joinInput = "";
        private string settingsStatus = "";
        private bool ready;
        private bool isDownloadingUpdate;
        private float updateDownloadProgress;
        private string updateDownloadStatus = "";
        private float autosaveTimer;
        private GUIStyle wrapStyle;

        public MultiplayerManager Multiplayer => multiplayer;
        public GameSaveData SaveData => saveData;
        public UpdateCheckResult UpdateResult => updateResult;

        private void Awake()
        {
            Application.runInBackground = true;
            multiplayer = GetComponent<MultiplayerManager>();
            if (multiplayer == null)
                multiplayer = gameObject.AddComponent<MultiplayerManager>();
        }

        private IEnumerator Start()
        {
            yield return SharedData.LoadRoutine();

            if (SharedData.IsLoaded)
            {
                sharedStatus = string.Format(
                    "Données partagées OK : {0} produits, {1} recettes, {2} meubles, journée {3:0} s.",
                    SharedData.Items.products.Count,
                    SharedData.Recipes.recipes.Count,
                    SharedData.Items.furniture.Count,
                    SharedData.Tuning.tuning.daySeconds);
            }
            else
            {
                sharedStatus = "ERREUR données partagées : " + SharedData.LastError;
            }

            SettingsStore.Load();
            settingsStatus = "Réglages chargés (volume " + Mathf.RoundToInt(SettingsStore.Current.masterVolume * 100f) + " %).";

            string saveError;
            saveData = SaveSystem.Load(SaveSystem.AutoSaveSlot, out saveError);
            if (saveData == null)
            {
                saveData = GameSaveData.CreateDefault();
                saveStatus = string.IsNullOrEmpty(saveError)
                    ? "Nouvelle partie créée (aucune sauvegarde)."
                    : saveError + " — nouvelle partie créée.";
            }
            else
            {
                saveStatus = string.IsNullOrEmpty(saveError)
                    ? "Sauvegarde chargée : jour " + saveData.day + ", " + saveData.money.ToString("0.00") + " $."
                    : saveError;
            }

            EnsureEnvironment();

            StartCoroutine(UpdateChecker.CheckRoutine(
                UpdateChecker.DefaultVersionUrl,
                result => updateResult = result,
                UpdateCheckTimeout));

            ready = true;
        }

        private void Update()
        {
            if (!ready) return;
            autosaveTimer += Time.unscaledDeltaTime;
            if (autosaveTimer >= AutoSaveInterval)
            {
                autosaveTimer = 0f;
                SaveNow();
            }
        }

        private void OnApplicationPause(bool paused)
        {
            if (paused) SaveNow();
        }

        private void OnApplicationQuit()
        {
            SaveNow();
        }

        private void OnApplicationFocus(bool hasFocus)
        {
            if (!hasFocus) SaveNow();
        }

        public void SaveNow()
        {
            if (saveData == null) return;
            string error;
            if (SaveSystem.TrySave(SaveSystem.AutoSaveSlot, saveData, out error))
                saveStatus = "Sauvegardé (jour " + saveData.day + ", " + saveData.money.ToString("0.00") + " $).";
            else
                saveStatus = error;
        }

        private void StartQuestUpdate(VersionAsset asset)
        {
            if (isDownloadingUpdate || asset == null || string.IsNullOrEmpty(asset.url)) return;
            isDownloadingUpdate = true;
            updateDownloadProgress = 0f;
            updateDownloadStatus = "Préparation du téléchargement…";
            StartCoroutine(QuestOta.DownloadAndInstallRoutine(
                asset.url,
                asset.sha256,
                progress => updateDownloadProgress = progress,
                status => updateDownloadStatus = status,
                (ok, message) =>
                {
                    isDownloadingUpdate = false;
                    updateDownloadStatus = message;
                }));
        }

        private async void HostClicked()
        {
            if (multiplayer.IsBusy) return;
            string code = await multiplayer.HostAsync();
            if (!string.IsNullOrEmpty(code))
                Debug.Log("[Multiplayer] Salon hébergé, code : " + code);
        }

        private async void JoinClicked()
        {
            if (multiplayer.IsBusy) return;
            await multiplayer.JoinAsync(joinInput);
        }

        private void EnsureEnvironment()
        {
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.62f, 0.66f, 0.72f);

            float roomWidth = 18f;
            float roomDepth = 24f;
            float centerX = 0f;
            float centerZ = 0f;
            Vector3 spawn = new Vector3(0.4f, 1.7f, 10.1f);

            if (SharedData.IsLoaded && SharedData.Tuning != null)
            {
                var room = SharedData.Tuning.room;
                roomWidth = room.maxX - room.minX;
                roomDepth = room.maxZ - room.minZ;
                centerX = (room.minX + room.maxX) * 0.5f;
                centerZ = (room.minZ + room.maxZ) * 0.5f;
                spawn = new Vector3(SharedData.Tuning.playerSpawn.x, 1.7f, SharedData.Tuning.playerSpawn.z);
            }

            if (Camera.main == null)
            {
                var camGo = new GameObject("Main Camera");
                camGo.tag = "MainCamera";
                var cam = camGo.AddComponent<Camera>();
                cam.transform.position = spawn;
                cam.transform.rotation = Quaternion.Euler(0f, 180f, 0f);
                cam.clearFlags = CameraClearFlags.Skybox;
                camGo.AddComponent<AudioListener>();
            }

            if (UnityEngine.Object.FindFirstObjectByType<Light>() == null)
            {
                var lightGo = new GameObject("Directional Light");
                var light = lightGo.AddComponent<Light>();
                light.type = LightType.Directional;
                light.intensity = 1.1f;
                light.color = new Color(1f, 0.96f, 0.88f);
                light.shadows = LightShadows.Soft;
                lightGo.transform.rotation = Quaternion.Euler(48f, -35f, 0f);
            }

            if (GameObject.Find("Phase0Ground") == null)
            {
                var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
                ground.name = "Phase0Ground";
                ground.transform.position = new Vector3(centerX, 0f, centerZ);
                ground.transform.localScale = new Vector3(roomWidth / 10f, 1f, roomDepth / 10f);
                var renderer = ground.GetComponent<Renderer>();
                if (renderer != null)
                {
                    renderer.material.color = new Color(0.55f, 0.57f, 0.6f);
                }
            }
        }

        private void OnGUI()
        {
            if (wrapStyle == null)
            {
                wrapStyle = new GUIStyle(GUI.skin.label) { wordWrap = true };
            }

            GUILayout.BeginArea(new Rect(16f, 16f, Mathf.Min(560f, Screen.width - 32f), Mathf.Min(Screen.height - 32f, 620f)), GUI.skin.box);
            GUILayout.BeginVertical();

            GUILayout.Label("SUPERMARCHÉ VR — socle natif " + UpdateChecker.CurrentVersion, GUI.skin.box);
            GUILayout.Label(sharedStatus, wrapStyle);
            GUILayout.Label(saveStatus, wrapStyle);
            GUILayout.Label(settingsStatus, wrapStyle);

            string updateText;
            if (updateResult == null)
            {
                updateText = "Vérification des mises à jour…";
            }
            else if (!updateResult.succeeded)
            {
                updateText = "Mise à jour non vérifiée (hors-ligne ?) : " + updateResult.error;
            }
            else if (updateResult.updateAvailable)
            {
                updateText = "MISE À JOUR DISPONIBLE : v" + updateResult.remoteVersion + " (actuelle : v" + updateResult.currentVersion + ").";
            }
            else
            {
                updateText = "À jour : v" + updateResult.currentVersion + " (dernière : v" + updateResult.remoteVersion + ").";
            }
            GUILayout.Label(updateText, wrapStyle);

            if (updateResult != null && updateResult.succeeded && updateResult.updateAvailable)
            {
                var asset = updateResult.PlatformAsset;
                if (Application.platform == RuntimePlatform.Android)
                {
                    bool canDownload = asset != null && !string.IsNullOrEmpty(asset.url) && !isDownloadingUpdate;
                    GUI.enabled = canDownload;
                    if (GUILayout.Button(isDownloadingUpdate
                        ? "Téléchargement en cours… " + Mathf.RoundToInt(updateDownloadProgress * 100f) + " %"
                        : "Télécharger et installer la mise à jour"))
                    {
                        StartQuestUpdate(asset);
                    }
                    GUI.enabled = true;
                    if (asset == null || string.IsNullOrEmpty(asset.url))
                        GUILayout.Label("Aucun APK publié pour cette version.", wrapStyle);
                    if (!string.IsNullOrEmpty(updateDownloadStatus))
                        GUILayout.Label(updateDownloadStatus, wrapStyle);
                }
                else
                {
                    GUILayout.Label("Relancez le lanceur Supermarché VR pour installer la mise à jour automatiquement.", wrapStyle);
                    if (GUILayout.Button("Ouvrir la page des releases"))
                    {
                        Application.OpenURL("https://github.com/IXARX-nice/supermarkevr/releases/latest");
                    }
                }
            }

            GUILayout.Space(8f);
            GUILayout.Label("MULTIJOUEUR (UGS Lobby + Relay + Netcode)", GUI.skin.box);
            GUILayout.Label(multiplayer.Status, wrapStyle);
            if (!string.IsNullOrEmpty(multiplayer.LastError))
                GUILayout.Label("Erreur : " + multiplayer.LastError, wrapStyle);

            if (!string.IsNullOrEmpty(multiplayer.CurrentInviteCode))
            {
                GUILayout.Label("Code d'invitation : " + multiplayer.CurrentInviteCode, GUI.skin.box);
                if (GUILayout.Button("Copier le code"))
                {
                    GUIUtility.systemCopyBuffer = multiplayer.CurrentInviteCode;
                }
            }

            using (new GUILayout.HorizontalScope())
            {
                GUI.enabled = !multiplayer.IsBusy && !multiplayer.IsListening;
                if (GUILayout.Button("Héberger une partie"))
                {
                    HostClicked();
                }
                GUI.enabled = !multiplayer.IsBusy && !multiplayer.IsListening;
                joinInput = GUILayout.TextField(joinInput, 10, GUILayout.Width(130f));
                if (GUILayout.Button("Rejoindre"))
                {
                    JoinClicked();
                }
                GUI.enabled = true;
            }

            if (multiplayer.IsListening)
            {
                if (GUILayout.Button("Quitter la partie"))
                {
                    multiplayer.Leave();
                }
            }

            GUILayout.Space(8f);
            if (GUILayout.Button("Sauvegarder maintenant"))
            {
                SaveNow();
            }

            GUILayout.EndVertical();
            GUILayout.EndArea();
        }
    }
}
