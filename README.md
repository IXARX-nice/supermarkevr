# 🛒 Supermarché VR

Un petit jeu de gestion de supérette, inspiré de *Supermarket Simulator*.
Interface et textes en français. **Un seul code** pour PC, PC VR (OpenXR) et Meta Quest.

> Aucun serveur de jeu, aucune base de données, aucun compte : tout tourne dans le
> navigateur. Le petit serveur fourni ne sert qu'à livrer les fichiers statiques.

**Priorité actuelle : le PC.** La version PC se lance sans installation, à partir
d'un seul fichier. Un `Setup.exe` est prévu plus tard (voir plus bas).

---

## 🚀 Lancer le jeu sur PC

### Version portable (recommandée pour l'instant)

1. Récupérez `supermarche-vr.html` (dans `dist/` ou dans les Releases GitHub).
2. Double-cliquez dessus.
3. C'est tout : le jeu s'ouvre dans le navigateur, **hors-ligne**, sans serveur.

Fonctionne sous Windows, macOS et Linux. Aucun compte, aucun installateur.
Windows peut afficher un avertissement au premier lancement d'un fichier
téléchargé : choisissez « Conserver » puis « Ouvrir quand même ».

> La VR n'est **pas** disponible en `file://`. Pour la VR, passez par la version
> servie sur `localhost` ou en HTTPS (voir plus bas).

Pour régénérer le fichier portable après une modification :

```bash
npm run build:single
# → dist/supermarche-vr.html
```

### Version développement (navigateur)

```bash
npm start
# puis ouvrir http://localhost:8000
```

Ou sans Node :

```bash
python3 -m http.server 8000
```

### Installation PC prévue : Setup.exe

La distribution PC passera ensuite par un **installateur Windows** : un lanceur
léger qui démarre le jeu et ouvre **Chrome/Edge**. La VR restera dans le
navigateur (WebXR), donc aucune perte de compatibilité.

- **Maintenant** : portable uniquement (un fichier HTML, double-clic).
- **Ensuite** : `Setup.exe` + raccourci dans le menu Démarrer.
- **Mises à jour** : via GitHub Releases (OTA), sans réinstaller.

---

## 🥽 VR (Quest et PC VR)

### Meta Quest

WebXR impose un **contexte sécurisé**. Le plus simple, en USB :

```bash
adb reverse tcp:8000 tcp:8000
```

1. Activez le mode développeur et le débogage USB sur le casque.
2. Branchez le Quest au PC.
3. Lancez `npm start` sur le PC.
4. Dans le navigateur du Quest, ouvrez **http://localhost:8000**.
5. Cliquez sur **ENTRER EN VR**.

Alternative sans USB : servez le dossier en **HTTPS** (reverse proxy, tunnel…)
puis ouvrez l'URL HTTPS depuis le casque.

### PC VR

Démarrez votre runtime OpenXR (SteamVR, Meta Quest Link…), puis dans
**Chrome ou Edge** sur le PC, ouvrez `http://localhost:8000` et cliquez sur
**ENTRER EN VR**. Un casque branché et un navigateur compatible WebXR sont
nécessaires.

---

## 🎮 Commandes

### PC (souris + clavier)

| Action | Commande |
| --- | --- |
| Se déplacer | `WASD` / flèches (`Maj` = courir) |
| Regarder | Souris (capturée) — sinon **clic maintenu + glisser** |
| Interagir / scanner / frapper | Clic gauche |
| Prendre / lancer un objet | `E` pour prendre / lâcher, `F` pour lancer |
| Prendre / reposer un produit | Clic sur un produit du rayon ; gâchette / clic avec le produit en main près d'une gondole |
| Construire / déplacer / supprimer un meuble | `B` puis clic ; `R` pour tourner ; `Échap` pour quitter |
| Choisir gondole, mobilier ou déco | Terminal → **CONSTRUCTION** → catalogue (9 choix) |
| Supprimer un meuble acheté | Terminal → **SUPPRIMER** puis clic : **80 %** du prix remboursé |
| Tourner le panneau OUVERT/FERMÉ | `O` (ou visez-le et cliquez) |
| Couper le son | `M` |

Si le navigateur refuse de capturer la souris, le jeu bascule automatiquement
en mode **glisser pour regarder** : maintenez le clic et déplacez la souris.
Un clic sans déplacement reste une interaction.

### VR (Quest / PC VR)

| Action | Commande |
| --- | --- |
| Se déplacer | Stick gauche |
| Tourner | Stick droit (rotation par crans) |
| Interagir / scanner / frapper / placer | Gâchette |
| Prendre / lâcher / lancer un objet | Poignée (grip) |
| Prendre / reposer un produit | Gâchette sur un produit du rayon ; gâchette avec le produit près d'une gondole |
| Construire / tourner / supprimer | Terminal (boutons CONSTRUCTION, TOURNER, SUPPRIMER) |
| Commander / changer de jour | Viser le terminal et appuyer sur la gâchette |

