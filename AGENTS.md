# AGENTS.md — Supermarché VR

> 🛑 **À LIRE AVANT CHAQUE PROMPT / INTERVENTION** — Ce fichier est la source de
> vérité du projet. Tout agent doit le lire **en entier au début de chaque
> demande**, avant de modifier du code, puis le **mettre à jour après chaque
> push**. Ne jamais supposer l'état du projet sans l'avoir relu.

> Guide destiné aux agents de codage. Il décrit **l'état réel** du projet, les
> contraintes à respecter et les pièges connus. Tiens-le à jour après chaque
> changement important (fonctionnalité, déploiement, commande).

Dernière mise à jour : 2026-12-09 (branche `main`, arbre propre). Voir §12 pour l'historique.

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

Le code source est **modulaire** (`src/`), mais un build script réunit tout dans
l'unique fichier `dist/supermarche-vr.html`.

---

## 2. Contraintes absolues (ne pas casser)

1. **Aucun code réseau dans le jeu.** Pas de `fetch`, pas de WebSocket, pas de
   serveur applicatif, pas d'API. Le jeu tourne 100 % en local dans le
   navigateur. `server.mjs` est **uniquement** un serveur de fichiers statiques
   pour le développement ; il ne fait partie d'aucune logique de jeu.
2. **Chemins relatifs obligatoires** dans `index.html`, `style.css` et `src/` :
   `./style.css`, `./vendor/…`, `./src/main.js`. **Jamais** de `/` en tête, car
   le site est servi sous `https://ixarx-nice.github.io/supermarkevr/`.
3. **Dépendances vendoriées** (aucun CDN) : `vendor/three.module.js`
   (Three.js r160) et `vendor/cannon-es.js` (Cannon-es 0.20.0, MIT), résolues via
   l'import map de `index.html` (`"three"`, `"cannon-es"`).
4. **Toujours régénérer le build mono-fichier** après avoir touché `index.html`,
   `style.css` ou `src/` : `npm run build:single`. Le fichier `dist/` est versionné.
5. **UI et textes en français.** Le public est francophone.
6. **Ne jamais committer de token/secret.** `.gitignore` exclut `.env`, les logs, etc.

---

## 3. Commandes utiles

```bash
npm start                 # serveur statique dev sur http://localhost:8000
npm run build:single      # régénère dist/supermarche-vr.html (hors-ligne)
node --check src/*.js     # vérif syntaxe (à lancer après édition)
```

Test rapide : ouvrir `http://localhost:8000/?fast` → journées courtes,
livraisons et clients accélérés.

---

## 4. Dépôt et déploiement

- Dépôt : `https://github.com/IXARX-nice/supermarkevr` — **public**, branche `main`.
- **GitHub Pages** (en ligne, HTTPS, WebXR OK) :
  **https://ixarx-nice.github.io/supermarkevr/**
  - Le site déployé est l'app **modulaire** (racine = `index.html`).
  - Le build mono-fichier reste téléchargeable à `/dist/supermarche-vr.html`.
- Workflow : `.github/workflows/deploy-pages.yml`
  - se déclenche sur `push` vers `main` (et `workflow_dispatch`) ;
  - copie `index.html`, `style.css`, `src/`, `vendor/`, `dist/`,
    `webxr-test.html` dans `_site/`, puis déploie via `actions/deploy-pages` ;
  - nécessite Pages activé en **Source = GitHub Actions** (déjà fait).
- **Release** : `v1.0.0` contient `supermarche-vr.html` en pièce jointe.
- **Cache** : GitHub Pages sert tout en `Cache-Control: max-age=600` (10 min).
  `index.html` référence donc `style.css?v=…` et `src/main.js?v=…` :
  **incrémenter cette version** (`v=AAAAMMJJx`) à chaque déploiement notable, et
  pour forcer un rafraîchissement immédiat ouvrir l'URL avec un paramètre
  (`…/supermarkevr/?v=1`). Un simple `Ctrl+Shift+R` fonctionne aussi.
- La VR exige un **contexte sécurisé** : HTTPS (Pages) ou `localhost`.
- **⚠️ Build actuellement servi (2026-12-09)** : `index.html` **et**
  `dist/supermarche-vr.html` sont le build mono-fichier « 1.2 » fourni par
  l'utilisateur (standalone, aucune référence externe). `src/` reste la base
  modulaire mais **ne pilote plus la page racine** tant que l'ancien
  `index.html` modulaire n'est pas restauré (visible dans l'historique git).
  Ce build 1.2 **contient désormais** les correctifs porte/fin de journée de
  `c55704a`, réappliqués directement dans le standalone, ainsi que les
  correctifs de démarrage VR (bouton toujours actif, options dégradées,
  détection iframe/Quest). Ne pas relancer `npm run build:single` sans décider
  quoi garder.

> Pour pousser : le PAT n'est **pas** stocké dans le dépôt. Utiliser un fichier
> temporaire hors du dépôt puis le supprimer (voir §10).

---

## 5. Architecture et responsabilités

Ordre des modules pour le build mono-fichier (`tools/build-single.mjs`,
`MODULE_ORDER`) — les imports sont retirés, tout partage un même scope :

```
config → textures → models → physics → world → ui → audio → customers → game → player → main
```

