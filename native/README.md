# Supermarché VR — natif (PC VR Windows + Quest 2 / 3S / 3)

Portage natif **Unity 6 LTS** du jeu web (legacy figé en 1.4.1, toujours en
ligne sur GitHub Pages). Ce dossier contient le **socle phase 0** :
données partagées, sauvegarde, réglages locaux, vérification de version,
multijoueur UGS (Lobby + Relay + Netcode), lanceur Windows et CI.

> ⚠️ **État de compilation** : l'environnement de développement de l'agent
> n'a pas Unity installé. Les scripts C# ont été relus et vérifiés par
> `tools/verify-native.mjs` (contrats JSON, équilibre syntaxique, manifeste)
> et une compilation à blanc C# avec stubs Unity/UGS (0 erreur), mais **la
> première compilation réelle se fait dans Unity** (ou en CI GameCI). C'est
> le premier point à exécuter sur une machine avec Unity.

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
    Scripts/Core/              SharedData, SaveSystem, LocalSettings, UpdateChecker, InviteCode
    Scripts/Net/               MultiplayerManager (UGS Auth + Lobby + Relay + Netcode)
    Scripts/GameBootstrap.cs   point d'entrée scène Main (phase 0)
    Editor/ProjectSetup.cs     crée Main.unity + Build Settings + sync /shared
    StreamingAssets/shared/    copie synchronisée de /shared
  Packages/manifest.json       OpenXR, XR Interaction Toolkit, Netcode 2.14, UGS, Input System
  ProjectSettings/ProjectVersion.txt   Unity 6000.0.85f2 (LTS)
native/windows-launcher/       bootstrapper/updater Windows (C# .NET 8)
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

## Ouvrir et compiler le projet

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
  manuellement pour builder sans publier). Secrets GitHub nécessaires :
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

Côté Quest, la vérification de version est déjà dans `UpdateChecker.cs` ;
le téléchargement de l'APK + ouverture de `PackageInstaller` (confirmation
Android obligatoire) est prévu en phase 5. En attendant : réinstaller l'APK
du release GitHub ou utiliser Obtainium sur les releases du dépôt.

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
- projet Unity + manifeste packages + `ProjectSetup.cs` ;
- lanceur/updater Windows + workflows CI validation/build/release ;
- `version.json` et déploiement Pages du manifeste.

Reste (phases suivantes) :
- **Phase 1** : rig XR OpenXR + Gorilla Tag, vertical slice jouable (rayon,
  grab/throw, caisse, client), réglages XR/Android automatisés, URP.
- **Phase 2/3** : synchro hôte autoritaire (joueurs, clients, stock, argent,
  objets), UI VR (clavier virtuel, HUD, menus).
- **Phase 4** : magasin complet, ville, ciel, portique, voleurs, labo, audio.
- **Phase 5** : mise à jour APK in-app (`PackageInstaller`), export/import UI,
  deep link PC `supermarchevr://join/CODE`.
- **Phase 6** : polish, profils qualité Quest 2 vs Quest 3/3S, tests casque.
