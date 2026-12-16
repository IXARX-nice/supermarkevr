# Supermarché VR — natif (PC VR Windows + Quest 2 / 3S / 3)

Portage natif **Unity 6 LTS** du jeu web (legacy figé en 1.4.1, toujours en
ligne sur GitHub Pages). Ce dossier contient le **socle phase 0** :
données partagées, sauvegarde, réglages locaux, vérification de version,
multijoueur UGS (Lobby + Relay + Netcode), lanceur Windows et CI.

> ✅ **État de compilation (2026-12-16)** : les builds ont été compilés en
> local et publiés dans la release GitHub **`native-v0.1.1`** :
> - **PC Windows** : `SupermarcheVR-Windows.zip` = lecteur `native/windows-player`
>   (WebView2) qui affiche **exactement le jeu web 1.4.1** (bundle `index.html`
>   embarqué à l'identique, hors-ligne, mêmes graphismes/contrôles/sauvegardes).
>   Le socle Unity reste dans le projet pour le portage VR natif (phase 1).
> - **Quest 2 / 3S / 3** : `SupermarcheVR-Quest.apk` (Unity 6 IL2CPP ARM64,
>   socle phase 0 + OTA) ;
> - `SupermarcheVR-Launcher.exe` et `version.json` (SHA-256).
> La mise à jour **OTA Windows** (lanceur) et **OTA Quest** (téléchargement APK
> + vérification SHA-256 + installateur Android) sont opérationnelles.
> Il reste à lier le projet UGS (Auth anonyme + Lobby + Relay) pour le
> multijoueur en ligne et à implémenter le gameplay XR (phase 1).

## Structure

```
shared/                        tuning.json, items.json, recipes.json (source de vérité)
tools/extract-shared.mjs       extrait /shared depuis index.html (legacy 1.4.1) + sync
tools/extract-textures.mjs     extrait PHOTO_TEX (6 JPEG Poly Haven CC0)
tools/verify-native.mjs        vérifications sans Unity (CI)
tools/make-version.mjs         génère version.json pour une release native
version.json                   manifeste de MAJ (servi par GitHub Pages)
native/SupermarcheVR/          projet Unity 6
  Assets/
    Art/Textures/Photo/        floor/wall/wood/brick/sidewalk/road .jpg
    Scripts/Core/              SharedData, SaveSystem, LocalSettings, UpdateChecker, InviteCode, QuestOta
    Scripts/Net/               MultiplayerManager (UGS Auth + Lobby + Relay + Netcode)
    Scripts/GameBootstrap.cs   point d'entrée scène Main (phase 0 + OTA)
    Editor/ProjectSetup.cs     crée Main.unity + Build Settings + sync /shared
    Editor/BuildTools.cs       builds batch Windows / Quest (+ keystore Android)
    Plugins/Android/QuestOta.aar  plugin OTA Quest (provider + permission install)
    Scenes/Main.unity          scène principale générée
    StreamingAssets/shared/    copie synchronisée de /shared
  ProjectSettings/             réglages Unity versionnés (sans chemin ni secret)
  ../android-plugin/           sources Java du plugin QuestOta.aar
tools/build-android-plugin.sh  reconstruit QuestOta.aar (OpenJDK + android.jar)
  Packages/manifest.json       OpenXR, XR Interaction Toolkit, Netcode 2.14, UGS, Input System
  ProjectSettings/ProjectVersion.txt   Unity 6000.0.85f2 (LTS)
native/windows-launcher/       bootstrapper/updater Windows (C# .NET 8)
native/windows-player/         lecteur PC Windows (WebView2) = copie exacte du jeu web 1.4.1
.github/workflows/
  native-validate.yml          validation légère à chaque push
  native-release.yml           builds Windows + APK Quest + release (tags native-v*)
```

## Prérequis (à faire sur ta machine)

1. **Unity Hub + Unity 6.0 LTS** (`6000.0.85f2`, ou une 6000.0.x plus récente :
   remplace alors la version dans `ProjectVersion.txt` et `UNITY_VERSION` dans
   le workflow). Modules à cocher à l'installation :
   - *Windows Build Support (Mono/IL2CPP)*
   - *Android Build Support* + *Android SDK & NDK Tools* + *OpenJDK*
2. **Compte Unity** gratuit et **projet Unity Cloud** (UGS) :
   - Dashboard <https://dashboard.unity3d.com> → nouveau projet ;
   - Services → activer **Authentication** (provider *Anonymous* activé),
     **Lobby** et **Relay** (régions par défaut) ;
   - dans Unity : `Edit → Project Settings → Services` → lier le projet
     (Project ID / organisation) ou coller l'ID dans les réglages du projet.
   Sans cette liaison, le multijoueur affiche « Services en ligne
   indisponibles ». Le palier gratuit suffit pour 2–8 joueurs par salon.
3. **Keystore Android** (une seule fois, à conserver précieusement) :
   ```bash
   keytool -genkeypair -v -keystore user.keystore -alias supermarchevr \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
   Ne jamais committer le `.keystore` ni les mots de passe (déjà exclus par
   `.gitignore`). En CI, les fournir en secrets GitHub (voir ci-dessous).

## Compiler en ligne de commande (local)

Le module Unity **Windows Build Support (Mono)** et **Android Build Support**
(OpenJDK, SDK, NDK, CMake) doivent être installés pour `6000.0.85f2`.

```bash
# Build PC Windows exact (lecteur WebView2 du jeu web 1.4.1) -> build/windows/SupermarcheVR.exe
dotnet publish native/windows-player/SupermarcheVR.Player.csproj \
  -c Release -r win-x64 --self-contained true -o build/windows

# Build PC Unity (socle natif phase 0, pour la suite VR) -> build/unity-windows/SupermarcheVR.exe
SUPERMARCHEVR_VERSION=0.1.1 SUPERMARCHEVR_BUILD_DIR=build/unity \
  ~/Unity/Hub/Editor/6000.0.85f2/Editor/Unity -batchmode -nographics -quit \
  -projectPath native/SupermarcheVR \
  -executeMethod SupermarcheVR.EditorTools.BuildTools.BuildWindows

# Build APK Quest unique (IL2CPP ARM64, keystore local)
SUPERMARCHEVR_VERSION=0.1.1 SUPERMARCHEVR_BUILD_DIR=build \
  ANDROID_KEYSTORE_PATH="$HOME/.local/share/supermarchevr/user.keystore" \
  ANDROID_KEYSTORE_PASS=supermarchevr \
  ANDROID_KEYALIAS_NAME=supermarchevr ANDROID_KEYALIAS_PASS=supermarchevr \
  ~/Unity/Hub/Editor/6000.0.85f2/Editor/Unity -batchmode -nographics -quit \
  -projectPath native/SupermarcheVR \
  -executeMethod SupermarcheVR.EditorTools.BuildTools.BuildQuest
```

- `BuildTools` inclut un `PrepareProject` (scène Main, Build Settings, réglages
  OpenXR, PlayerSettings) et `BuildAll`. Il accepte aussi
  `ANDROID_KEYSTORE_NAME` (nom relatif au projet, convention GameCI) en plus de
  `ANDROID_KEYSTORE_PATH`.
- Le premier import Unity génère `Library/` et les `.meta` (versionnés) ; ne
  jamais committer `Library/`, `.utmp/`, `Logs/`.
- Après un build Windows : zipper le contenu de `build/windows/` (sans
  `*_BurstDebugInformation_DoNotShip`) en `SupermarcheVR-Windows.zip`.
- Reconstruire le plugin OTA après modification du Java :
  `./tools/build-android-plugin.sh`.
- Manifeste de release :
  `node tools/make-version.mjs 0.1.1 build/SupermarcheVR-Windows.zip build/SupermarcheVR-Quest.apk --tag native-v0.1.1`.

## Ouvrir et compiler le projet (éditeur)

1. Unity Hub → **Add** → choisir `native/SupermarcheVR`.
2. Au premier import, Unity résout les packages et le script
   `Editor/ProjectSetup.cs` crée `Assets/Scenes/Main.unity` (GameObject
   `GameBootstrap`) et l'ajoute aux Build Settings. Sinon :
   menu **Supermarché VR → Configurer le projet (scène Main)**.
3. Appuyer sur **Play** : le panneau IMGUI affiche l'état des données
   partagées, de la sauvegarde, des réglages, la vérification de version et
   les boutons **Héberger / Rejoindre** (UGS).
4. **Build PC** : `File → Build Profiles → Windows x64` → Build. Renommer
   l'exécutable en `SupermarcheVR.exe` (le lanceur le cherche ainsi, ou
   accepte `Supermarche VR.exe`). Empaqueter le dossier en zip.
5. **Build Quest** : `File → Build Profiles → Android` :
   - Texture compression **ASTC**, architecture **ARM64** uniquement ;
   - Scripting backend **IL2CPP** ;
   - minimum API level **Android 10 (API 29)** ou selon les exigences Meta ;
   - **XR Plug-in Management → Android** : cocher **OpenXR** (et le groupe de
     fonctionnalités Meta Quest / Oculus selon le SDK installé) ;
   - Publishing Settings : keystore `user.keystore`, alias et mots de passe ;
   - Build → `SupermarcheVR-Quest.apk` (un seul APK pour Quest 2, 3S et 3).

> Les réglages XR/Android ci-dessus sont à faire dans l'éditeur pour la
> phase 0 ; la phase 1 ajoute le rig XR (OpenXR + Gorilla Tag) et automatise
> ces réglages dans `ProjectSetup.cs`.

## Vérifications locales (sans Unity)

```bash
node tools/extract-shared.mjs --sync      # après édition de /shared
node tools/extract-shared.mjs --check     # /shared == StreamingAssets (lecture seule)
node tools/extract-textures.mjs --check   # textures photo intactes
node tools/verify-native.mjs              # contrats JSON/C#, manifeste, version.json
# tester la génération de manifeste :
node tools/make-version.mjs 0.1.0 build/SupermarcheVR-Windows.zip build/SupermarcheVR-Quest.apk --out /tmp/opencode/version-test.json
```

Si tu modifies `/shared/*.json` (équilibrage), relance
`node tools/extract-shared.mjs --sync` pour resynchroniser
`StreamingAssets/shared` (ou menu Unity **Supermarché VR → Synchroniser
/shared**). `--extract` ne sert qu'à l'extraction initiale depuis `index.html`
(et refuse d'écraser un `/shared` divergé sans `--force`). Ne modifie pas
`index.html` : le web est figé en 1.4.1.

## CI et publication

- **`native-validate.yml`** tourne à chaque push touchant `shared/`, `native/`,
  `tools/` ou `version.json`. Aucun secret requis.
- **`native-release.yml`** se lance sur un tag `native-vX.Y.Z` (ou
  manuellement pour builder sans publier). Un job **preflight** vérifie la
  présence des secrets Unity/Android : s'ils manquent, les builds CI sont
  ignorés proprement (notice) et la publication se fait localement comme pour
  `native-v0.1.0`. Secrets GitHub nécessaires pour la CI complète :
  | Secret | Rôle |
  |---|---|
  | `UNITY_LICENSE` | licence Unity (Personal/Pro, `.ulf` encodé) |
  | `UNITY_EMAIL` / `UNITY_PASSWORD` | alternative pour activer la licence en CI |
  | `UNITY_SERIAL` | n° de série si Unity Pro |
  | `ANDROID_KEYSTORE_BASE64` | `base64 -w0 user.keystore` |
  | `ANDROID_KEYSTORE_PASS` | mot de passe du keystore |
  | `ANDROID_KEYALIAS_NAME` | alias (ex. `supermarchevr`) |
  | `ANDROID_KEYALIAS_PASS` | mot de passe de l'alias |
- À la publication : les 3 artefacts (Windows zip, APK Quest unique, lanceur
  Windows) sont construits, `version.json` est généré avec SHA-256 + tailles,
  commité sur `main` (→ GitHub Pages sert le nouveau `version.json`) et
  attaché à la release GitHub `native-vX.Y.Z`.
- **Parité** : un tag n'est publié que si Windows **et** Quest réussissent ;
  Quest 2 / 3S / 3 partagent le même APK (profils de qualité au lancement).
  Voir `AGENTS.md` §2 bis.

## Lanceur / mise à jour Windows

`native/windows-launcher` est un exécutable .NET 8 auto-suffisant :

1. lit `https://ixarx-nice.github.io/supermarkevr/version.json` (timeout 8 s) ;
2. si `native.version` > version installée et qu'un asset Windows est publié :
   télécharge le zip, vérifie le SHA-256, extrait dans
   `%LOCALAPPDATA%\SupermarcheVR\versions\<version>\`, bascule `current.txt`,
   puis lance `SupermarcheVR.exe` ;
3. en cas d'échec ou hors-ligne : lance la dernière version installée
   (rollback naturel, les anciennes versions sont conservées) ;
4. journalise dans `%LOCALAPPDATA%\SupermarcheVR\launcher.log`.

Build local du lanceur (Windows avec .NET 8 SDK) :
```powershell
dotnet publish native/windows-launcher/SupermarcheVR.Launcher.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o launcher-out
```
Variable `SUPERMARCHEVR_VERSION_URL` pour tester avec un autre manifeste.

Côté **Quest**, l'OTA est intégré dans `QuestOta.cs` + `QuestOta.aar` :
`UpdateChecker` lit `native.assets.quest` dans `version.json`, l'application
télécharge l'APK dans `persistentDataPath/update.apk`, vérifie le SHA-256 puis
ouvre l'installateur Android via `OtaFileProvider`
(`REQUEST_INSTALL_PACKAGES`). L'utilisateur confirme l'installation dans la
fenêtre Android (règle imposée par Android/Quest). À la première mise à jour,
autoriser « Installer des applications inconnues » pour Supermarché VR dans
les réglages Quest. En cas d'échec, réinstaller l'APK du release GitHub
(le keystore de signature est conservé : toutes les mises à jour doivent être
signées avec le même `user.keystore`).

## Multijoueur (plug and play, zéro serveur à héberger)

- **Auth anonyme** UGS : aucun compte joueur, un identifiant par appareil.
- **Hôte** : crée un salon privé (4 joueurs max par défaut), alloue un relais
  DTLS et publie le code relais dans le salon. Le code affiché est
  `SM-XXXXXX` (le préfixe `SM-` est cosmétique).
- **Invité** : saisit `SM-XXXXXX` (tolérant aux minuscules, espaces et tirets)
  → `JoinLobbyByCode` → `JoinAllocation` → `StartClient()`.
- **Relais** UGS : traverse les NAT (aucun port à ouvrir), fonctionne à
  distance (PC ↔ Quest). Modèle **hôte autoritaire** (la synchro gameplay
  arrive en phase 2/3).
- **Limites v1** : pas de migration d'hôte (l'hôte quitte = session fermée,
  la sauvegarde reste chez lui), voix plus tard, liste d'amis interne plus
  tard (le code suffit déjà à rejoindre n'importe qui).
- Le transport est encapsulé dans `MultiplayerManager` : un remplacement par
  EOS/Photon ne touchera pas au gameplay.

## Sauvegarde

- `Application.persistentDataPath/saves/slot0.json` (autosave, emplacement 0),
  `slot1.json`, `slot2.json` ; écriture atomique `.tmp` + copie `.bak` ;
  `schemaVersion` pour les migrations ; `Export`/`Import` JSON.
- Autosave toutes les 60 s, sur perte de focus, pause et fermeture.
- Contenu v1 : jour, argent, réputation, heure, labo débloqué, mobilier placé
  (positions/prix/stock), livraisons en attente, recettes découvertes.
- Réglages locaux : `persistentDataPath/settings.json`.

## Phase 0 — ce qui est fait / reste à faire

Fait :
- `/shared/*.json` (10 produits, 10 recettes, 15 meubles, 50 réglages) et
  textures photo extraites et vérifiées ;
- contrat JSON ↔ `SharedData.cs` contrôlé par `verify-native.mjs` ;
- sauvegarde JSON (3 slots, backup, export/import), réglages locaux ;
- vérification `version.json` (SemVer, timeout, hors-ligne toléré) ;
- code d'invitation `SM-XXXXXX` normalisé/formaté ;
- `MultiplayerManager` UGS Auth anonyme + Lobby privé + Relay DTLS + Netcode
  (hôte/invité, heartbeat salon, nettoyage en cas d'échec) ;
- `GameBootstrap` phase 0 (environnement minimal, panneau diagnostic IMGUI) ;
- projet Unity + manifeste packages + `ProjectSetup.cs` + `BuildTools.cs` ;
- **builds réels validés le 2026-12-16** : lecteur PC Windows WebView2
  (`SupermarcheVR.exe` + `index.html` identique au bundle web 1.4.1) et build
  Unity Windows Mono ; Quest Android IL2CPP ARM64 (`SupermarcheVR-Quest.apk`
  signé, manifeste vérifié : `REQUEST_INSTALL_PACKAGES` + `OtaFileProvider` +
  ARM64) ;
- **OTA Quest** (`QuestOta.cs` + `QuestOta.aar`) et **OTA Windows** (lanceur
  testé de bout en bout : téléchargement, SHA-256, extraction versionnée,
  `current.txt`) ;
- releases **`native-v0.1.0`** (socle Unity) puis **`native-v0.1.1`**
  (PC = copie exacte du jeu web 1.4.1 via lecteur WebView2) publiées avec zip
  Windows, APK Quest, lanceur et `version.json` SHA-256 ;
- workflows CI validation/build/release (preflight sans secrets) ;
- `version.json` et déploiement Pages du manifeste.

Reste (phases suivantes) :
- **Phase 1** : rig XR OpenXR + Gorilla Tag, vertical slice jouable (rayon,
  grab/throw, caisse, client), réglages XR/Android automatisés (loader OpenXR
  actif dans XR Plug-in Management), URP.
- **Phase 2/3** : synchro hôte autoritaire (joueurs, clients, stock, argent,
  objets), UI VR (clavier virtuel, HUD, menus).
- **Phase 4** : magasin complet, ville, ciel, portique, voleurs, labo, audio.
- **Phase 5** : export/import UI, deep link PC `supermarchevr://join/CODE`
  (OTA APK déjà en place).
- **Phase 6** : polish, profils qualité Quest 2 vs Quest 3/3S, tests casque.
