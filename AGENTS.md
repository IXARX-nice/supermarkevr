# AGENTS.md — Supermarché VR

> 🛑 **À LIRE AVANT CHAQUE PROMPT / INTERVENTION** — Ce fichier est la source de
> vérité du projet. Tout agent doit le lire **en entier au début de chaque
> demande**, avant de modifier du code, puis le **mettre à jour après chaque
> push**. Ne jamais supposer l'état du projet sans l'avoir relu.

> Guide destiné aux agents de codage. Il décrit **l'état réel** du projet, les
> contraintes à respecter et les pièges connus. Tiens-le à jour après chaque
> changement important (fonctionnalité, déploiement, commande).

Dernière mise à jour : 2026-12-16 (branche `main`, web legacy figé **1.4.1**,
portage natif Unity 6 — **socle phase 0 compilé et publié en `native-v0.1.1`**,
PC Windows = lecteur WebView2 affichant exactement le jeu web 1.4.1, OTA
Windows + Quest fonctionnelles). Voir §12 pour l'historique.

---

## 1. En bref

Jeu de gestion de supérette en français, inspiré de *Supermarket Simulator*,
avec une physique type bac à sable (porter / pousser / lancer), construction
libre des gondoles, caisse (carte + espèces) et portique antivol.

- **Client uniquement** : aucun backend, aucune base de données, aucun compte.
- **Un seul code** pour PC, PC VR (OpenXR) et Meta Quest.
- **Priorité actuelle : le PC.** Distribution = un fichier HTML portable
  (`dist/supermarche-vr.html`) jouable en double-clic, **hors-ligne**.
- Le jeu est aussi **hébergé sur GitHub Pages** (voir §4).

Le **code réellement servi** est le bundle mono-fichier `index.html` (Three.js +
Cannon + tous les modules inline, non minifié). `dist/supermarche-vr.html` en
est la copie exacte. `src/`, `style.css` et `tools/build-single.mjs` sont
**obsolètes** : ne pas relancer `npm run build:single`, il écraserait le bundle
avec une version plus ancienne (sans gorilla, sans coups, sans réputation).

---

## 2. Contraintes absolues (ne pas casser)

1. **Aucun code réseau dans le jeu.** Pas de `fetch`, pas de WebSocket, pas de
   serveur applicatif, pas d'API. Le jeu tourne 100 % en local dans le
   navigateur. `server.mjs` est **uniquement** un serveur de fichiers statiques
   pour le développement ; il ne fait partie d'aucune logique de jeu.
2. **Chemins relatifs obligatoires** dans `index.html` : **jamais** de `/` en
   tête, car le site est servi sous
   `https://ixarx-nice.github.io/supermarkevr/`. (Le bundle actuel n'a plus
   aucune référence externe : Three.js et Cannon-es y sont inline.)
3. **Aucune dépendance CDN** : Three.js r160 et Cannon-es 0.20.0 sont vendoriés
   dans `vendor/` **et** inlinés dans le bundle servi. Les **textures photo**
   (1.4) sont elles aussi embarquées, en **data URI base64** dans
   `PHOTO_TEX` : jamais d'URL distante, même pour une texture.
4. **Ne pas relancer `npm run build:single`.** Le bundle `index.html` est la
   source de vérité : éditer directement le script inline, puis
   `node --check` sur le script extrait, puis copier vers
   `dist/supermarche-vr.html`. Le fichier `dist/` est versionné et doit rester
   **identique** au `index.html` racine.
5. **UI et textes en français.** Le public est francophone.
6. **Ne jamais committer de token/secret.** `.gitignore` exclut `.env`, les logs, etc.

---

## 2 bis. Parité des versions natives (RÈGLE OBLIGATOIRE à chaque mise à jour)

Le projet passe en **portage natif** (Unity 6 + OpenXR/Meta XR + UGS).
À compter de cette décision, **chaque mise à jour doit être répercutée
exactement à l'identique sur toutes les cibles natives**, avec la même
version :

1. **PC VR natif** — Windows, OpenXR (SteamVR / Oculus / WMR)
2. **Quest 2** — APK
3. **Quest 3S** — APK
4. **Quest 3** — APK

Le **web** (`index.html`, `dist/supermarche-vr.html`, GitHub Pages) est
**figé en version legacy 1.4.1** : il reste en ligne et jouable, mais ne
reçoit plus de mise à jour de gameplay et n'entre pas dans la parité
native. (Le multi crossplay ne concerne que Quest et PC VR.)

Règles :
- **Une seule source de vérité** pour l'équilibrage : `/shared/tuning.json`,
  `/shared/items.json`, `/shared/recipes.json` (consommés par le natif ; le
  web garde sa copie figée).
- Toute modification de gameplay, d'équilibrage ou de contenu met à jour les
  **4 builds natifs**, `version.json`, la release GitHub et `AGENTS.md`.
- La CI construit les 4 artefacts dans une matrice ; un tag de release n'est
  publié que si les 4 artefacts existent, sont hashés et partagent la même
  version.
- Quest 2 / 3S / 3 peuvent partager **un seul APK** avec des profils de
  qualité détectés au lancement (même version, même contenu), ou trois APK
  issus du même commit — jamais un contenu différent.
