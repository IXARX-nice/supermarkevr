// ---------------------------------------------------------------------------
//  Supermarché VR — sauvegarde du magasin (JSON local, 3 emplacements,
//  autosave, export/import). Aucun cloud : les fichiers restent dans
//  Application.persistentDataPath/saves.
// ---------------------------------------------------------------------------
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEngine;

namespace SupermarcheVR
{
    [Serializable]
    public class PlacedFurnitureSave
    {
        public string furnitureId = "";
        public float x;
        public float z;
        public float rotY;
        public string[] slotProductIds = new string[0];
        public float[] slotPrices = new float[0];
        public string promoProductId = "";
    }

    [Serializable]
    public class DeliverySave
    {
        public string productId = "";
        public int quantity;
        public float remainingTime;
    }

    [Serializable]
    public class GameSaveData
    {
        public int schemaVersion = SaveSystem.CurrentSchemaVersion;
        public string savedAtUtc = "";
        public int day = 1;
        public float money = 200f;
        public float reputation = 3.2f;
        public float dayTime = 0f;
        public bool labUnlocked = false;
        public List<PlacedFurnitureSave> furniture = new List<PlacedFurnitureSave>();
        public List<DeliverySave> deliveries = new List<DeliverySave>();
        public List<string> discoveredRecipes = new List<string>();

        public static GameSaveData CreateDefault()
        {
            var save = new GameSaveData();
            if (SharedData.IsLoaded && SharedData.Tuning != null)
            {
                save.money = SharedData.Tuning.tuning.startMoney;
                save.reputation = SharedData.Tuning.tuning.repStart;
            }
            else
            {
                save.money = 200f;
                save.reputation = 3.2f;
            }
            save.day = 1;
            save.dayTime = 0f;
            save.schemaVersion = SaveSystem.CurrentSchemaVersion;
            return save;
        }

        public GameSaveData Clone()
        {
            return JsonUtility.FromJson<GameSaveData>(JsonUtility.ToJson(this));
        }
    }

    public class SaveSlotInfo
    {
        public int slot;
        public bool exists;
        public int day;
        public float money;
        public string savedAtUtc;
    }

    public static class SaveSystem
    {
        public const int CurrentSchemaVersion = 1;
        public const int SlotCount = 3;
        public const int AutoSaveSlot = 0;

        public static string SavesDirectory => Path.Combine(Application.persistentDataPath, "saves");

        public static string SlotPath(int slot)
        {
            if (slot < 0 || slot >= SlotCount)
                throw new ArgumentOutOfRangeException(nameof(slot), "Emplacement de sauvegarde invalide (0 à " + (SlotCount - 1) + ").");
            return Path.Combine(SavesDirectory, "slot" + slot + ".json");
        }

        public static bool Exists(int slot)
        {
            return File.Exists(SlotPath(slot));
        }

        public static bool TrySave(int slot, GameSaveData data, out string error)
        {
            error = null;
            if (data == null)
            {
                error = "Sauvegarde vide.";
                return false;
            }
            try
            {
                data.schemaVersion = CurrentSchemaVersion;
                data.savedAtUtc = DateTime.UtcNow.ToString("o");
                string json = JsonUtility.ToJson(data, true);
                WriteAtomic(SlotPath(slot), json);
                return true;
            }
            catch (Exception e)
            {
                error = "Échec de sauvegarde : " + e.Message;
                Debug.LogError("[SaveSystem] " + error);
                return false;
            }
        }