---

## 🕹️ Boucle de jeu

1. **Ouvrez le magasin** : tournez le panneau OUVERT/FERMÉ à l'entrée
   (ou utilisez le terminal près de la caisse).
2. **Commandez des produits** au terminal : une caisse arrive sur le quai de
   livraison au fond du magasin.
3. **Prenez la caisse** (poignée / `E`) : la physique la suit. **Approchez-la
   d'une étagère** puis appuyez sur la gâchette / cliquez pour la vider en
   rayon. Vous pouvez aussi prendre un produit exposé et le reposer sur une
   gondole, pousser ou lancer les objets libres. Un objet lancé assez fort
   renverse les clients (ragdoll) !
4. **Construisez et décorez** : `B` sur PC (ou terminal → CONSTRUCTION) ouvre
   le catalogue : gondole standard, **premium** (24 places), **vitrine
   fraîcheur** (18 places), plante, tapis, banc, chevalet promo, comptoir
   d'appoint et caddie déco. Visez, tournez avec `R`, puis cliquez pour
   placer, déplacer ou supprimer. Toute suppression d'un meuble acheté
   rembourse **80 %** de son prix ; les gondoles de départ ne rapportent rien.
5. **Encaissez** : les clients se placent en file. Scannez chaque article posé
   sur le comptoir, choisissez **CARTE** (montant exact, refusé si supérieur au
   total) ou **ESPÈCES** (billets 10/5/1 et pièces 10c/5c/1c, avec rendu).
6. **Surveillez le portique antivol** : les voleurs ne sont pas révélés à
   l'entrée. C'est le portique à la sortie qui scanne les articles non payés.
   Attrapez alors le voleur avant qu'il ne quitte le magasin.
7. À **19:00**, la journée se termine. Fermez le magasin, attendez que les
   clients partent, puis passez au jour suivant (le loyer est débité).

Astuce : le prix de chaque étagère est libre et **sans plafond** (par exemple
`1,46` ou `95786566,56`). Les clients jugent le prix en secret : à peu près une
chance sur deux d'acheter quand le prix vaut le double du prix de base.

---

## 🧱 Structure du projet

```
index.html            interface de démarrage + HUD HTML (mode PC)
style.css             styles de l'overlay, du HUD et du réticule
server.mjs            serveur statique minimal (aucun backend de jeu)
vendor/three.module.js Three.js r160 (copie locale, aucune dépendance CDN)
vendor/cannon-es.js   Cannon-es 0.20 (physique, licence MIT)
dist/
  supermarche-vr.html version portable mono-fichier (double-clic)
src/
  config.js           produits, économie, dimensions, réglages
  textures.js         textures procédurales (sol, murs, étiquettes, panneaux…)
  models.js           modèles low-poly (clients, caisses, étagères)
  physics.js          monde Cannon-es (caisses, poussée des mains, lancer)
  world.js            magasin, façade, comptoir, portique, éclairage, décor
  ui.js               panneaux 3D dessinés au canvas (terminal, HUD, caisse…)
  audio.js            sons synthétisés (aucun fichier audio externe)
  customers.js        IA clients / file d'attente / voleurs / portique
  game.js             état du jeu, économie, ventes, construction, journées
  player.js           contrôles PC + manettes XR, raycast, saisie
  main.js             démarrage du renderer, WebXR, boucle de jeu
tools/
  build-single.mjs    génère dist/supermarche-vr.html (hors-ligne)
```

Toutes les textures, tous les sons et tous les modèles sont **générés par code** :
le projet n'a besoin d'aucun asset externe.

---

## 🛠️ Développement

- `?fast` dans l'URL : journées plus courtes, livraisons et clients accélérés.
- Objets de debug exposés dans la console : `window.game`, `window.player`,
  `window.audio`.
- Le jeu n'enregistre rien : l'état repart de zéro à chaque rechargement.

### Pourquoi « sans serveur » ?

Le jeu est 100 % client. `server.mjs` ne fait que répondre à des requêtes
`GET` sur des fichiers statiques (HTML/JS/CSS). Il n'y a ni API, ni WebSocket,
ni sauvegarde côté serveur. N'importe quel hébergement statique (GitHub Pages,
Netlify, un simple dossier partagé…) suffit, à condition de servir le tout en
HTTPS pour la VR.

---

## 📦 GitHub et mises à jour

Le projet est destiné à un dépôt **public** :

- **Releases** : fichier portable à télécharger maintenant, `Setup.exe` plus tard.
- **GitHub Pages** : le jeu servi en HTTPS — pratique pour la VR sans `adb`.
- **OTA** : les mises à jour passeront par les Releases (et un service worker
  pour la version web), sans que les joueurs aient à réinstaller.

Un dépôt public permet aussi aux joueurs de signaler les bugs et de suivre
l'avancement (issues, milestones).