- Le protocole réseau (lobby, code d'invitation, relay) est identique sur PC
  et Quest : même code, même version de protocole.

---

## 2 ter. Projet natif Unity 6 (socle phase 0)

Le portage natif vit dans `native/SupermarcheVR` (**Unity 6 LTS 6000.0.85f2**,
C#). Le web (`index.html`, `dist/`) n'est **plus modifié** : il reste la
référence legacy 1.4.1 d'où sont extraites les données initiales.

- **Données partagées** : `shared/tuning.json`, `shared/items.json`,
  `shared/recipes.json` = source de vérité de l'équilibrage natif. Elles sont
  synchronisées dans `native/SupermarcheVR/Assets/StreamingAssets/shared/`.
  Ne plus éditer l'équilibrage dans `index.html` ; éditer `/shared/*.json`
  puis `node tools/extract-shared.mjs --sync` pour resynchroniser
  `StreamingAssets/shared` (puis rebuild). `--extract` ne sert qu'à
  l'extraction initiale depuis `index.html` et refuse d'écraser un `/shared`
  divergé sans `--force` ; `--check` valide sans rien écrire (CI).
- **Textures photo** : `tools/extract-textures.mjs` décode `PHOTO_TEX` en
  `native/SupermarcheVR/Assets/Art/Textures/Photo/*.jpg` (Poly Haven CC0).
- **Scripts clés** : `Assets/Scripts/Core/SharedData.cs` (classes JSON +
  chargement StreamingAssets PC/Android), `SaveSystem.cs` (3 slots JSON,
  `.bak`, export/import), `LocalSettings.cs`, `UpdateChecker.cs` (lit
  `version.json` sur GitHub Pages), `InviteCode.cs` (`SM-XXXXXX`),
  `Assets/Scripts/Net/MultiplayerManager.cs` (UGS : auth anonyme + Lobby privé
  + Relay DTLS + Netcode/UnityTransport, hôte autoritaire), `GameBootstrap.cs`
  (scène Main phase 0), `Assets/Editor/ProjectSetup.cs` (crée `Main.unity`,
  Build Settings, sync `/shared`).
- **Multijoueur** : aucun compte joueur (auth anonyme), aucun serveur à
  héberger, aucun port ouvert. Hôte = salon privé + allocation Relay + code
  relais publié dans le lobby ; invité = `JoinLobbyByCode` puis
  `JoinAllocation` puis `StartClient`. Constante `ProtocolVersion = 1` dans
  `MultiplayerManager.cs` (doit rester identique PC/Quest).
- **version.json** (racine) : manifeste natif `{ schemaVersion, native:
  { version, protocol, released, assets: { windows, quest } }, web: { 1.4.1,
  frozen } }`. Servi par GitHub Pages (workflow Pages copie `version.json`).
  `tools/make-version.mjs` le génère à partir des artefacts + SHA-256.
- **Lanceur Windows** : `native/windows-launcher` (C# .NET 8, `dotnet publish
  -r win-x64 --self-contained`), télécharge le zip de la release, vérifie le
  SHA-256, installe dans `%LOCALAPPDATA%\SupermarcheVR\versions\<version>\`,
  pointeur `current.txt`, rollback naturel, lance `SupermarcheVR.exe`.
- **CI** : `.github/workflows/native-validate.yml` (sans secrets, sur push) et
  `.github/workflows/native-release.yml` (tags `native-vX.Y.Z` ou manuel ;
  GameCI Unity 6000.0.85f2 → `StandaloneWindows64` + `Android` APK unique
  Quest 2/3S/3 + lanceur ; publie release GitHub et commit `version.json` sur
  `main`). Secrets : `UNITY_LICENSE` (ou `UNITY_EMAIL`/`UNITY_PASSWORD`/
  `UNITY_SERIAL`), `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`,
  `ANDROID_KEYALIAS_NAME`, `ANDROID_KEYALIAS_PASS`.
- **Statut réel (2026-12-16)** : Unity 6 LTS **6000.0.85f2** est installé
  localement (modules `windows-mono` et `android` : OpenJDK, SDK, NDK, CMake).
  Les builds réels ont réussi en batch :
  `BuildTools.BuildWindows` → `SupermarcheVR.exe` (Mono, ~1 min 20 s) et
  `BuildTools.BuildQuest` → `SupermarcheVR-Quest.apk` (IL2CPP ARM64, ~15 min,
  signé avec le keystore local `~/.local/share/supermarchevr/user.keystore`,
  alias/mot de passe `supermarchevr` — **à conserver et à fournir en secrets
  CI**, ne jamais committer).
  L'APK embarque `QuestOta.aar` (manifeste fusionné vérifié :
  `REQUEST_INSTALL_PACKAGES`, provider `com.ixarx.supermarchevr.OtaFileProvider`,
  `classes.dex` avec `QuestOta`/`OtaFileProvider`, lib `arm64-v8a`).
- **Lecteur PC Windows (`native/windows-player`)** : le build Windows publié
  n'est plus le panneau Unity phase 0 mais un lecteur .NET 8 WinForms +
  WebView2 qui charge le bundle **`index.html` 1.4.1 à l'identique** (copié à
  côté de `SupermarcheVR.exe`, vérifié par `cmp`), hors-ligne, en hôte virtuel
  local sécurisé ; repli navigateur par défaut si WebView2 manque. C'est la
  copie exacte du jeu de base sur PC (flat). Le build Unity Windows reste
  disponible via `BuildTools.BuildWindows` pour la suite VR native.
- **Releases `native-v0.1.0` et `native-v0.1.1`** publiées sur GitHub avec
  `SupermarcheVR-Windows.zip`, `SupermarcheVR-Quest.apk`,
  `SupermarcheVR-Launcher.exe` et `version.json` (SHA-256 + tailles, servi
  aussi par GitHub Pages). La 0.1.1 corrige le PC (copie exacte du web). OTA Windows testée de bout en bout ; OTA Quest
  implémentée (`QuestOta.cs` télécharge l'APK, vérifie SHA-256 puis ouvre
  l'installateur Android via `OtaFileProvider`, confirmation utilisateur
  obligatoire).
- **Reste à faire** : lier le projet UGS (Authentication anonyme + Lobby +
  Relay) pour le multijoueur en ligne ; activer le loader OpenXR dans XR
  Plug-in Management (Android + Windows) et développer le gameplay XR
  (phase 1) ; tester sur Quest/PC VR réel. Détails : `native/README.md`.
- **Build local** : voir `native/README.md` (commandes `Unity -batchmode
  -executeMethod SupermarcheVR.EditorTools.BuildTools.BuildWindows|BuildQuest`,
  variables `SUPERMARCHEVR_VERSION`, `SUPERMARCHEVR_BUILD_DIR`,
  `ANDROID_KEYSTORE_PATH`/`ANDROID_KEYSTORE_NAME`, `ANDROID_KEYSTORE_PASS`,
  `ANDROID_KEYALIAS_NAME`, `ANDROID_KEYALIAS_PASS`). `BuildTools` initialise
  les réglages OpenXR par réflexion avant build (sinon Unity échoue au premier
  build batch avec « OpenXR Settings found in project but not yet loaded »).
- **Pièges** : ne pas committer `Library/`, `*.keystore`, `*.apk` ; après
  édition de `/shared`, lancer `extract-shared.mjs --sync` ; ne pas modifier
  le web pour le natif.

---

## 3. Commandes utiles

```bash
npm start                 # serveur statique dev sur http://localhost:8000
# Vérif syntaxe du script inline du bundle :
node -e "const fs=require('fs');const h=fs.readFileSync('index.html','utf8');const m=/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g.exec(h);fs.writeFileSync('/tmp/opencode/inline.js',m[1])" \
  && node --check /tmp/opencode/inline.js
# Ne PAS lancer npm run build:single (voir §2.4).
```

Commandes natif (sans Unity) :
```bash
node tools/extract-shared.mjs --sync      # /shared -> StreamingAssets
node tools/extract-shared.mjs --check     # /shared == StreamingAssets (lecture seule)
node tools/extract-textures.mjs --check   # textures photo intactes
node tools/verify-native.mjs              # contrats JSON/C#, manifeste, version.json
node tools/make-version.mjs 0.1.0 build/SupermarcheVR-Windows.zip build/SupermarcheVR-Quest.apk --out /tmp/opencode/version-test.json
# lanceur Windows (sur Windows avec .NET 8 SDK) :
dotnet publish native/windows-launcher/SupermarcheVR.Launcher.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o launcher-out
```

Test rapide : ouvrir `http://localhost:8000/?fast` → journées courtes,
livraisons et clients accélérés. `?vrdebug` affiche en VR un HUD FPS / draw
calls / triangles.

Réglages PC (nouveau en 1.4.1) : **Échap** ouvre le menu de réglages
(affichage des FPS, limite de FPS, qualité adaptative, échelle de rendu,
ombres, FOV, head-bob, volume, muet, sensibilité souris, inversion Y,
réinitialisation). Ils sont sauvegardés dans
`localStorage['supermarchevr.settings.v1']` (préférences uniquement, aucun
réseau). En mode construction, le premier Échap annule la construction, le
second ouvre le menu. En VR, Échap est ignoré : le menu du casque reste le
stick gauche cliqué.

---

## 4. Dépôt et déploiement

- Dépôt : `https://github.com/IXARX-nice/supermarkevr` — **public**, branche `main`.
- **GitHub Pages** (en ligne, HTTPS, WebXR OK) :
  **https://ixarx-nice.github.io/supermarkevr/**
  - Le site déployé est le **bundle mono-fichier** (`index.html` racine).
  - Sa copie téléchargeable est `/dist/supermarche-vr.html` (identique).
- Workflow : `.github/workflows/deploy-pages.yml`
  - se déclenche sur `push` vers `main` (et `workflow_dispatch`) ;
  - copie `index.html`, `style.css`, `src/`, `vendor/`, `dist/`,
    `webxr-test.html` dans `_site/`, puis déploie via `actions/deploy-pages` ;
  - nécessite Pages activé en **Source = GitHub Actions** (déjà fait).
- **Releases** : `v1.4.0` (dernière, 2026-12-16) contient
  `supermarche-vr.html` à jour (ville, textures photo, ciel jour/nuit) ;
  `v1.3.0` (Gorilla Tag + graphismes) et `v1.0.0` restent en archive.
- **Cache** : GitHub Pages sert tout en `Cache-Control: max-age=600` (10 min).
  Pour forcer un rafraîchissement immédiat, ouvrir l'URL avec un paramètre
  (`…/supermarkevr/?v=1`). Un simple `Ctrl+Shift+R` fonctionne aussi.
- La VR exige un **contexte sécurisé** : HTTPS (Pages) ou `localhost`.
- **⚠️ Source de vérité (2026-12-16)** : `index.html` **et**
  `dist/supermarche-vr.html` sont le bundle mono-fichier « **1.4** »
  (standalone, aucune référence externe, textures photo en data URI), avec en
  plus des correctifs VR de la 1.3 :
  - **Gorilla Tag** : sticks désactivés (ni déplacement ni rotation), corps sans
    jambes posé au sol, déplacement uniquement à la poussée des mains ;
  - menu de réglages VR (stick gauche cliqué) et HUD/toasts flottants ;
  - coup de poing conditionné à un vrai geste, objet visé prioritaire ;
  - poussée des mains désactivée près du sol et en escalade ;
  - lancer dans la direction de la main ;
  - `forceRelease` libère réellement les corps Cannon ;
  - interaction bloquée par les murs/comptoir (occluders) ;
  - pause hors session / overlay, `?vrdebug`, fovéation réglable ;
  - entrée/sortie VR sans téléportation, bouton « recentrer ».
  `src/` reste la base modulaire mais **ne pilote plus la page racine**. Ne pas
  relancer `npm run build:single` sans décider quoi garder.

> Pour pousser : le PAT n'est **pas** stocké dans le dépôt. Utiliser un fichier
> temporaire hors du dépôt puis le supprimer (voir §10).

---

## 5. Architecture et responsabilités

Le bundle `index.html` est **un seul script inline** organisé en sections
commentées dans cet ordre (héritées de `tools/build-single.mjs`) :

```
config → textures → models → physics → world → ui → audio → customers → game → player → main
```

Repères dans le bundle : `class Hand`, `class Player`, `class Game`,
`class CanvasPanel`, `class VRHud`, `class VRSettings`, puis `src/main.js`.
Les classes VR (`VRHud`, `VRSettings`) sont placées **après** `Player` et
**avant** la section rendu.

Depuis la 1.4, deux blocs supplémentaires vivent **juste avant**
`// ===== src/world.js =====` / `function buildWorld()` :

- `const PHOTO_TEX = { floor, wall, wood, brick, sidewalk, road }` :
  textures photo **encodées en data URI base64** (~1,1 Mo, fichier ≈ 3,1 Mo).
  Aucune requête réseau : elles restent lisibles hors-ligne. Ne pas les
  remplacer par des URL (contrainte §2.1/§2.3) ni les recompresser sans vérifier
  le poids du bundle.
- `photoImage` / `photoTexture` / `photoBump` : chargement unique par data URI
  (`Map`), texture srgb, et **relief dérivé** de la même photo (`canvasBump`
  limité à 512 px). `photoBump` remplit `bumpMap` de façon **asynchrone**
  (`img.onload`) : c'est normal qu'un matériau n'ait pas encore de relief juste
  après le démarrage.
- `createSky` / `paintSky` / `SKY_STOPS` / `mixColor` : dôme de ciel texturé
  (rayon 150), étoiles, sprites soleil/lune, dégradé interpolé selon l'heure.
- `createCar` / `createSeatedPerson` / `makeFacadeSign` : ville décorative
  (voitures avec passagers, enseignes des devantures).

Repères utiles dans `Game` : `updateAtmosphere(dt)` (ciel, soleil, lampadaires,
voitures, nuages/arbres/poussière) et `this.skyState` (`{ top, bot, sun, night }`,
couleurs THREE.Color) lisible en console pour vérifier l'heure.

| Élément | Rôle |
| --- | --- |
| `index.html` | **bundle complet déployé** : overlay de démarrage, HUD HTML, Three.js + Cannon + tout le jeu inline |
| `dist/supermarche-vr.html` | copie exacte du bundle (téléchargement hors-ligne) |
| `webxr-test.html` | page de diagnostic WebXR autonome (sans jeu), déployée à la racine |
| `server.mjs` | serveur statique de dev uniquement |
| `src/` | ancienne base modulaire (**obsolète**, non déployée) |
| `style.css` | ancien style de l'app modulaire (**obsolète**, inliné dans le bundle) |
| `vendor/` | Three.js et Cannon-es vendoriés (non utilisés par le bundle) |

### Couche VR (dans le bundle)
- `Player` : locomotion **Gorilla Tag uniquement** (les sticks ne déplacent plus
  ni ne tournent), corps visible sans jambes posé au sol, raycast, hover,
  grab/throw, construction, réglages (`haptics`, `dominantHand`, `foveation`,
  `xrFloorY`, `xrReferenceType`).
- `VRHud` : HUD attaché à la caméra (argent, jour/heure, file, voleurs,
  réputation, objectif) + toasts flottants ; mode `?vrdebug` (FPS, draw calls).
- `VRSettings` : panneau tête-verrouillée ouvert avec le **stick gauche
  cliqué** (haptique, main dominante, fovéation, recentrage, fermer).

### Réglages PC et performances (1.4.1, dans le bundle)
- **Menu Échap** : bloc JS `SETTINGS_KEY` / `SETTINGS_DEFAULTS` /
  `loadSettings` / `applyAllSettings` placé après `VRSettings`, avant
  `game.paused = true`. HTML `#settings` + CSS `.settings-card` près de
  l'overlay ; compteur `#fps`.
- `openSettingsMenu()` / `closeSettingsMenu()` / `toggleSettingsMenu()` :
  le menu met `game.paused = true` et vide les touches. La perte de pointer
  lock (Échap navigateur, alt-tab) **ouvre le menu** via `pointerlockchange`
  dans `Player.setupDesktopInput` (sinon Échap ne serait jamais livré comme
  keydown).
- `applyRenderScale` : `devicePixelRatio` plafonné à **1,5** puis multiplié
  par l'échelle (0,5–1,0 ou `autoScale` en mode adaptatif).
  `applyShadowSettings` : `off/low/medium/high` → 0/512/1024/2048, et
  `shadowMap.autoUpdate` vrai seulement en « Haute ».
- `updateFpsMeter` / `updateAdaptive` : mesure image par image, l'adaptatif
  vise `max(1000/limite, 16,7 ms)` et borne l'échelle à 55–100 %.
- **Boucle** (`renderer.setAnimationLoop`) : limiteur de FPS depuis
  `settings.fpsLimit` (ignoré en VR), 20 images/s max menu ouvert, ombres
  régénérées une image sur deux hors « Haute », puis `game.update`,
  `vrHud.update`, `renderer.render`, métriques.
- **Fusion de géométries** : `buildMergedGeometry` / `mergeStaticMeshes` /
  `mergeGroupMeshes` (avant `createCar`) regroupent les meshes d'un même
  matériau. Le décor fixe de la ville (`cityBatch`) est fusionné en
  coordonnées monde ; chaque voiture fusionne sa carrosserie/vitres/feux en
  gardant les roues séparées (animées). ~80 draw calls gagnés.

---

## 6. Systèmes clés (où intervenir)

### Physique (`src/physics.js` + `src/game.js`)
- Monde Cannon-es, gravité −9.82, `SAPBroadphase`, sommeil activé.
- Caisses et produits libres = corps **dynamiques** ; murs/comptoir/gondoles =
  corps **statiques**.
- Objet tenu = corps **KINEMATIQUE** (`Body.KINEMATIC = 4`) synchronisé sur la
  main ; relâché → **DYNAMIQUE** (`Body.DYNAMIC = 1`) avec vélocité.
- Méthodes : `addDynamic`, `grab`, `release`, `syncHeld`, `pushAt`, `step`.
- `game.updatePhysics(dt)` : pousse via les mains puis `physics.step(dt)`.
- Test : `window.game.physics.dynamic` (chaque entrée a `.body`, `.mesh`, `.held`).
- **Correctifs 1.4** : plafond statique (`ROOM.height + 0,2`), murs épaissis à
  **0,4 m** avec poteaux d'angle et façade découpée (2 panneaux + linteau)
  autour de la porte ; porte vitrée avec **corps mobile** (`game.doorBody`,
  `setDoorPhysics(open)` : bloquante fermée, escamotée ouverte) ;
  `PhysicsWorld.contain()` replace tout corps sorti des limites après chaque
  pas (anti-tunneling) ; `game.spawnTestBox(...)` pour tester les lancers en
  console.

### Construction libre (`src/game.js`, `src/player.js`)
- `B` (PC) ou terminal → `toggleBuildMode()`. Fantôme au sol, aimanté au pas de
  `TUNING.buildStep = 0.5`. `R` = rotation 90°, `Échap` = quitter la
  construction (le Échap suivant ouvre le menu de réglages).
- `validatePlacement(x, z, rot, ignoreShelf)` vérifie murs/porte/comptoir/autres
  gondoles/joueur. `buildPlaceHere()` débite `TUNING.shelfCost` (140) et installe.
- Déplacer une gondole existante : viser → `startMoveShelf()` puis
  `finishMoveShelf()` ; `updateTransform()` met à jour le corps statique.
- `game.resolveCircle(pos, radius)` gère les collisions joueur **et** clients.

### Prix et décision client (`src/game.js`, `src/customers.js`)
- Prix par étagère éditables au **centime**, **sans plafond** (ex. `1,46` ou
  `95786566,56`), via le pavé numérique du canvas.
- Décision cachée, formule : `chance = 1 / (1 + (prix/prixBase − 1)^1.7)`
  → environ **50 % d'achat à ×2** du prix de base. La tolérance augmente avec
  le prix de l'article.

### Paiement (`src/game.js`)
- **Carte** : montant saisi ; **refusé si > total**, accepté si ≤ total (le
  joueur « perd » la différence en cas de sous-paiement).
- **Espèces** : billets 10/5/1 + pièces 10c/5c/1c, stockés en **centimes
  entiers** ; rendu = reçu − total ; **seul le total** est crédité.
- `emptySale`, `beginSale`, `scanItem`, `openPayment`, `paymentValidateCard`,
  `paymentValidateCash`, `finalizeSale`.

### Voleurs et portique (`src/customers.js`)
- Voleur **non révélé** à l'entrée : il se comporte normalement, remplit son
  panier puis sort calmement.
- Ligne du portique : `TUNING.scannerZ = −9.9`. `scanExit()` expose le voleur
  s'il a des articles non payés, l'étourdit (`scannerStun = 0.85 s`) puis il
  fuit. Attraper avant la sortie → prime `securityBonus = 12`.
- Un client qui abandonne (`leaveAngry`) **vide son panier** pour ne pas
  déclencher un faux vol au portique.
- Anti-blocage : compteur (`stuckTime`, `stuckCount`) → reroutage puis départ.

### Clients (`src/models.js` + `src/customers.js`)
- Visages procéduraux détaillés (cheveux, lunettes, barbe), bras articulés,
  chaussures, panier ; clignement via `parts.eyes`.
- Animation de marche + `game.resolveCircle` pour éviter les gondoles.
- **Ils viennent de la ville (1.4)** : apparition en fondu à `±CITY.spawnX`
  (33,5 m) sur le trottoir (`z = −14,1`), marche jusqu'à la porte, puis
  gondoles / caisse. Sur le trottoir la vitesse est multipliée par
  `CITY.outsidePace` (2,1) pour que le trajet reste court.
- **Sortie vers la ville** : `exitPath()` mène au bout du trottoir
  (`±CITY.despawnX`), puis `finishExit()` lance un **fondu** (`fadeState =
  'out'`) ; `updateFade()` met `removeMe` quand l'opacité atteint 0 et le
  manager retire le client. `applyFade()` parcourt le groupe et règle
  `transparent/opacity/depthWrite` (matériaux propres à chaque client).
- Voleur non payé : `scanExit()` au portique l'expose, puis dès qu'il passe la
  porte (`z < ROOM.minZ − 0,6`) il est compté `escaped` (`onThiefEscape`), même
  s'il finit de marcher.
- **Sortie fiable** : `exitPath()` garde son point de passage dans la largeur
  de la porte (`exitX` borné à ±1,05 m) et `resolveCircle` ne renvoie jamais un
  client déjà dehors vers l'intérieur. Chien de garde si un client « marche »
  sur place 2 s sur le seuil (il reprend sa route vers le bout de la rue).
- À 19:00, `customers.closeShop()` vide la file et fait sortir tout le monde.
  `canNextDay()` ne regarde que `customers.insideCount()` (clients encore dans
  le magasin) : les marcheurs du trottoir ne bloquent plus « JOUR SUIVANT ».
  Filet ultime : 60 s après `dayOver`, ceux qui sont encore **dedans** sont
  éjectés (fondu).

### Ville, extérieur et ciel (1.4)
- **Le joueur peut sortir** : `resolveCircle(pos, radius, { allowDoor })`
  accepte `CITY.walkMinX..walkMaxX` et `z ≥ CITY.minZ` quand `allowOutside`
  (joueur et clients) ; la porte s'ouvre automatiquement à `CITY.doorRadius`
  (3,6 m) via `updateDoors(dt)`. Retour obligatoire par la porte.
- **Décor** : trottoir + trottoir d'en face, bordures, passage piéton, route
  marquée, 6 immeubles en brique (fenêtres en `InstancedMesh`, vitrines,
  auvents, enseignes `makeFacadeSign`), 4 lampadaires, bancs, poubelles,
  borne d'incendie, **4 voitures** qui bouclent (`refs.cars`, même vitesse par
  voie pour garder l'espacement) avec conducteur + passager assis. Aucune
  collision : c'est purement décoratif.
- **Ciel jour/nuit** : `createSky` (dôme rayon 150 + étoiles + sprites
  soleil/lune) et `paintSky(refs.sky, frac)` interpolent `SKY_STOPS` selon
  `dayTime / TUNING.daySeconds`. `updateAtmosphere(dt)` déplace le soleil sur
  un arc (`sin^1.6`), aligne brouillard et fond sur l'horizon, allume
  lampadaires et phares après ~62 % de la journée, fait rouler les voitures et
  anime nuages/arbres/poussière. Coût : le ciel n'est repeint que toutes les
  ~0,2 s ou quand l'heure change visiblement.
- `camera.far = 180` pour voir les immeubles et le dôme. Le brouillard reste
  à 32–78 m : ne pas l'éloigner sans mesurer (le Quest paye chaque draw call).

---

## 7. Réglages (`src/config.js`)

Valeurs actuelles notables : `startMoney 200`, `rent 60`, `shelfCost 140`,
`orderSize 6`, `daySeconds 240` (9:00→19:00), `thiefChance 0.16`,
`priceFairness 1.7`, `scannerZ −9.9`, `scannerStun 0.85`, `buildStep 0.5`,
`securityBonus 12`, `crateMass 3.2`, `SHELF.capacity 12`.
Géométrie : `ROOM` ±9 × ±12, murs H 4.4 ; spawn joueur `(0.4, 10.1)`.
Ville (`CITY`) : limites joueur `walkMinX/walkMaxX = ±34`, profondeur
`minZ = −29`, trottoir `sidewalkZ = −14,1`, route `roadZ = −20,8`,
apparition/disparition clients `spawnX`/`despawnX = ±33,5`,
`outsidePace = 2,1`, `doorRadius = 3,6` (ouverture auto de la porte).

---

## 8. Commandes joueur

PC : `ZQSD`/`WASD`/flèches (Maj = courir), souris (ou clic+glisser),
clic gauche = interagir/scanner/frapper, `E` prendre/lâcher, `F` lancer,
`B` construire, `R` tourner, `O` panneau, `M` son, `Échap` = annule la
construction puis ouvre/ferme le **menu de réglages** (le jeu est en pause
tant qu'il est ouvert).

VR (**build 1.3 — Gorilla Tag**) : plus de déplacement aux sticks, le joueur
n'a pas de jambes et son torse est posé au sol.
- **gorilla** : baissez les mains vers le sol et poussez pour avancer — l'élan
  continue un peu après avoir lâché. Tournez avec votre corps (les sticks ne
  tournent plus). **Murs et meubles se grimpent** en posant les mains sur une
  paroi (le mobilier bas est ignoré au-dessus de 0,5 m) ; un **geste rapide vers
  le bas** déclenche un petit saut. Le torse (`makeGorillaBody`) reste planté au
  sol, suit la tête et se balance légèrement quand on pousse.
Gâchette = interagir / placer / reposer un produit. Frapper un client (et lui
voler son portefeuille) exige un **vrai geste rapide** (`punchMinSpeed`) et
l'objet visé est toujours traité en priorité. Poignée = prendre / lancer (dans
la direction de la main). Boutons A/X et B/Y : construction, enseigne, rotation,
suppression. Le **terminal** permet de choisir gondoles, mobilier et
décorations, puis de les placer, les tourner ou les supprimer.
Le menu VR (stick gauche cliqué) règle : haptique, main dominante, fovéation,
recentrage. HUD + toasts flottants devant la vue en VR.
Le PC garde les contrôles classiques ci-dessus (aucune locomotion gorilla).

---

## 9. Debug et tests

- `?fast` : `daySeconds = 70`, `deliveryTime = 2`, `spawnMin/Max = 3/5`.
- `?vrdebug` : HUD VR enrichi (FPS, draw calls, triangles) — à utiliser casque
  sur la tête pour mesurer (cible ≈ 13,9 ms sur Quest 2 à 72 Hz).
- Globals : `window.game`, `window.player`, `window.audio`, `window.vrHud`,
  `window.vrSettings`.
- `game.paused` : vrai tant que l'overlay est affiché ou hors session VR. La
  boucle appelle `game.update(dt)` seulement si `!game.paused` ; le rendu et le
  HUD VR continuent.
- Points d'entrée programmatiques utiles : `game.toggleBuildMode()`,
  `game.validatePlacement(...)`, `game.buildPlaceHere()`, `game.tryStock(hand)`,
  `game.scanItem(mesh)`, `game.beginSale(c)`, `game.paymentValidateCard()`,
  `customers.scanExit(c)`, `customers.catchThief(c)`.
- **Ne pas** supposer qu'un test navigateur valide la VR réelle : WebXR et
  `file://` ne sont pas testables en automatisation. Le lock pointeur échoue
  aussi en automatisation (le jeu bascule en glisser-pour-regarder — attendu).
- Page de diagnostic VR : **`https://ixarx-nice.github.io/supermarkevr/webxr-test.html`**
  (fichier `webxr-test.html`, sans dépendance). Elle affiche User-Agent,
  contexte sécurisé, `navigator.xr`, `isSessionSupported('immersive-vr')` et
  tente une vraie `requestSession`. Interprétation :
  - le test échoue aussi → le problème est le **navigateur/l’appareil** :
    aperçu intégré d’une app (WebView), « Version ordinateur » activée, Quest
    Link/Air Link actif (le PC possède alors le runtime OpenXR), WebXR absent
    ou casque trop ancien ;
  - le test réussit mais le jeu échoue → problème dans la page du jeu.
- En cas d'échec VR, l'overlay affiche un **diagnostic copiable** (URL, contexte,
  UA, support, erreur) et un bouton « Copier le diagnostic ».
- Les refs d'accessibilité expirent après reload/snapshot : re-snapshotter avant
  de cliquer.

---

## 10. Pièges connus / conventions

- **Noms à ne pas confondre** : le **portique antivol** utilise
  `refs.antitheft` (matériau `gateLightMat`), le **scanner de caisse** garde
  `refs.scanner` / `refs.scannerPos`. Réintroduire un doublon `scanner`/`lightMat`
  dans `world.js` casse la syntaxe (déjà arrivé).
- **Ne pas** éditer `src/` en croyant modifier le jeu : le bundle `index.html`
  est la seule source déployée. Après édition du script inline, toujours
  revérifier la syntaxe (voir §3) puis recopier dans `dist/`.
- Les correctifs VR (sticks, HUD, menu) ont été appliqués **dans le bundle**,
  pas dans `src/player.js` / `src/main.js`. Ne pas les « réappliquer » depuis
  `src/`, cela créerait deux versions divergentes.
- Ajouter un panneau tête-verrouillée ⇒ le déclarer via `game.panels` et
  `game.addTarget(mesh)` quand il est visible, sinon le survol reste collé.
- Les caisses ont leur origine **au centre** (indispensable pour Cannon).
- Ombres : rendu **PC uniquement**. Elles sont désactivées dans
  `sessionstart` et réactivées dans `sessionend` ; ne pas les rallumer pendant
  une session VR sans mesurer sur le casque. Les objets créés après le
  démarrage doivent passer par `enableMeshShadows()` pour projeter une ombre.
- Ne pas mettre de `fetch`/WebSocket dans le jeu, même pour du « debug ».
- Tokens : écrire un PAT dans un fichier temporaire **hors du dépôt** (ex.
  `/tmp/opencode/gh_token`), l'utiliser via un credential helper `store`, puis
  **supprimer** le fichier. Ne jamais l'écrire dans `.git/config`.

---

## 11. État d'avancement

Fait et vérifié (navigateur, bundle déployé, sans erreur console) :
- Physique Cannon-es : caisses/produits dynamiques, prise, lancer (`F`),
  poussée des mains.
- Construction libre : placement/déplacement/rotation de gondoles.
- Prix libres au centime, décision client cachée.
- Paiement carte (refus du surpaiement) + espèces avec rendu.
- Portique antivol à la sortie ; voleurs furtifs ; prime/échec.
- Modèles clients améliorés ; anti-blocage.
- **Fin de journée** : à 19:00 la file est vidée, les clients sortent, la vente
  en cours est annulée et « JOUR SUIVANT » s'active (testé : 3 clients en
  attente → 0 en ~6 s). Correctif du bug où un client bloqué sur le seuil de la
  porte empêchait de passer au jour suivant.
- **WebXR** : bouton « ENTRER EN VR » toujours actif (jamais grisé à cause de
  `isSessionSupported`). Le clic appelle `requestSession('immersive-vr')` dans
  le geste utilisateur, **sans option obligatoire** (`local-floor` en
  optionnel), comme le `VRButton` de three.js ; repli sans option. En cas
  d'échec, diagnostic à l'écran (UA, contexte, support, erreur) + bouton
  « Copier le diagnostic ». Page de test dédiée `webxr-test.html`.
- **Dépannage Quest** : si « ENTRER EN VR » échoue, vérifier dans l'ordre
  (1) le lien est ouvert **directement dans le navigateur Meta Quest**, pas dans
  l'aperçu intégré d'une app de chat (WebView ⇒ WebXR souvent bloqué) ;
  (2) la page est en **HTTPS** (Pages) ; (3) « Version ordinateur » désactivée
  dans le navigateur du casque ; (4) **Quest Link / Air Link débranché** (en Link
  c'est le PC qui possède le runtime OpenXR) ; (5) autoriser la VR dans la
  fenêtre de permission du casque. Le journal console préfixe les détails par
  `[VR]`.
- **GitHub Pages** : workflow opérationnel, site en ligne (200) et testé.
- **Correctifs VR (2026-12-10)** appliqués dans le bundle :
  - sticks : `updateStickLocomotion` (relatif au regard), rotation par crans
    (30°/45°/90°) ou fluide, `dominantHand` inversable, mode assis ;
  - trois modes : `both` (défaut), `stick`, `gorilla` ;
  - menu `VRSettings` (stick gauche cliqué) + HUD/toasts `VRHud` devant la vue ;
  - `?vrdebug` : FPS / draw calls / triangles ;
  - gâchette : l'objet visé passe avant le coup ; coup seulement si
    `hand.speed >= TUNING.punchMinSpeed` (1,15 m/s) ;
  - `updateHandPush` : aucune poussée sous 1,1 m ni en escalade ;
  - lancer : direction de la main + vitesse de la main (`hand.velocity`) ;
  - `forceRelease` : `game.handleRelease` pour chaque main (plus de caisse
    KINEMATIC orpheline) ;
  - `staticRayDistance` : murs/comptoir (`body.occluder`) bloquent le raycast ;
  - construction : dernière main active (`lastHand`) ;
  - entrée/sortie VR : pose conservée, `recenterXR()`, `xrFloorY = 1,6` si
    espace `local` ;
  - escalade : collision « elevated » (mobilier bas ignoré au-dessus de 0,5 m),
    `gorillaClimbMax = 3,2` ; `camera.near/far = 0,08/90` ;
  - pause : `game.paused` vrai hors overlay / hors session.
- **Mode Gorilla Tag (2026-12-15)** :
  - sticks désactivés : `updateXR` n'appelle plus `updateStickLocomotion` et ne
    tourne plus le joueur (rotation physique) ; `locomotion = 'gorilla'` ;
  - corps visible `makeGorillaBody()` : torse sans jambes posé au sol, suit la
    tête (`updateBodyPose`), visible seulement en session VR ;
  - `gorillaContactY` abaissé à 0,85 m pour pousser au sol ;
  - menu `VRSettings` réduit à haptique / main dominante / fovéation /
    recentrage ; textes de l'overlay et toasts d'entrée mis à jour.
- **Passe graphismes/animations (2026-12-15)** :
  - textures : `canvasBump()` dérive une carte de relief des canvases existantes
    (`bumpMap` sur sol, murs, bois) ;
  - `applyEnvironment()` : PMREM généré depuis un dégradé, `envMapIntensity`
    réglé sur les matériaux métal/verre/bois ;
  - ombres `PCFSoftShadowMap` pilotées par le soleil, acteurs marqués via
    `enableMeshShadows()` (gondoles, produits, caisses, clients) ; **coupées en
    session VR** (`sessionstart`) et réactivées à la sortie ;
  - `updateAtmosphere()` anime nuages, arbres, poussière (`refs.dust`) et halos
    des néons (`refs.glows`) en plus de l'éclairage crépusculaire ;
  - PC : head-bob + FOV qui s'ouvre en courant (`updateDesktop`) ;
  - clients : respiration et inclinaison du torse, tête qui balaye les rayons
    (`parts.torso` / `parts.hips`), réinitialisés par `endRagdoll()` ;
  - HUD : compteur d'argent interpolé + rebond CSS, vignette `#vignette`.
- Vérifié en navigateur (localhost, `?vrdebug`) : aucune erreur console, HUD
  VR dessiné, menu et réglages fonctionnels (haptique, main dominante,
  fovéation, recentrage), corps VR rendu correctement. VR réelle non testable
  en automatisation. Passe graphismes vérifiée en direct (relief, ombres,
  animations, compteur) : aucune erreur console, ~15-25 ms/image sur la machine
  de test (GPU logiciel), ombres comprises.

- **Correctifs 1.4 (2026-12-15)** :
  - plafond physique (`ROOM.height + 0,2`) : les objets lancés vers le haut
    rebondissent au lieu de traverser ;
  - murs épaissis à **0,4 m**, poteaux d'angle, façade découpée autour de la
    porte (2 panneaux + linteau) ; plus de tunneling aux coins ;
  - objets de test au sol supprimés (`spawnLooseObjects` retiré) ;
  - `PhysicsWorld.contain()` : filet anti-tunneling après chaque pas ;
  - porte vitrée avec corps physique mobile (bloquante fermée, escamotée
    ouverte) ; ouverture auto à l'approche du joueur ;
  - `resolveCircle` étendu à l'extérieur (`CITY`) : le joueur peut sortir et
    marcher dans la rue, retour uniquement par la porte ;
  - `game.spawnTestBox(...)` : outil de test pour les lancers (console).
- **Clients venus de la ville (1.4)** : apparition en fondu au bout du trottoir
  (`±33,5 m`), entrée par la porte, sortie par la porte puis marche jusqu'à la
  limite de la ville et **fondu** (`removeMe` à opacité 0). Vérifié en
  simulation : entrée ~15 s, sortie du magasin ~16 s, retrait total ~28 s ;
  `canNextDay()` passe à `true` même avec 6 marcheurs encore dehors.
- **Textures photo (1.4)** : Poly Haven CC0 intégrées en data URI (sol, murs,
  bois, briques, trottoir, route) + relief dérivé. Bundle ≈ 3,1 Mo ;
  démarrage sans erreur console, ~49 textures GPU, ~527 draw calls avec la ville.
- **Ville + ciel (1.4)** : rue, trottoirs, passages piétons, 6 immeubles,
  mobilier urbain, 4 voitures avec passagers ; ciel qui évolue de 9:00 à 19:00
  (soleil, étoiles, brouillard, lampadaires et phares). Vérifié en captures :
  plein jour, crépuscule (18:41) et nuit.
- Simulation longue (5 000 pas ≈ 250 s, `?fast`) : aucune exception, fin de
  journée puis `nextDay()` OK (loyer déduit, compteurs remis à zéro).
- **1.4.1 — réglages Échap + performances** (vérifié en navigateur) :
  - menu complet (FPS, limite 30→144/illimité, qualité auto, échelle,
    ombres, FOV, head-bob, volume/muet, sensibilité, inversion Y, reset) ;
  - pause réelle : `game.time` n'avance plus menu ouvert, reprend à la
    fermeture ; la perte de pointer lock ouvre le menu ;
  - limiteur mesuré : 30 → 29,1 FPS, 60 → 57,1 FPS, illimité → ~51 FPS
    (GPU logiciel de test) ; FPS/mes/draw calls affichés ;
  - persistance `localStorage` vérifiée (volume, ombres, FPS, muet via `M`) ;
  - ombres : `off` coupe la passe, tailles 512/1024/2048, `autoUpdate`
    seulement en « Haute », VR non touchée ;
  - fusion de géométries : ~448 draw calls à la porte (contre ~527 avant),
    voitures/décor intacts (captures) ;
  - fin de journée puis `nextDay()` rejoués avec la nouvelle boucle OK.
- **Portage natif — socle phase 0 (2026-12-16, compilé dans Unity 6 + release `native-v0.1.0`)** :
  - `/shared/*.json` extraits de `src/config.js` (10 produits, 10 recettes,
    15 meubles, 50 réglages) + 6 textures photo `.jpg` dans
    `native/SupermarcheVR/Assets/Art/Textures/Photo/` (Poly Haven CC0) ;
  - projet Unity 6 : `SharedData.cs` (contrat JSON vérifié clé par clé :
    126 clés), `SaveSystem.cs` (3 slots, `.bak`, export/import),
    `LocalSettings.cs`, `UpdateChecker.cs` (SemVer + `version.json` en ligne),
    `InviteCode.cs` (`SM-XXXXXX`), `GameBootstrap.cs` (scène Main phase 0),
    `ProjectSetup.cs` (crée `Main.unity` + Build Settings + sync `/shared`) ;
  - `MultiplayerManager.cs` : UGS Auth anonyme + Lobby privé + Relay DTLS +
    Netcode/UnityTransport (hôte/invité, heartbeat salon, nettoyage en cas
    d'échec, `ProtocolVersion = 1`) ;
  - `version.json` racine + copie Pages dans `deploy-pages.yml` ;
  - lanceur/updater Windows `.NET 8` (`native/windows-launcher`) : version.json
    → zip → SHA-256 → `%LOCALAPPDATA%\SupermarcheVR\versions\<v>\` → rollback
    naturel → `SupermarcheVR.exe` ;
  - workflows `native-validate.yml` (push, sans secret) et
    `native-release.yml` (tags `native-v*`, GameCI Windows + APK unique Quest,
    lanceur, release + commit `version.json`) ; `tools/make-version.mjs` ;
  - vérifié localement : `extract-shared --check/--sync`, `extract-textures
    --check`, `verify-native` (126 clés JSON, 15 fichiers C#, manifeste,
    version.json), `make-version` sur artefacts test, lanceur Windows publié
    + flux MAJ/hors-ligne testé, compilation à blanc C# (stubs Unity/UGS,
    0 erreur) ; **reste à compiler dans Unity 6, lier UGS et tester sur
    matériel réel**.

À faire / pistes :
- Tester ces correctifs sur un vrai casque (Quest 2/3, Rift S) — impossible en
  automatisation ; l'émulateur IWER ne reflète ni les performances ni le
  contexte navigateur.
- Téléport, vignette, fondu sur snap turn (non implémentés).
- Poke (toucher un panneau à la main), prise de proximité, barre de
  construction au poignet, audio spatialisé.
- Optimisations Quest : instancing des produits, LOD clients, fusion des
  statiques ; mesurer avec `?vrdebug`.
- `Setup.exe` (lanceur léger ouvrant Chrome/Edge) pour la distribution PC.
- Ajouter l'ami comme collaborateur si le dépôt repasse privé (sinon il est public).
- OTA / service worker pour la version web.

---

## 12. Historique court

- `1d2864d` — version initiale, build portable PC.
- `cf8720c` — physique Cannon-es, construction, prix libres, paiements, portique.
- `2a7d98f` — workflow GitHub Pages + commandes ZQSD explicites.
- `722b5ea` — relance du déploiement Pages (Pages activé).
- `645512c` — ajout de ce fichier `AGENTS.md`.
- `324fe5f` — grosse mise à jour du jeu (physique, clients, modèles, UI, portes).
- `c55704a` — correctif : clients bloqués au seuil de la porte + fin de
  journée / bouton « JOUR SUIVANT ».
- `c65cd0b` — redéploiement forcé (cache `v=20261209c`).
- `835a460` — bascule la page racine et `dist/` sur le build mono-fichier
  « 1.2 » fourni par l'utilisateur.
- (ce commit) — 1.2 : correctifs porte/fin de journée réappliqués + démarrage VR
  fiabilisé (bouton toujours actif, `requestSession` dégradé, détection
  iframe/Quest, `session.end`) ; `AGENTS.md` documente la locomotion gorilla VR
  et le dépannage Quest.
- (commit suivant) — VR calquée sur le `VRButton` de three.js (aucune feature
  obligatoire), diagnostic copiable dans l'overlay, détection WebView, page de
  test `webxr-test.html` déployée pour isoler navigateur/appareil vs jeu.
- (ce commit) — gros correctif VR du bundle : sticks fonctionnels + 3 modes de
  locomotion, menu de réglages VR, HUD/toasts flottants, `?vrdebug`, coup
  accidentel corrigé, poussée des mains filtrée, lancer depuis la main,
  `forceRelease` complet, occlusion murs/comptoir, escalade au-dessus des
  gondoles, pose conservée à l'entrée/sortie VR, pause hors session,
  `camera.near/far` réduits ; `AGENTS.md` réécrit (bundle = source de vérité).
- (ce commit) — **1.3 Gorilla Tag** : sticks désactivés en VR (ni déplacement
  ni rotation), `locomotion = 'gorilla'`, corps visible sans jambes posé au sol
  (`makeGorillaBody` + `updateBodyPose`), contact des mains abaissé à 0,85 m,
  menu VR réduit (haptique / main dominante / fovéation / recentrage), textes
  de l'overlay et toasts mis à jour ; `index.html` recopié dans `dist/`.
- (ce commit) — **passe graphismes/animations** : bump maps procédurales
  (`canvasBump`) sur sol/murs/bois, environnement réfléchissant PMREM sur les
  métaux et le verre, halos additifs sous les néons, poussière en suspension,
  nuages qui dérivent et arbres qui se balancent (`updateAtmosphere`), ombres
  douces PCF (PC uniquement, coupées en VR), head-bob + FOV de course côté PC,
  respiration/inclinaison/regard des clients (`parts.torso`), compteur
  d'argent animé et vignette CSS.
- Release **v1.3.0** publiée avec le bundle à jour (téléchargement direct).
- `6435d2e` — **1.4** : physique fiabilisée (plafond, murs 0,4 m, façade
  autour de la porte, `contain()`), porte vitrée physique avec ouverture auto,
  sortie du joueur dans la rue (`CITY`), clients venus de la ville avec fondu
  d'apparition/disparition, textures photo Poly Haven en data URI (+ relief),
  décor de quartier (immeubles, mobilier, 4 voitures avec passagers) et ciel
  jour/nuit animé branché sur l'heure du jeu ; `AGENTS.md` + `CREDITS.md` mis à
  jour, `index.html` recopié dans `dist/`.
- (dernier commit web) — **1.4.1** : menu **Échap** (FPS, limiteur 30→144/illimité,
  qualité adaptative, échelle de rendu, ombres, FOV, head-bob, volume/muet,
  sensibilité, inversion Y, reset) avec pause et `localStorage` ; boucle
  refondue (limiteur de FPS, ombres une image sur deux, compteur FPS/mes/draw
  calls, mode 20 FPS menu ouvert) ; pixel ratio plafonné à 1,5 et adaptatif
  55–100 % ; fusion de géométries du décor et des voitures (~80 draw calls) ;
  audio avec volume réglable ; `index.html` recopié dans `dist/`.
- (ce commit) — **portage natif, socle phase 0** : `/shared/*.json` +
  textures photo extraites, projet Unity 6 (`Core`, `Net`, `GameBootstrap`,
  `ProjectSetup`), sauvegarde/réglages JSON, vérification `version.json`,
  multijoueur UGS (auth anonyme + Lobby + Relay + Netcode), lanceur Windows
  `.NET 8`, workflows `native-validate` / `native-release`, `version.json`
  déployé sur Pages ; web figé en 1.4.1. Non compilé dans Unity localement
  (outillage absent) — première compilation à faire dans Unity 6 / CI.
