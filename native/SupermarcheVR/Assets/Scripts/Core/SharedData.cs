// ---------------------------------------------------------------------------
//  Supermarché VR — données partagées (/shared/tuning.json, items.json,
//  recipes.json). Une seule source de vérité pour l'équilibrage natif.
//  Les copies dans StreamingAssets/shared sont synchronisées par
//  tools/extract-shared.mjs.
// ---------------------------------------------------------------------------
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace SupermarcheVR
{
    [Serializable]
    public class TuningData
    {
        public int schemaVersion;
        public string source;
        public Tuning tuning;
        public RoomDef room;
        public DoorDef door;
        public CityDef city;
        public PlayerSpawnDef playerSpawn;
        public CounterDef counter;
        public ShelfDef shelf;
        public LabDef lab;
        public PointDef delivery;
        public QueueDef queue;
        public WaypointsDef waypoints;
        public List<ShelfSlotDef> shelfSlots = new List<ShelfSlotDef>();
        public float shelfApproach;
        public CustomersDef customers;
    }

    [Serializable]
    public class Tuning
    {
        public float startMoney;
        public float rent;
        public float shelfCost;
        public int orderSize;
        public float deliveryTime;
        public float daySeconds;
        public float openHour;
        public float closeHour;
        public float spawnMin;
        public float spawnMax;
        public int maxCustomers;
        public float thiefChance;
        public float thiefSpeed;
        public float customerSpeed;
        public float patience;
        public float priceFairness;
        public float scannerZ;
        public float scannerStun;
        public float buildStep;
        public float shelfRefund;
        public float ragdollSpeed;
        public float ragdollCooldown;
        public float securityBonus;
        public float scanRange;
        public float punchRange;
        public float stockRange;
        public float physicsStep;
        public float crateMass;
        public float playerForce;
        public float labCost;
        public float promoBoost;
        public float repStart;
        public float tipWindow;
        public float gorillaContactY;
        public float gorillaReach;
        public float gorillaPush;
        public float gorillaCoast;
        public float gorillaMaxSpeed;
        public float gorillaDrag;
        public float gorillaDeadZone;
        public float gorillaClimbPush;
        public float gorillaClimbMargin;
        public float gorillaClimbMax;
        public float gorillaJumpSpeed;
        public float gorillaJumpBoost;
        public float gorillaJumpCooldown;
        public float gorillaGravity;
        public float xrMoveSpeed;
        public float xrMoveDeadZone;
        public float punchMinSpeed;
    }

    [Serializable]
    public class RoomDef
    {
        public float minX;
        public float maxX;
        public float minZ;
        public float maxZ;
        public float height;
    }

    [Serializable]
    public class DoorDef
    {
        public float x;
        public float z;
        public float width;
        public float height;
    }

    [Serializable]
    public class CityDef
    {
        public float minX;
        public float maxX;
        public float walkMinX;
        public float walkMaxX;
        public float minZ;
        public float sidewalkZ;
        public float roadZ;
        public float spawnX;
        public float despawnX;
        public float doorRadius;
        public float outsidePace;
    }

    [Serializable]
    public class PlayerSpawnDef
    {
        public float x;
        public float z;
        public float yaw;
    }

    [Serializable]
    public class CounterDef
    {
        public float x;
        public float z;
        public float width;
        public float depth;
        public float height;
    }

    [Serializable]
    public class ShelfDef
    {
        public string id;
        public string name;
        public string kind;
        public string style;
        public string description;
        public float price;
        public float width;
        public float height;
        public float depth;
        public int capacity;
        public int tiers;
        public int cols;
        public float tagY;
    }

    [Serializable]
    public class PointDef
    {
        public float x;
        public float z;
    }

    [Serializable]
    public class LabDef
    {
        public float cost;
        public float minX;
        public float maxX;
        public float minZ;
        public float maxZ;
        public float height;
        public float doorZ;
        public float doorWidth;
        public PointDef station;
    }

    [Serializable]
    public class QueueDef
    {
        public float x;
        public float z;
        public float spacing;
    }

    [Serializable]
    public class WaypointsDef
    {
        public PointDef doorInside;
        public PointDef doorOutside;
        public PointDef aisle;
        public PointDef frontAisle;
    }

    [Serializable]
    public class ShelfSlotDef
    {
        public float x;
        public float z;
        public float rot;
    }

    [Serializable]
    public class CustomersDef
    {
        public List<CustomerProfileDef> profiles = new List<CustomerProfileDef>();
        public List<string> firstNames = new List<string>();
    }

    [Serializable]
    public class CustomerProfileDef
    {
        public string id;
        public string label;
        public float weight;
        public float scale;
        public float speed;
        public float patience;
        public float extra;
        public List<string> accessories = new List<string>();
    }

    [Serializable]
    public class ProductDef
    {
        public string id;
        public string name;
        public string @short;
        public float cost;
        public float price;
        public string color;
        public string dark;
        public bool house;
    }

    [Serializable]
    public class ShelfVariantsDef
    {
        public ShelfDef standard;
        public ShelfDef premium;
        public ShelfDef fresh;
    }

    [Serializable]
    public class FurnitureDef
    {
        public string id;
        public string name;
        public string kind;
        public string style;
        public string description;
        public float price;
        public float width;
        public float height;
        public float depth;
        public int capacity;
        public int tiers;
        public int cols;
        public float tagY;
        public string model;
        public bool solid;
    }

    [Serializable]
    public class ItemsData
    {
        public int schemaVersion;
        public string source;
        public List<ProductDef> products = new List<ProductDef>();
        public ShelfVariantsDef shelfVariants;
        public List<FurnitureDef> furniture = new List<FurnitureDef>();
    }

    [Serializable]
    public class RecipeDef
    {
        public string a;
        public string b;
        public string id;
        public string name;
        public string @short;
        public float cost;
        public float price;
        public string color;
        public string dark;
        public ProductDef product;
    }

    [Serializable]
    public class RecipesData
    {
        public int schemaVersion;
        public string source;
        public List<RecipeDef> recipes = new List<RecipeDef>();
    }

    /// <summary>
    /// Charge et expose les JSON partagés. Compatible PC/éditeur (lecture
    /// disque) et Android (StreamingAssets dans l'APK via UnityWebRequest).
    /// </summary>
    public static class SharedData
    {
        public static TuningData Tuning { get; private set; }
        public static ItemsData Items { get; private set; }
        public static RecipesData Recipes { get; private set; }
        public static string LastError { get; private set; }
        public static bool IsLoaded => Tuning != null && Items != null && Recipes != null;

        public static void Reset()
        {
            Tuning = null;
            Items = null;
            Recipes = null;
            LastError = null;
        }

        public static bool SetJson(string tuningJson, string itemsJson, string recipesJson)
        {
            Reset();
            try
            {
                var tuning = JsonUtility.FromJson<TuningData>(tuningJson);
                var items = JsonUtility.FromJson<ItemsData>(itemsJson);
                var recipes = JsonUtility.FromJson<RecipesData>(recipesJson);

                if (tuning == null || tuning.tuning == null || tuning.room == null)
                    throw new Exception("tuning.json incomplet (tuning/room manquant).");
                if (items == null || items.products == null || items.products.Count == 0)
                    throw new Exception("items.json incomplet (aucun produit).");
                if (recipes == null || recipes.recipes == null)
                    throw new Exception("recipes.json incomplet.");
                if (tuning.tuning.daySeconds <= 0f)
                    throw new Exception("tuning.daySeconds invalide.");

                Tuning = tuning;
                Items = items;
                Recipes = recipes;
                return true;
            }
            catch (Exception e)
            {
                LastError = e.Message;
                Debug.LogError("[SharedData] " + e.Message);
                Reset();
                LastError = e.Message;
                return false;
            }
        }

        public static IEnumerator LoadRoutine(Action<bool> onDone = null)
        {
            Reset();
            string tuningJson = null;
            string itemsJson = null;
            string recipesJson = null;

            yield return ReadStreamingText("tuning.json", t => tuningJson = t, e => LastError = e);
            if (LastError == null)
                yield return ReadStreamingText("items.json", t => itemsJson = t, e => LastError = e);
            if (LastError == null)
                yield return ReadStreamingText("recipes.json", t => recipesJson = t, e => LastError = e);

            bool ok = LastError == null && SetJson(tuningJson, itemsJson, recipesJson);
            if (!ok && string.IsNullOrEmpty(LastError))
                LastError = "Données partagées invalides.";
            onDone?.Invoke(ok);
        }

        private static IEnumerator ReadStreamingText(string fileName, Action<string> onSuccess, Action<string> onError)
        {
            string path = Path.Combine(Application.streamingAssetsPath, "shared", fileName);

#if UNITY_ANDROID && !UNITY_EDITOR
            using (var request = UnityWebRequest.Get(path))
            {
                yield return request.SendWebRequest();
                if (request.result != UnityWebRequest.Result.Success)
                {
                    onError($"Lecture impossible de {fileName} : {request.error}");
                }
                else
                {
                    onSuccess(request.downloadHandler.text);
                }
            }
#else
            try
            {
                if (!File.Exists(path))
                    onError($"Fichier introuvable : {path}");
                else
                    onSuccess(File.ReadAllText(path, Encoding.UTF8));
            }
            catch (Exception e)
            {
                onError($"Lecture impossible de {fileName} : {e.Message}");
            }
            yield break;
#endif
        }

        public static ProductDef FindProduct(string id)
        {
            if (Items == null || string.IsNullOrEmpty(id)) return null;
            for (int i = 0; i < Items.products.Count; i++)
                if (Items.products[i].id == id) return Items.products[i];
            return null;
        }

        public static RecipeDef FindRecipeById(string id)
        {
            if (Recipes == null || string.IsNullOrEmpty(id)) return null;
            for (int i = 0; i < Recipes.recipes.Count; i++)
                if (Recipes.recipes[i].id == id) return Recipes.recipes[i];
            return null;
        }

        public static RecipeDef FindRecipeByPair(string first, string second)
        {
            if (Recipes == null) return null;
            for (int i = 0; i < Recipes.recipes.Count; i++)
            {
                var r = Recipes.recipes[i];
                if ((r.a == first && r.b == second) || (r.a == second && r.b == first))
                    return r;
            }
            return null;
        }
    }
}
