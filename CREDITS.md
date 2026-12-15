# Crédits et licences — Supermarché VR

Le jeu est un **bundle mono-fichier** : toutes les bibliothèques et toutes les
images sont embarquées dans `index.html` (et sa copie
`dist/supermarche-vr.html`). Aucune ressource n'est chargée depuis le réseau au
runtime. Ce fichier recense les origines et les licences.

---

## Moteurs et bibliothèques

| Composant | Version | Licence | Source |
| --- | --- | --- | --- |
| [Three.js](https://threejs.org/) | r160 | MIT | `vendor/three.module.js`, inliné |
| [cannon-es](https://github.com/pmndrs/cannon-es) | 0.20.0 | MIT | `vendor/cannon-es.js`, inliné |

Les en-têtes de licence d'origine sont conservés dans le code inliné — ne pas
les supprimer lors d'une mise à jour.

---

## Textures photo (build 1.4)

Toutes les textures viennent de **[Poly Haven](https://polyhaven.com/textures)**
et sont publiées sous **CC0 1.0 Universal** (domaine public, attribution non
obligatoire — elle est fournie ici par courtoisie).

| Usage dans le jeu | Asset Poly Haven | Lien |
| --- | --- | --- |
| Sol du magasin | `floor_tiles_06` | https://polyhaven.com/a/floor_tiles_06 |
| Murs intérieurs (plâtre) | `white_plaster_02` | https://polyhaven.com/a/white_plaster_02 |
| Bois (comptoir, étagères) | `brown_planks_03` | https://polyhaven.com/a/brown_planks_03 |
| Façades des immeubles | `brick_wall_02` | https://polyhaven.com/a/brick_wall_02 |
| Trottoirs | `concrete_pavement` | https://polyhaven.com/a/concrete_pavement |
| Route | `asphalt_01` | https://polyhaven.com/a/asphalt_01 |

Transformations appliquées avant intégration (les originaux ne sont **pas**
redistribués) :

- téléchargement des cartes `diffuse` 1k / 2k depuis `dl.polyhaven.org` ;
- redimensionnement (512 px pour les textures de ville, 1024 px pour les
  textures vues de près) ;
- réencodage **JPEG qualité ~76–78**, 4:2:0 ;
- encodage **base64** dans `const PHOTO_TEX = { … }` (data URI
  `data:image/jpeg;base64,…`), juste avant `// ===== src/world.js =====` ;
- la carte de relief (`bumpMap`) est **dérivée à la volée** de la même image
  par `photoBump()` → `canvasBump()` (aucun fichier supplémentaire).

CC0 n'impose ni attribution ni partage à l'identique : ces textures peuvent
rester dans un dépôt public et dans les releases.

---

## Reste des visuels et du son

- Modèles, personnages, meubles, véhicules, enseignes, panneaux et HUD :
  **générés procéduralement** en Three.js / canvas dans le bundle (aucune
  ressource externe).
- Textures historiques (`makeFloorTexture`, `makeWallTexture`,
  `makeWoodTexture`, `makeBuildingTexture`, étiquettes produits, affiches) :
  également dessinées en canvas par le jeu.
- Sons : synthèse Web Audio (`AudioManager`), aucun fichier audio.

---

## Signaler un problème

Si une ressource a été intégrée par erreur sans respecter sa licence, ouvrir une
issue sur le dépôt : https://github.com/IXARX-nice/supermarkevr/issues