        public static GameSaveData Load(int slot, out string error)
        {
            error = null;
            string path = SlotPath(slot);
            if (!File.Exists(path))
                return null;
            try
            {
                string json = File.ReadAllText(path, Encoding.UTF8);
                var data = JsonUtility.FromJson<GameSaveData>(json);
                if (data == null)
                {
                    error = "Sauvegarde illisible.";
                    return null;
                }
                if (data.schemaVersion > CurrentSchemaVersion)
                {
                    error = "Sauvegarde d'une version plus récente (" + data.schemaVersion + ").";
                    return null;
                }
                Migrate(data);
                if (data.furniture == null) data.furniture = new List<PlacedFurnitureSave>();
                if (data.deliveries == null) data.deliveries = new List<DeliverySave>();
                if (data.discoveredRecipes == null) data.discoveredRecipes = new List<string>();
                return data;
            }
            catch (Exception e)
            {
                // Tentative de repli sur la copie de secours.
                string backup = path + ".bak";
                if (File.Exists(backup))
                {
                    try
                    {
                        var data = JsonUtility.FromJson<GameSaveData>(File.ReadAllText(backup, Encoding.UTF8));
                        if (data != null)
                        {
                            error = "Sauvegarde principale corrompue, copie de secours restaurée.";
                            return data;
                        }
                    }
                    catch (Exception)
                    {
                        // Ignoré : l'erreur d'origine est plus utile.
                    }
                }
                error = "Échec de chargement : " + e.Message;
                Debug.LogError("[SaveSystem] " + error);
                return null;
            }
        }

        public static bool Delete(int slot, out string error)
        {
            error = null;
            try
            {
                string path = SlotPath(slot);
                if (File.Exists(path)) File.Delete(path);
                if (File.Exists(path + ".bak")) File.Delete(path + ".bak");
                return true;
            }
            catch (Exception e)
            {
                error = "Échec de suppression : " + e.Message;
                return false;
            }
        }

        public static SaveSlotInfo[] ListSlots()
        {
            var result = new SaveSlotInfo[SlotCount];
            for (int i = 0; i < SlotCount; i++)
            {
                var info = new SaveSlotInfo { slot = i, exists = Exists(i) };
                if (info.exists)
                {
                    string err;
                    var data = Load(i, out err);
                    if (data != null)
                    {
                        info.day = data.day;
                        info.money = data.money;
                        info.savedAtUtc = data.savedAtUtc;
                    }
                    else
                    {
                        info.exists = false;
                    }
                }
                result[i] = info;
            }
            return result;
        }

        public static bool Export(GameSaveData data, string filePath, out string error)
        {
            error = null;
            if (data == null)
            {
                error = "Sauvegarde vide.";
                return false;
            }
            try
            {
                string dir = Path.GetDirectoryName(filePath);
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                File.WriteAllText(filePath, JsonUtility.ToJson(data, true), Encoding.UTF8);
                return true;
            }
            catch (Exception e)
            {
                error = "Échec d'export : " + e.Message;
                return false;
            }
        }

        public static GameSaveData Import(string filePath, out string error)
        {
            error = null;
            try
            {
                if (!File.Exists(filePath))
                {
                    error = "Fichier introuvable : " + filePath;
                    return null;
                }
                var data = JsonUtility.FromJson<GameSaveData>(File.ReadAllText(filePath, Encoding.UTF8));
                if (data == null)
                {
                    error = "Fichier de sauvegarde invalide.";
                    return null;
                }
                if (data.schemaVersion > CurrentSchemaVersion)
                {
                    error = "Sauvegarde trop récente (schéma " + data.schemaVersion + ").";
                    return null;
                }
                Migrate(data);
                return data;
            }
            catch (Exception e)
            {
                error = "Échec d'import : " + e.Message;
                return null;
            }
        }

        private static void Migrate(GameSaveData data)
        {
            // Schéma v1 : aucune migration nécessaire. Les versions futures
            // ajouteront ici les conversions v1 -> v2 -> ...
            if (data.schemaVersion < 1) data.schemaVersion = 1;
        }

        private static void WriteAtomic(string targetPath, string content)
        {
            string dir = Path.GetDirectoryName(targetPath);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            string tempPath = targetPath + ".tmp";
            File.WriteAllText(tempPath, content, Encoding.UTF8);
            string backupPath = targetPath + ".bak";
            if (File.Exists(targetPath))
            {
                File.Copy(targetPath, backupPath, true);
                File.Delete(targetPath);
            }
            File.Move(tempPath, targetPath);
        }
    }
}