| Fichier | Rôle |
| --- | --- |
| `index.html` | overlay de démarrage (boutons PC / VR), HUD HTML, import map |
| `style.css` | styles overlay, HUD, réticule, toast |
| `src/config.js` | produits, `TUNING`, géométrie (`ROOM`, `COUNTER`, `SHELF`, `SHELF_SLOTS`), waypoints |
| `src/textures.js` | textures procédurales (sol, murs, étiquettes, posters, argent) |
| `src/models.js` | modèles low-poly : personnes détaillées, caisses centrées, gondoles |
| `src/physics.js` | `PhysicsWorld` Cannon-es : sol/murs/comptoir statiques, objets dynamiques, grab/release/throw, poussée des mains |
| `src/world.js` | magasin, façade, comptoir, **portique antivol** (`refs.antitheft`), scanner de caisse (`refs.scanner`), décor, lumières |
| `src/ui.js` | panneaux 3D canvas : HUD monde, terminal, caisse/étiquette, éditeur de prix, paiement, aide |
| `src/audio.js` | sons synthétisés (aucun asset audio) |
| `src/customers.js` | `CustomerManager` + `Customer` : IA, file, voleurs furtifs, portique, blocage |
| `src/game.js` | état global, économie, commandes/livraisons, ventes, construction, journées, collisions |
| `src/player.js` | contrôles PC (`ZQSD`/WASD/flèches) + XR, raycast, hover, grab/throw, construction |
| `src/main.js` | renderer, WebXR, boucle, HUD HTML, boutons PC/VR |
| `webxr-test.html` | page de diagnostic WebXR autonome (sans jeu), déployée à la racine |
| `server.mjs` | serveur statique de dev uniquement |
| `tools/build-single.mjs` | assemble Three + Cannon + modules en un HTML unique |
| `vendor/` | Three.js et Cannon-es vendoriés |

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

### Construction libre (`src/game.js`, `src/player.js`)
- `B` (PC) ou terminal → `toggleBuildMode()`. Fantôme au sol, aimanté au pas de
  `TUNING.buildStep = 0.5`. `R` = rotation 90°, `Échap` = quitter.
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
- **Sortie fiable** : `exitPath()` garde son point final dans la largeur de la
  porte (`exitX` borné à ±1,05 m) et `resolveCircle` ne renvoie jamais un client
  déjà dehors vers l'intérieur. Un chien de garde recadre en plus tout client
  bloqué sur le seuil au bout de 2 s. À 19:00, `customers.closeShop()` vide la
  file et force les derniers clients à sortir (sinon « JOUR SUIVANT » restait
  bloqué). Filet ultime : 20 s après `dayOver`, les clients restants sont
  éjectés.

---

## 7. Réglages (`src/config.js`)

Valeurs actuelles notables : `startMoney 200`, `rent 60`, `shelfCost 140`,
`orderSize 6`, `daySeconds 240` (9:00→19:00), `thiefChance 0.16`,
`priceFairness 1.7`, `scannerZ −9.9`, `scannerStun 0.85`, `buildStep 0.5`,
`securityBonus 12`, `crateMass 3.2`, `SHELF.capacity 12`.
Géométrie : `ROOM` ±9 × ±12, murs H 4.4 ; spawn joueur `(0.4, 10.1)`.

---

## 8. Commandes joueur

PC : `ZQSD`/`WASD`/flèches (Maj = courir), souris (ou clic+glisser),
clic gauche = interagir/scanner/frapper, `E` prendre/lâcher, `F` lancer,
`B` construire, `R` tourner, `Échap` quitter la construction, `O` panneau, `M` son.

VR (**locomotion « gorilla »**, build 1.2) : pas de jambes. Baissez les mains
vers le sol et poussez pour avancer — l'élan continue un peu après avoir lâché.
**Murs et meubles se grimpent** en posant les mains sur une paroi ; un **geste
rapide vers le bas** déclenche un petit saut. Stick droit = tourner par crans.
Gâchette = interagir / placer / reposer un produit, ou **frapper un client pour
lui voler son portefeuille** (attention à la réputation). Poignée = prendre et
lancer. Le **terminal** permet de choisir gondoles, mobilier et décorations,
puis de les placer, les tourner ou les supprimer.
Le PC garde les contrôles classiques ci-dessus (aucune locomotion gorilla).

---

## 9. Debug et tests

- `?fast` : `daySeconds = 70`, `deliveryTime = 2`, `spawnMin/Max = 3/5`.
- Globals : `window.game`, `window.player`, `window.audio`.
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
- Le build mono-fichier retire les `import`/`export` : **l'ordre des modules
  compte**. Ajouter un module ⇒ l'insérer dans `MODULE_ORDER` avant ses
  dépendances.
- Three.js/Cannon sont vendoriés : ne pas réintroduire d'import CDN.
- Un nouveau panneau 3D se déclare via `game.panels` + `game.addTarget(mesh)`.
- Les caisses ont leur origine **au centre** (indispensable pour Cannon).
- Ne pas mettre de `fetch`/WebSocket dans le jeu, même pour du « debug ».
- Tokens : écrire un PAT dans un fichier temporaire **hors du dépôt** (ex.
  `/tmp/opencode/gh_token`), l'utiliser via un credential helper `store`, puis
  **supprimer** le fichier. Ne jamais l'écrire dans `.git/config`.

---

## 11. État d'avancement

Fait et vérifié (navigateur, build modulaire **et** mono-fichier, sans erreur
console) :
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

À faire / pistes :
- Tester la VR sur un vrai casque (Rift S / Quest) — impossible en automatisation.
- Peaufiner l'UX de construction en VR.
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
