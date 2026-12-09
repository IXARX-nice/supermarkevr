import * as THREE from 'three';
import {
  PRODUCTS,
  PRODUCT_BY_ID,
  TUNING,
  SHELF,
  SHELF_SLOTS,
  FURNITURE_BY_ID,
  FURNITURE_CATALOG,
  DELIVERY,
  QUEUE,
  ROOM,
  COUNTER,
  DOOR,
} from './config.js';
import { buildWorld } from './world.js';
import {
  buildShelfMesh,
  buildDecoMesh,
  createProductBox,
  createCrate,
  productMaterials,
} from './models.js';
import { CustomerManager } from './customers.js';
import { PhysicsWorld } from './physics.js';
import {
  CanvasPanel,
  drawHUD,
  drawTerminal,
  drawShelfTag,
  drawRegister,
  drawPayment,
  drawHelp,
} from './ui.js';
import { money, makePosterTexture } from './textures.js';

// Affiche générique au dos des gondoles (créée une seule fois).
let shelfBackTexture = null;
function shelfBackPosterTexture() {
  if (!shelfBackTexture) {
    shelfBackTexture = makePosterTexture(
      'SUPERMARCHÉ',
      [
        { text: 'Produits frais', size: 40 },
        { text: 'au meilleur prix', size: 40 },
        { text: 'Ouvert 9h — 19h', size: 30, gap: 44 },
      ],
      '#0f766e',
    );
  }
  return shelfBackTexture;
}

// ---------------------------------------------------------------------------
//  Étagère (état logique + visuel)
// ---------------------------------------------------------------------------
class Shelf {
  constructor(game, slot, catalog = SHELF, options = {}) {
    this.game = game;
    this.slot = slot;
    this.catalog = catalog;
    this.kind = 'shelf';
    this.width = catalog.width;
    this.height = catalog.height;
    this.depth = catalog.depth;
    this.capacity = catalog.capacity;
    this.tiers = catalog.tiers;
    this.cols = catalog.cols || 4;
    this.tagY = catalog.tagY ?? 1.7;
    this.style = catalog.style || 'standard';
    this.owned = false;
    this.product = null;
    this.stock = 0;
    this.price = 0;
    this.group = null;
    this.boxes = [];
    this.tagPanel = null;
    this.body = null;
    this.editingPrice = false;
    this.priceBuffer = '';
    this.priceError = '';
    this.paidPrice = options.paidPrice ?? 0;
    this.starter = !!options.starter;
    this.id = `shelf-${game.nextPlacedId++}`;
  }

  columnXs() {
    const n = Math.max(1, this.cols);
    if (n === 1) return [0];
    const usable = this.width - 0.55;
    return Array.from({ length: n }, (_, i) => -usable / 2 + (usable * i) / (n - 1));
  }

  install() {
    if (this.owned) return;
    const mesh = buildShelfMesh(this.catalog);
    this.group = mesh.group;
    this.group.position.set(this.slot.x, 0, this.slot.z);
    this.group.rotation.y = this.slot.rot || 0;
    this.group.userData.shelfRef = this;
    this.game.scene.add(this.group);
    this.tierY = mesh.tierY;

    // affiche promotionnelle au dos de la gondole (visible depuis l'entrée)
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(1.5, this.width * 0.62), 1.0),
      new THREE.MeshStandardMaterial({ map: shelfBackPosterTexture(), roughness: 0.9 }),
    );
    poster.position.set(0, 1.45, -this.depth / 2 - 0.022);
    poster.rotation.y = Math.PI;
    this.group.add(poster);

    const cols = this.columnXs();
    for (let tier = 0; tier < this.tiers; tier++) {
      for (let col = 0; col < this.cols; col++) {
        const box = createProductBox(PRODUCTS[0]);
        box.position.set(cols[col], this.tierY[tier] + 0.2, 0.1);
        box.rotation.y = (Math.random() - 0.5) * 0.12;
        box.visible = false;
        box.userData.interactable = {
          kind: 'shelfItem',
          object: box,
          shelf: this,
          index: this.boxes.length,
        };
        this.group.add(box);
        this.boxes.push(box);
      }
    }

    // étiquette de prix interactive (assez grande pour le pavé numérique VR)
    const panel = new CanvasPanel({
      width: 0.8,
      height: 0.6,
      pixelWidth: 512,
      pixelHeight: 384,
      draw: (ctx, p) => drawShelfTag(p, this),
    });
    panel.mesh.position.set(0, this.tagY, this.depth / 2 + 0.04);
    this.group.add(panel.mesh);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.64, 0.02),
      new THREE.MeshStandardMaterial({ color: '#1c2430', roughness: 0.8 }),
    );
    frame.position.set(0, this.tagY, this.depth / 2 + 0.025);
    this.group.add(frame);

    this.tagPanel = panel;
    this.owned = true;
    this.game.panels.push(panel);
    this.game.addTarget(panel.mesh);

    // masque les repères au sol proches de la gondole
    for (const pad of this.game.refs.slotPads) {
      if (Math.hypot(pad.position.x - this.slot.x, pad.position.z - this.slot.z) < 1.7) {
        pad.visible = false;
      }
    }

    if (this.game.physics) {
      this.body = this.game.physics.addStaticBox(
        this.slot.x,
        this.height / 2,
        this.slot.z,
        this.width / 2,
        this.height / 2,
        this.depth / 2,
        this.slot.rot || 0,
      );
    }
    this.updateVisuals();
  }

  assignProduct(product, stock = 0) {
    this.product = product;
    if (product) {
      this.price = product.price;
      for (const box of this.boxes) {
        box.material = productMaterials(product);
      }
    }
    this.stock = Math.min(this.capacity, stock);
    this.updateVisuals();
    this.redrawTag();
  }

  addStock(n) {
    this.stock = Math.min(this.capacity, this.stock + n);
    this.updateVisuals();
    this.redrawTag();
    this.game.redrawTerminal();
  }

  removeStock(n = 1) {
    this.stock = Math.max(0, this.stock - n);
    this.updateVisuals();
    this.redrawTag();
    this.game.redrawTerminal();
  }

  updateVisuals() {
    for (let i = 0; i < this.boxes.length; i++) {
      const box = this.boxes[i];
      const visible = this.product !== null && i < this.stock;
      box.visible = visible;
      // Les boîtes invisibles ne doivent pas intercepter le rayon de visée.
      if (visible) this.game.addTarget(box);
      else this.game.removeTarget(box);
    }
  }

  adjustPrice(delta) {
    if (!this.product) return;
    this.setPrice(this.price + delta);
    this.game.audio.click();
  }

  setPrice(value) {
    if (!this.product) return;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return;
    // pas de plafond : un prix absurde est autorisé (et le client décidera).
    this.price = Math.round(n * 100) / 100;
    this.priceError = '';
    this.redrawTag();
    this.game.redrawTerminal();
  }

  openPriceEditor() {
    if (!this.product) return;
    this.editingPrice = true;
    this.priceError = '';
    this.priceBuffer = this.price.toFixed(2).replace('.', ',');
    this.game.priceEditing = true;
    this.game.audio.click();
    this.redrawTag();
  }

  closePriceEditor(apply = false) {
    if (!this.editingPrice) return;
    if (apply) {
      const raw = this.priceBuffer.replace(/\s/g, '').replace(',', '.');
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) {
        this.priceError = 'PRIX INVALIDE';
        this.redrawTag();
        this.game.audio.denied();
        return;
      }
      this.price = Math.round(value * 100) / 100;
    }
    this.editingPrice = false;
    this.priceBuffer = '';
    this.priceError = '';
    this.game.priceEditing = false;
    this.game.audio.place();
    this.redrawTag();
    this.game.redrawTerminal();
  }

  pressPriceKey(key) {
    if (!this.editingPrice) return;
    this.priceError = '';
    if (key === 'back') {
      this.priceBuffer = this.priceBuffer.slice(0, -1);
    } else if (key === 'clear') {
      this.priceBuffer = '';
    } else if (key === ',' || key === '.') {
      if (!this.priceBuffer.includes(',')) this.priceBuffer += ',';
    } else if (/^[0-9]$/.test(key)) {
      if (this.priceBuffer.replace(/[^0-9]/g, '').length < 12) {
        this.priceBuffer += key;
      }
    }
    this.redrawTag();
  }

  updateTransform(x, z, rot) {
    this.slot.x = x;
    this.slot.z = z;
    this.slot.rot = rot;
    if (this.group) {
      this.group.position.set(x, 0, z);
      this.group.rotation.y = rot;
    }
    if (this.body && this.game.physics) {
      this.game.physics.moveStatic(this.body, x, this.height / 2, z, rot);
    }
    if (this.tagPanel) {
      this.tagPanel.mesh.updateMatrixWorld(true);
    }
  }

  redrawTag() {
    if (this.tagPanel) this.tagPanel.redraw();
  }

  dispose() {
    if (!this.owned) return;
    for (const box of this.boxes) this.game.removeTarget(box);
    if (this.tagPanel) {
      this.game.removeTarget(this.tagPanel.mesh);
      const i = this.game.panels.indexOf(this.tagPanel);
      if (i >= 0) this.game.panels.splice(i, 1);
      this.tagPanel = null;
    }
    if (this.body) {
      this.game.physics.removeStatic(this.body);
      this.body = null;
    }
    if (this.group?.parent) this.group.parent.remove(this.group);
    this.group = null;
    this.owned = false;
  }
}

// ---------------------------------------------------------------------------
//  Mobilier de décoration plaçable
// ---------------------------------------------------------------------------
class Furniture {
  constructor(game, slot, catalog, options = {}) {
    this.game = game;
    this.slot = slot;
    this.catalog = catalog;
    this.kind = 'deco';
    this.width = catalog.width;
    this.height = catalog.height;
    this.depth = catalog.depth;
    this.owned = false;
    this.group = null;
    this.body = null;
    this.paidPrice = options.paidPrice ?? 0;
    this.starter = !!options.starter;
    this.id = `deco-${game.nextPlacedId++}`;
  }

  install() {
    if (this.owned) return;
    const group = buildDecoMesh(this.catalog);
    group.position.set(this.slot.x, 0, this.slot.z);
    group.rotation.y = this.slot.rot || 0;
    group.userData.furnitureRef = this;
    this.game.scene.add(group);
    this.group = group;
    this.owned = true;
    if (this.catalog.solid && this.game.physics) {
      this.body = this.game.physics.addStaticBox(
        this.slot.x,
        this.height / 2,
        this.slot.z,
        this.width / 2,
        this.height / 2,
        this.depth / 2,
        this.slot.rot || 0,
      );
    }
  }

  updateTransform(x, z, rot) {
    this.slot.x = x;
    this.slot.z = z;
    this.slot.rot = rot;
    if (this.group) {
      this.group.position.set(x, 0, z);
      this.group.rotation.y = rot;
    }
    if (this.body && this.game.physics) {
      this.game.physics.moveStatic(this.body, x, this.height / 2, z, rot);
    }
  }

  dispose() {
    if (!this.owned) return;
    if (this.body) {
      this.game.physics.removeStatic(this.body);
      this.body = null;
    }
    if (this.group?.parent) this.group.parent.remove(this.group);
    this.group = null;
    this.owned = false;
  }
}

// ---------------------------------------------------------------------------
//  Jeu
// ---------------------------------------------------------------------------
export class Game {
  constructor({ scene, camera, renderer, audio }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.audio = audio;
    this.player = null;

    this.money = TUNING.startMoney;
    this.day = 1;
    this.dayTime = 0;
    this.isOpen = false;
    this.dayOver = false;
    this.daySummary = null;
    this.closingTimer = 0;
    this.stats = { served: 0, thievesCaught: 0, stolen: 0 };
    this.dayStats = { revenue: 0, sold: 0, caught: 0, stolen: 0 };

    this.orders = [];
    this.crates = [];
    this.sale = this.emptySale();
    this.heldCrate = null;
    this.signGrab = null;
    this.signTargetAngle = 0;
    this.toast = null;
    this.hudTimer = 0;
    this.alarmTimer = 0;
    this.sparkles = [];
    this.time = 0;
    this.priceEditing = false;
    this.scannerAlertTimer = 0;
    this.handTrack = new Map();

    this.targets = new Set();
    this.targetList = [];
    this.panels = [];

    this.refs = buildWorld(scene);
    this.sign = this.refs.sign;
    this.sign.board.userData.interactable = { kind: 'sign', object: this.sign.board };
    this.addTarget(this.sign.board);

    // Physique : sol, murs, comptoir, puis caisses dynamiques.
    this.physics = new PhysicsWorld();
    this.setupPhysicsBounds();

    // Éditeur de construction
    this.buildMode = false;
    this.buildRot = 0;
    this.buildPos = new THREE.Vector3(0, 0, -4);
    this.buildValid = false;
    this.buildItem = SHELF;
    this.buildHoverItem = null;
    this.buildDelete = false;
    this.deleteTarget = null;
    this.movingShelf = null;
    this.ghost = null;
    this.deleteGhost = null;
    this.ghostKey = '';
    this.buildRaycaster = new THREE.Raycaster();
    this.buildRaycaster.far = 14;

    // ces collections doivent exister avant la création des panneaux,
    // car leurs fonctions de dessin lisent déjà l'état du jeu.
    this.shelves = [];
    this.furniture = [];
    this.nextPlacedId = 0;
    this.customers = new CustomerManager(this);

    this.setupPanels();
    this.setupShelves();
    this.spawnLooseObjects();

    // toast de bienvenue
    this.showToast('Bienvenue ! Ouvrez avec le panneau à l’entrée ou le terminal.', '#9fe7ff', 9000);
  }

  emptySale() {
    return {
      customer: null,
      items: [],
      meshes: [],
      total: 0,
      scanned: 0,
      ready: false,
      payment: null,
    };
  }

  // -----------------------------------------------------------------------
  //  Installation
  // -----------------------------------------------------------------------
  addTarget(obj) {
    if (this.targets.has(obj)) return;
    this.targets.add(obj);
    this.targetList.push(obj);
  }

  removeTarget(obj) {
    if (!this.targets.has(obj)) return;
    this.targets.delete(obj);
    const i = this.targetList.indexOf(obj);
    if (i >= 0) this.targetList.splice(i, 1);
  }

  setupPanels() {
    this.hud = new CanvasPanel({
      width: 1.45,
      height: 0.3625,
      pixelWidth: 1200,
      pixelHeight: 300,
      draw: (ctx, p) => drawHUD(p, this),
    });
    this.hud.mesh.position.copy(this.refs.hudMount);
    this.scene.add(this.hud.mesh);

    this.terminal = new CanvasPanel({
      width: 1.34,
      height: 0.92,
      pixelWidth: 1024,
      pixelHeight: 700,
      draw: (ctx, p) => drawTerminal(p, this),
    });
    this.terminal.mesh.position.copy(this.refs.terminalMount);
    this.terminal.mesh.rotation.y = -0.22;
    this.scene.add(this.terminal.mesh);
    this.addTarget(this.terminal.mesh);

    this.registerPanel = new CanvasPanel({
      width: 0.5,
      height: 0.32,
      pixelWidth: 400,
      pixelHeight: 256,
      draw: (ctx, p) => drawRegister(p, this),
    });
    this.registerPanel.mesh.position.copy(this.refs.registerMount);
    this.registerPanel.mesh.rotation.x = -0.62;
    this.scene.add(this.registerPanel.mesh);
    this.addTarget(this.registerPanel.mesh);

    this.paymentPanel = new CanvasPanel({
      width: 1.15,
      height: 0.76,
      pixelWidth: 920,
      pixelHeight: 610,
      draw: (ctx, p) => drawPayment(p, this),
    });
    this.paymentPanel.mesh.position.set(1.35, 1.72, 7.82);
    this.paymentPanel.mesh.rotation.y = -0.12;
    this.paymentPanel.mesh.visible = false;
    this.scene.add(this.paymentPanel.mesh);

    this.help = new CanvasPanel({
      width: 1.75,
      height: 1.15,
      pixelWidth: 768,
      pixelHeight: 512,
      draw: (ctx, p) => drawHelp(p),
    });
    this.help.mesh.position.copy(this.refs.helpMount);
    this.help.mesh.rotation.y = this.refs.helpRotationY;
    this.scene.add(this.help.mesh);

    this.panels.push(this.terminal, this.registerPanel, this.paymentPanel);
  }

  setupShelves() {
    this.shelves = [];
    const initial = ['cereales', 'lait', 'pain'];
    for (let i = 0; i < 3; i++) {
      const shelf = new Shelf(this, SHELF_SLOTS[i], SHELF, {
        starter: true,
        paidPrice: 0,
      });
      shelf.install();
      shelf.assignProduct(PRODUCT_BY_ID[initial[i]], 12);
      this.shelves.push(shelf);
    }
  }

  setupPhysicsBounds() {
    const p = this.physics;
    // murs (intérieur)
    p.addStaticBox(0, 1.6, ROOM.minZ - 0.1, 9.2, 1.6, 0.12);
    p.addStaticBox(0, 1.6, ROOM.maxZ + 0.1, 9.2, 1.6, 0.12);
    p.addStaticBox(ROOM.minX - 0.1, 1.6, 0, 0.12, 1.6, 12.2);
    p.addStaticBox(ROOM.maxX + 0.1, 1.6, 0, 0.12, 1.6, 12.2);
    // comptoir
    p.addStaticBox(COUNTER.x, COUNTER.height / 2, COUNTER.z, COUNTER.width / 2, COUNTER.height / 2, COUNTER.depth / 2);
  }

  spawnLooseObjects() {
    // Quelques produits libres : on peut les porter et les lancer.
    const spots = [
      [2.6, 0.3, 9.4, 'chips'],
      [-2.7, 0.3, 9.2, 'savon'],
      [4.6, 0.3, 3.2, 'cafe'],
      [-4.7, 0.3, 3.4, 'pain'],
    ];
    for (const [x, y, z, id] of spots) {
      this.spawnLooseBox(PRODUCT_BY_ID[id], new THREE.Vector3(x, y, z));
    }
  }

  spawnLooseBox(product, position) {
    if (!product) return null;
    const mesh = createProductBox(product, 0.28, 0.34, 0.24);
    mesh.position.copy(position);
    mesh.rotation.y = Math.random() * Math.PI;
    mesh.userData.product = product;
    mesh.userData.interactable = { kind: 'box', object: mesh, grabMode: 'attach' };
    this.scene.add(mesh);
    this.addTarget(mesh);
    this.physics.addDynamic(mesh, [0.14, 0.17, 0.12], 0.9);
    return mesh;
  }

  start() {
    this.redrawAll();
    this.showToast('Bienvenue ! Ouvrez avec le panneau à l’entrée ou le terminal.', '#9fe7ff', 9000);
  }

  // -----------------------------------------------------------------------
  //  Boucle
  // -----------------------------------------------------------------------
  update(dt) {
    this.time += dt;
    if (this.player) this.player.update(dt);
    this.updatePhysics(dt);
    this.customers.update(dt);
    this.updateOrders(dt);
    this.updateSign(dt);
    this.updateDoors(dt);
    this.updateSparkles(dt);
    this.updateAlarm(dt);
    this.updateScanner(dt);

    if (this.isOpen && !this.dayOver) {
      this.dayTime += dt;
      if (this.dayTime >= TUNING.daySeconds) {
        this.dayTime = TUNING.daySeconds;
        this.endDay();
      }
    }

    if (this.dayOver) {
      this.closingTimer += dt;
      // Filet de sécurité : si un client reste coincé malgré tout, on libère
      // la fin de journée au bout de 20 s pour ne jamais bloquer le joueur.
      if (this.closingTimer > 20 && this.customers.customers.length > 0) {
        this.closingTimer = 0;
        for (const c of [...this.customers.customers]) {
          if (!c.removeMe) c.finishExit();
        }
      }
    } else {
      this.closingTimer = 0;
    }

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.25;
      this.hud.redraw();
      if (this.daySummary && !this.isOpen) this.terminal.redraw();
    }
  }

  updateOrders(dt) {
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const order = this.orders[i];
      order.remaining -= dt;
      if (order.remaining <= 0) {
        this.orders.splice(i, 1);
        this.spawnCrate(order.product);
        this.audio.ding();
        this.showToast(`Livraison : ${order.product.name} ×6`, '#ffd27d', 3500);
        this.redrawTerminal();
      }
    }
  }

  updateSign(dt) {
    if (this.signGrab) return;
    const current = this.sign.pivot.rotation.y;
    const target = this.signTargetAngle;
    const diff = target - current;
    if (Math.abs(diff) > 0.002) {
      this.sign.pivot.rotation.y = current + diff * Math.min(1, dt * 9);
    } else {
      this.sign.pivot.rotation.y = target;
    }
  }

  updateDoors(dt) {
    for (const door of this.refs.doors) {
      const target = this.isOpen ? door.userData.openX : door.userData.closedX;
      door.position.x += (target - door.position.x) * Math.min(1, dt * 4.5);
    }
  }

  updateAlarm(dt) {
    const thieves = this.activeThieves();
    if (thieves > 0) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) {
        this.alarmTimer = 1.8;
        this.audio.alarm();
      }
    } else {
      this.alarmTimer = 0;
    }
  }

  updateScanner(dt) {
    const scanner = this.refs.antitheft;
    if (!scanner) return;
    if (this.scannerAlertTimer > 0) {
      this.scannerAlertTimer -= dt;
      const blink = Math.sin(this.time * 18) > 0;
      scanner.lightMat.color.set(blink ? '#ff2d3d' : '#5a1118');
      scanner.lightMat.emissive?.set(blink ? '#ff2d3d' : '#000000');
      if (this.scannerAlertTimer <= 0) this.setScannerState(true);
    }
  }

  setScannerState(ok) {
    const scanner = this.refs.antitheft;
    if (!scanner) return;
    if (ok) {
      scanner.lightMat.color.set('#39e6a0');
      scanner.lightMat.emissive?.set('#0f5c43');
      if (this.scannerAlertTimer <= 0) this.scannerAlertTimer = 0;
    } else {
      scanner.lightMat.color.set('#ff2d3d');
      scanner.lightMat.emissive?.set('#7a0d15');
      this.scannerAlertTimer = 3.2;
    }
  }

  onScannerAlarm(customer) {
    this.setScannerState(false);
    this.audio.alarm();
    this.audio.error();
    this.showToast('⚠ PORTIQUE : article non payé ! Attrapez-le avant la sortie !', '#ff8a94', 4500);
    this.addSparkle(new THREE.Vector3(customer.group.position.x, 1.2, customer.group.position.z), '#ff2d3d', 10);
    this.hud.redraw();
  }

  onScannerClear() {
    this.setScannerState(true);
  }

  // -----------------------------------------------------------------------
  //  Physique et mains
  // -----------------------------------------------------------------------
  updatePhysics(dt) {
    if (!this.physics) return;
    this.updateHandPush(dt);
    for (const entry of this.physics.dynamic) {
      if (entry.held) this.physics.syncHeld(entry);
    }
    this.physics.step(dt);
    this.checkRagdollHits();
  }

  // Un objet lancé assez vite renverse un client (ragdoll).
  checkRagdollHits() {
    for (const entry of this.physics.dynamic) {
      if (entry.held) continue;
      const v = entry.body.velocity;
      const speed = Math.hypot(v.x, v.y, v.z);
      if (speed < TUNING.ragdollSpeed) continue;
      const bp = entry.body.position;
      for (const c of this.customers.customers) {
        if (c.ragdoll || c.removeMe || c.hitCooldown > 0) continue;
        const dx = bp.x - c.group.position.x;
        const dz = bp.z - c.group.position.z;
        const dy = bp.y - 0.7;
        const reach = 0.5 + entry.radius;
        if (dx * dx + dz * dz > reach * reach || Math.abs(dy) > 1.2) continue;
        c.knockDown({ x: v.x, y: v.y, z: v.z });
        // l'objet rebondit sur le client
        entry.body.velocity.x *= -0.22;
        entry.body.velocity.z *= -0.22;
        entry.body.velocity.y = Math.abs(entry.body.velocity.y) * 0.5 + 1.6;
        entry.body.angularVelocity.set(
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6,
        );
        this.addSparkle(
          new THREE.Vector3(c.group.position.x, 1.1, c.group.position.z),
          '#ffd76e',
          10,
        );
        break;
      }
    }
  }

  updateHandPush(dt) {
    if (!this.player || !this.player.hands) return;
    for (const hand of this.player.hands) {
      if (hand.isXR && !hand.source) {
        this.handTrack.delete(hand.index);
        continue;
      }
      const p = hand.getWorldPosition(new THREE.Vector3());
      const prev = this.handTrack.get(hand.index);
      if (prev) {
        const vx = (p.x - prev.x) / dt;
        const vy = (p.y - prev.y) / dt;
        const vz = (p.z - prev.z) / dt;
        const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (speed > 0.9) this.physics.pushAt(p, { x: vx, y: vy, z: vz }, 0.5);
        prev.copy(p);
      } else {
        this.handTrack.set(hand.index, p);
      }
    }
  }

  updateSparkles(dt) {
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.sparkles.splice(i, 1);
        continue;
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      s.vel.y -= 4 * dt;
      s.mesh.scale.setScalar(Math.max(0.01, s.life / s.maxLife));
      s.mesh.rotation.x += dt * 5;
      s.mesh.rotation.y += dt * 7;
    }
  }

  addSparkle(pos, color = '#39e6a0', count = 8) {
    for (let i = 0; i < count; i++) {
      const geo = new THREE.OctahedronGeometry(0.035 + Math.random() * 0.02, 0);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 1.6,
        1 + Math.random() * 1.8,
        (Math.random() - 0.5) * 1.6,
      );
      const life = 0.5 + Math.random() * 0.4;
      this.sparkles.push({ mesh, vel, life, maxLife: life });
    }
  }

  // -----------------------------------------------------------------------
  //  Économie / commandes
  // -----------------------------------------------------------------------
  orderProduct(id) {
    const product = PRODUCT_BY_ID[id];
    if (!product) return;
    const cost = product.cost * TUNING.orderSize;
    if (this.money < cost) {
      this.audio.denied();
      this.showToast('Pas assez d’argent pour cette commande.', '#ff8a94');
      return;
    }
    this.money -= cost;
    this.orders.push({ product, remaining: TUNING.deliveryTime });
    this.audio.buy();
    this.showToast(`Commande passée : ${product.name} ×6 (−${money(cost)})`, '#9fe7ff');
    this.redrawAll();
  }

  buyShelf() {
    this.toggleBuildMode(true);
    this.showToast(
      'Choisissez une gondole ou une décoration dans le catalogue du terminal.',
      '#9fe7ff',
      3200,
    );
  }

  spawnCrate(product) {
    const crate = createCrate(product);
    crate.userData.product = product;
    crate.userData.remaining = TUNING.orderSize;
    const idx = this.crates.length;
    const ox = ((idx % 3) - 1) * 0.75;
    const oz = (Math.floor(idx / 3) % 2) * 0.75;
    crate.position.set(DELIVERY.x + ox, 0.2, DELIVERY.z + oz);
    crate.rotation.y = Math.random() * Math.PI;
    crate.userData.interactable = {
      kind: 'crate',
      object: crate,
      grabMode: 'attach',
    };
    this.scene.add(crate);
    this.crates.push(crate);
    this.addTarget(crate);
    this.physics.addDynamic(crate, [0.27, 0.18, 0.27], TUNING.crateMass);
  }

  tryStock(hand) {
    if (!this.heldCrate) return;
    const crate = this.heldCrate;
    const hp = hand.getWorldPosition(new THREE.Vector3());
    let best = null;
    let bestDist = 2.15;
    for (const shelf of this.shelves) {
      if (!shelf.owned) continue;
      const dx = shelf.slot.x - hp.x;
      const dz = shelf.slot.z - hp.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < bestDist) {
        bestDist = d;
        best = shelf;
      }
    }
    if (!best) {
      this.audio.denied();
      this.showToast('Approchez la caisse d’une étagère.', '#ffd27d', 2200);
      return;
    }
    const product = crate.userData.product;
    if (best.product && best.product.id !== product.id) {
      this.audio.denied();
      this.showToast(`Cette étagère contient déjà des ${best.product.name}.`, '#ff8a94', 2600);
      return;
    }
    if (best.stock >= best.capacity) {
      this.audio.denied();
      this.showToast('Cette étagère est déjà pleine.', '#ff8a94', 2200);
      return;
    }
    if (!best.product) best.assignProduct(product, 0);
    const space = best.capacity - best.stock;
    const add = Math.min(space, crate.userData.remaining);
    best.addStock(add);
    crate.userData.remaining -= add;
    this.audio.place();
    this.showToast(`${product.name} : +${add} en rayon.`, '#39e6a0', 2200);
    this.addSparkle(new THREE.Vector3(best.slot.x, 1.6, best.slot.z + 0.4), product.color, 6);

    if (crate.userData.remaining <= 0) {
      this.removeCrate(crate);
    }
    this.redrawAll();
  }

  // Prend un produit exposé sur une gondole (il devient un objet physique).
  takeProductFromShelf(shelf, box) {
    if (!shelf || !shelf.owned || !shelf.product || shelf.stock <= 0) return null;
    if (box && !box.visible) return null;
    const pos = new THREE.Vector3();
    if (box) box.getWorldPosition(pos);
    else pos.set(shelf.slot.x, shelf.tagY ?? 1.4, shelf.slot.z);
    shelf.removeStock(1);
    const mesh = this.spawnLooseBox(shelf.product, pos);
    if (mesh?.userData.physicsEntry) {
      this.physics.grab(mesh.userData.physicsEntry);
    }
    this.audio.pickup();
    return mesh;
  }

  // Remet un produit tenu en main sur une gondole proche.
  tryStoreHeldBox(hand, grab) {
    if (!grab || grab.mode !== 'attach' || !grab.object) return false;
    const product = grab.object.userData.product;
    if (!product) return false;

    const hp = hand.getWorldPosition(new THREE.Vector3());
    let best = null;
    let bestDist = 2.45;
    for (const shelf of this.shelves) {
      if (!shelf.owned) continue;
      const dx = shelf.slot.x - hp.x;
      const dz = shelf.slot.z - hp.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < bestDist) {
        bestDist = d;
        best = shelf;
      }
    }
    // Pas de gondole à portée : on laisse le déclencheur faire autre chose.
    if (!best) return false;

    if (best.product && best.product.id !== product.id) {
      this.audio.denied();
      this.showToast(`Cette gondole contient déjà des ${best.product.name}.`, '#ff8a94', 2600);
      return true;
    }
    if (best.stock >= best.capacity) {
      this.audio.denied();
      this.showToast('Cette gondole est déjà pleine.', '#ff8a94', 2200);
      return true;
    }
    if (!best.product) best.assignProduct(product, 0);
    best.addStock(1);

    const object = grab.object;
    this.player.grabs.delete(hand.index);
    if (object.parent) object.parent.remove(object);
    this.removeTarget(object);
    if (object.userData.physicsEntry) {
      this.physics.remove(object.userData.physicsEntry);
    }
    best.updateVisuals();
    this.audio.place();
    this.showToast(`${product.name} remis en rayon.`, '#39e6a0', 2000);
    this.addSparkle(
      new THREE.Vector3(best.slot.x, 1.4, best.slot.z + best.depth / 2),
      product.color,
      6,
    );
    this.redrawAll();
    return true;
  }

  removeCrate(crate) {
    if (crate.parent) crate.parent.remove(crate);
    else this.scene.remove(crate);
    this.removeTarget(crate);
    const i = this.crates.indexOf(crate);
    if (i >= 0) this.crates.splice(i, 1);
    if (crate.userData.physicsEntry) {
      this.physics.remove(crate.userData.physicsEntry);
    }
    if (this.heldCrate === crate) {
      this.heldCrate = null;
      if (this.player) this.player.forceRelease();
    }
  }

  // -----------------------------------------------------------------------
  //  Panneau OUVERT / FERMÉ
  // -----------------------------------------------------------------------
  toggleSign() {
    if (this.dayOver) {
      this.audio.denied();
      this.showToast('La journée est terminée. Passez au jour suivant.', '#ff8a94');
      return;
    }
    this.setOpen(!this.isOpen);
  }

  setOpen(open) {
    if (this.dayOver && open) {
      this.audio.denied();
      return;
    }
    const changed = this.isOpen !== open;
    this.isOpen = open;
    this.sign.setOpen(open);
    this.signTargetAngle = open ? Math.PI : 0;
    if (changed) {
      if (open) {
        this.audio.ding();
        this.showToast('Magasin OUVERT — les clients arrivent !', '#39e6a0', 4000);
      } else {
        this.audio.click();
        this.showToast('Magasin FERMÉ.', '#ffd27d', 3000);
      }
    }
    this.redrawAll();
  }

  beginSignGrab(hand) {
    const p = this.sign.pivot.position;
    const hp = hand.getWorldPosition(new THREE.Vector3());
    this.signGrab = {
      startRot: this.sign.pivot.rotation.y,
      startAngle: Math.atan2(hp.z - p.z, hp.x - p.x),
    };
    this.audio.pickup();
  }

  updateSignGrab(hand) {
    if (!this.signGrab) return;
    const p = this.sign.pivot.position;
    const hp = hand.getWorldPosition(new THREE.Vector3());
    const angle = Math.atan2(hp.z - p.z, hp.x - p.x);
    let delta = angle - this.signGrab.startAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    let rot = this.signGrab.startRot + delta;
    rot = Math.max(0, Math.min(Math.PI, rot));
    this.sign.pivot.rotation.y = rot;
    this.sign.setOpen(rot > Math.PI / 2);
  }

  endSignGrab() {
    if (!this.signGrab) return;
    const open = this.sign.pivot.rotation.y > Math.PI / 2;
    this.signGrab = null;
    this.signTargetAngle = open ? Math.PI : 0;
    this.audio.place();
    this.setOpen(open);
  }

  // -----------------------------------------------------------------------
  //  Caisse
  // -----------------------------------------------------------------------
  takeFromShelf(shelf) {
    if (!shelf.product || shelf.stock <= 0) return null;
    const product = shelf.product;
    shelf.removeStock(1);
    return product;
  }

  beginSale(customer) {
    if (this.sale.customer || customer.inSale) return;
    if (customer.items.length === 0) {
      this.customers.removeFromQueue(customer);
      customer.leaveAngry(true);
      return;
    }
    customer.beginBeingServed();
    this.sale = {
      customer,
      items: customer.items.slice(),
      meshes: [],
      total: 0,
      scanned: 0,
      ready: false,
      payment: null,
    };

    const startX = 0.15;
    customer.items.forEach((item, i) => {
      const mesh = createProductBox(item.product, 0.25, 0.31, 0.21);
      mesh.position.set(startX + i * 0.42, 1.2, 7.52);
      mesh.rotation.y = -0.35 + Math.random() * 0.2;
      mesh.userData.interactable = {
        kind: 'scanItem',
        object: mesh,
        price: item.price,
        product: item.product,
      };
      this.scene.add(mesh);
      this.addTarget(mesh);
      this.sale.meshes.push(mesh);
    });

    this.registerPanel.redraw();
    this.hud.redraw();
    this.showToast('Client en caisse : scannez ses articles !', '#9fe7ff', 3000);
  }

  scanItem(mesh) {
    if (!this.sale.customer) return;
    const idx = this.sale.meshes.indexOf(mesh);
    if (idx < 0) return;
    const price = mesh.userData.interactable.price;
    this.sale.total += price;
    this.sale.scanned += 1;
    this.sale.meshes.splice(idx, 1);
    this.removeTarget(mesh);
    this.scene.remove(mesh);
    this.audio.scan();
    this.addSparkle(mesh.position, '#7fffd4', 7);
    this.sale.ready =
      this.sale.scanned >= this.sale.items.length && this.sale.items.length > 0;
    if (this.sale.ready) {
      this.showToast('Tout est scanné ! Appuyez sur ENCAISSER.', '#39e6a0', 3500);
    }
    this.registerPanel.redraw();
    this.hud.redraw();
  }

  openPayment() {
    const sale = this.sale;
    if (!sale.customer || !sale.ready) {
      this.audio.denied();
      return;
    }
    if (sale.payment) return;
    sale.payment = {
      mode: null,
      input: '',
      cashCents: 0,
      message: '',
      error: false,
    };
    this.paymentPanel.mesh.visible = true;
    this.addTarget(this.paymentPanel.mesh);
    this.paymentPanel.redraw();
    this.registerPanel.redraw();
    this.audio.click();
  }

  closePayment() {
    if (!this.sale.payment) return;
    this.sale.payment = null;
    this.paymentPanel.mesh.visible = false;
    this.removeTarget(this.paymentPanel.mesh);
    this.registerPanel.redraw();
    this.audio.click();
  }

  setPaymentMode(mode) {
    const p = this.sale.payment;
    if (!p) return;
    p.mode = mode;
    p.input = '';
    p.cashCents = 0;
    p.message = '';
    p.error = false;
    this.paymentPanel.redraw();
    this.audio.click();
  }

  paymentKey(key) {
    const p = this.sale.payment;
    if (!p || p.mode !== 'card') return;
    p.message = '';
    p.error = false;
    if (key === 'back') {
      p.input = p.input.slice(0, -1);
    } else if (key === 'clear') {
      p.input = '';
    } else if (key === ',' || key === '.') {
      if (!p.input.includes(',')) p.input += ',';
    } else if (/^[0-9]$/.test(key)) {
      if (p.input.replace(/[^0-9]/g, '').length < 12) p.input += key;
    }
    this.paymentPanel.redraw();
  }

  paymentAddCash(cents) {
    const p = this.sale.payment;
    if (!p || p.mode !== 'cash') return;
    p.cashCents += cents;
    p.message = '';
    p.error = false;
    this.audio.coin();
    this.paymentPanel.redraw();
  }

  paymentValidateCard() {
    const p = this.sale.payment;
    if (!p || p.mode !== 'card') return;
    const raw = p.input.replace(/\s/g, '').replace(',', '.');
    const amount = Number(raw);
    const totalCents = Math.round(this.sale.total * 100);
    const amountCents = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amountCents <= 0) {
      p.error = true;
      p.message = 'MONTANT INVALIDE';
      this.audio.denied();
      this.paymentPanel.redraw();
      return;
    }
    if (amountCents > totalCents) {
      p.error = true;
      p.message = 'REFUSÉ : MONTANT SUPÉRIEUR AU TOTAL';
      p.input = '';
      this.audio.denied();
      this.paymentPanel.redraw();
      return;
    }
    this.finalizeSale(amountCents / 100, 'Carte');
  }

  paymentValidateCash() {
    const p = this.sale.payment;
    if (!p || p.mode !== 'cash') return;
    const totalCents = Math.round(this.sale.total * 100);
    if (p.cashCents < totalCents) {
      const missing = (totalCents - p.cashCents) / 100;
      p.error = true;
      p.message = `IL MANQUE ${money(missing)}`;
      this.audio.denied();
      this.paymentPanel.redraw();
      return;
    }
    this.finalizeSale(this.sale.total, 'Espèces', (p.cashCents - totalCents) / 100);
  }

  finalizeSale(paid, method, change = 0) {
    const sale = this.sale;
    if (!sale.customer) return;
    const customer = sale.customer;
    const received = Math.max(0, paid);
    this.money += received;
    this.dayStats.revenue += received;
    this.dayStats.sold += sale.scanned;
    this.stats.served += 1;
    customer.paid = true;
    this.audio.cash();
    this.addSparkle(new THREE.Vector3(0.9, 1.4, 7.6), '#ffd76e', 12);
    const changeText = change > 0.005 ? ` · Rendu ${money(change)}` : '';
    this.showToast(
      `${method} : +${money(received)}${changeText} — merci !`,
      '#39e6a0',
      3500,
    );

    for (const mesh of sale.meshes) {
      this.scene.remove(mesh);
      this.removeTarget(mesh);
    }
    this.paymentPanel.mesh.visible = false;
    this.removeTarget(this.paymentPanel.mesh);
    this.sale = this.emptySale();
    this.customers.serve(customer);
    this.registerPanel.redraw();
    this.hud.redraw();
    this.redrawTerminal();
  }

  // Compatibilité : encaissement direct au montant exact (tests / raccourci).
  completeSale() {
    const sale = this.sale;
    if (!sale.customer || !sale.ready) {
      this.audio.denied();
      return;
    }
    this.finalizeSale(sale.total, 'Caisse');
  }

  cancelSale(customer) {
    if (this.sale.customer !== customer) return;
    for (const mesh of this.sale.meshes) {
      this.scene.remove(mesh);
      this.removeTarget(mesh);
    }
    this.paymentPanel.mesh.visible = false;
    this.removeTarget(this.paymentPanel.mesh);
    this.sale = this.emptySale();
    this.registerPanel.redraw();
    this.hud.redraw();
  }

  // -----------------------------------------------------------------------
  //  Clients / voleurs
  // -----------------------------------------------------------------------
  onCustomerLeave(customer, mood) {
    if (mood === 'angry' && !this.isOpen) return;
    if (mood === 'angry') this.showToast('Un client est parti, il attendait trop.', '#ffb36b', 2600);
  }

  onThiefCaught(customer) {
    this.money += TUNING.securityBonus;
    this.dayStats.caught += 1;
    this.stats.thievesCaught += 1;
    this.audio.punch();
    this.audio.cash();
    this.addSparkle(new THREE.Vector3(customer.group.position.x, 1.3, customer.group.position.z), '#ffd76e', 14);
    this.showToast(`Voleur attrapé ! Prime +${money(TUNING.securityBonus)}`, '#39e6a0', 3500);
    this.hud.redraw();
  }

  onThiefEscape(customer) {
    const loss = customer.items.reduce((sum, item) => sum + item.price, 0);
    this.money -= loss;
    this.dayStats.stolen += 1;
    this.stats.stolen += 1;
    this.audio.error();
    this.showToast(`Un voleur s’est échappé ! −${money(loss)}`, '#ff8a94', 4000);
    this.hud.redraw();
    this.redrawTerminal();
  }

  punchThief(thief, hand) {
    if (!this.customers.catchThief(thief)) return;
    this.onThiefCaught(thief);
    const hp = hand ? hand.getWorldPosition(new THREE.Vector3()) : null;
    if (hp) {
      thief.knockDown({
        x: (thief.group.position.x - hp.x) * 4,
        y: 0,
        z: (thief.group.position.z - hp.z) * 4,
      });
    }
    if (hand) hand.pulse(0.9, 70);
  }

  // -----------------------------------------------------------------------
  //  Interaction
  // -----------------------------------------------------------------------
  handleTrigger(hover, hand) {
    // 1. caisse en main : stocker
    if (this.heldCrate) {
      this.tryStock(hand);
      return;
    }

    // 1b. produit en main : le remettre sur une gondole proche
    const held = this.player?.grabs.get(hand.index);
    if (held && !hover?.panel && this.tryStoreHeldBox(hand, held)) {
      return;
    }

    // 1c. mode construction : poser / déplacer / supprimer un meuble
    if (this.buildMode && !hover?.panel) {
      this.buildTrigger(hand);
      return;
    }

    // 2. interface
    if (hover?.panel) {
      const clicked = hover.panel.clickUV(hover.hit.uv);
      if (clicked) {
        this.audio.click();
        if (hand) hand.pulse(0.35, 30);
      }
      return;
    }

    // 3. frapper un voleur proche
    const hp = hand.getWorldPosition(new THREE.Vector3());
    let thief = null;
    let thiefDist = TUNING.punchRange;
    for (const c of this.customers.customers) {
      if (!c.exposed || c.caught || c.escaped) continue;
      const dx = c.group.position.x - hp.x;
      const dz = c.group.position.z - hp.z;
      const dy = 1.1 - hp.y;
      const d = Math.sqrt(dx * dx + dz * dz + dy * dy * 0.4);
      if (d < thiefDist) {
        thiefDist = d;
        thief = c;
      }
    }
    if (thief) {
      this.punchThief(thief, hand);
      return;
    }

    // 4. objet pointé
    if (hover?.interactable) {
      const it = hover.interactable;
      if (it.kind === 'scanItem') {
        this.scanItem(it.object);
        return;
      }
      if (it.kind === 'sign') {
        this.toggleSign();
        return;
      }
    }

    // 5. scan de proximité
    let nearest = null;
    let nearestDist = TUNING.scanRange;
    for (const mesh of this.sale.meshes) {
      const dx = mesh.position.x - hp.x;
      const dz = mesh.position.z - hp.z;
      const dy = mesh.position.y - hp.y;
      const d = Math.sqrt(dx * dx + dz * dz + dy * dy);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = mesh;
      }
    }
    if (nearest) {
      this.scanItem(nearest);
      return;
    }

    // petit retour
    this.audio.click();
  }

  handleGrab(hover, hand) {
    if (!hover?.interactable) return null;
    const it = hover.interactable;
    if (it.kind === 'crate') {
      if (this.heldCrate) return null;
      this.heldCrate = it.object;
      this.removeTarget(it.object);
      if (it.object.userData.physicsEntry) {
        this.physics.grab(it.object.userData.physicsEntry);
      }
      this.audio.pickup();
      this.showToast('Caisse prise. Approchez une étagère et appuyez sur la gâchette.', '#9fe7ff', 3500);
      return { mode: 'attach', object: it.object, interactable: it };
    }
    if (it.kind === 'box') {
      if (it.object.userData.physicsEntry) {
        this.physics.grab(it.object.userData.physicsEntry);
      }
      this.audio.pickup();
      return { mode: 'attach', object: it.object, interactable: it };
    }
    if (it.kind === 'shelfItem') {
      if (this.heldCrate) return null;
      const shelf = it.shelf;
      if (!shelf || !shelf.owned || !shelf.product || shelf.stock <= 0) return null;
      if (it.index !== undefined && it.index >= shelf.stock) return null;
      const mesh = this.takeProductFromShelf(shelf, it.object);
      if (!mesh) return null;
      return {
        mode: 'attach',
        object: mesh,
        interactable: mesh.userData.interactable,
      };
    }
    if (it.kind === 'sign') {
      this.beginSignGrab(hand);
      return { mode: 'custom', object: it.object, interactable: it };
    }
    return null;
  }

  handleRelease(hand, object, mode, velocity) {
    if (mode === 'custom') {
      this.endSignGrab();
      return;
    }
    if (mode === 'attach' && object) {
      if (this.heldCrate === object) this.heldCrate = null;
      const entry = object.userData.physicsEntry;
      if (entry) {
        this.physics.release(entry, velocity);
      } else {
        object.position.y = 0;
        object.rotation.x = 0;
        object.rotation.z = 0;
      }
      object.scale.set(1, 1, 1);
      if (!this.targets.has(object)) this.addTarget(object);
      this.audio.place();
    }
  }

  updateGrab(hand, grab) {
    if (grab.mode === 'custom' && this.signGrab) {
      this.updateSignGrab(hand);
    }
  }

  // -----------------------------------------------------------------------
  //  Éditeur de construction
  // -----------------------------------------------------------------------
  toggleBuildMode(force) {
    const on = force === undefined ? !this.buildMode : !!force;
    if (on === this.buildMode) return;
    if (on && this.heldCrate) {
      this.audio.denied();
      this.showToast('Posez la caisse avant de construire.', '#ffd27d', 2600);
      return;
    }
    this.buildMode = on;
    if (on) {
      this.ensureGhost();
      this.ghost.visible = true;
      this.buildRot = 0;
      this.buildHoverItem = null;
      this.buildDelete = false;
      this.deleteTarget = null;
      this.buildValid = false;
      this.showToast(
        'CONSTRUCTION : choisissez un meuble dans le catalogue, clic/gâchette pour poser, R pour tourner. Visez un meuble pour le déplacer.',
        '#9fe7ff',
        7000,
      );
    } else {
      if (this.movingShelf) {
        this.movingShelf.group.visible = true;
        if (this.movingShelf.body) this.movingShelf.body.collisionResponse = true;
        this.movingShelf = null;
      }
      if (this.ghost) this.ghost.visible = false;
      if (this.deleteGhost) this.deleteGhost.visible = false;
      this.buildDelete = false;
      this.deleteTarget = null;
      this.buildHoverItem = null;
      this.buildValid = false;
    }
    this.audio.click();
    this.redrawTerminal();
  }

  selectBuildItem(id) {
    const item = FURNITURE_BY_ID[id];
    if (!item || !this.buildMode || this.movingShelf) return;
    this.buildItem = item;
    this.buildDelete = false;
    this.deleteTarget = null;
    this.buildRot = 0;
    this.buildValid = false;
    this.buildHoverItem = null;
    this.ensureGhost();
    if (this.ghost) this.ghost.visible = true;
    if (this.deleteGhost) this.deleteGhost.visible = false;
    this.audio.click();
    this.redrawTerminal();
  }

  toggleBuildDelete(force) {
    if (!this.buildMode) return;
    if (this.movingShelf) {
      this.audio.denied();
      this.showToast('Terminez ou annulez le déplacement avant de supprimer.', '#ffd27d', 2600);
      return;
    }
    this.buildDelete = force === undefined ? !this.buildDelete : !!force;
    this.deleteTarget = null;
    this.buildHoverItem = null;
    this.buildValid = false;
    if (this.ghost) this.ghost.visible = !this.buildDelete;
    if (this.deleteGhost) this.deleteGhost.visible = false;
    this.audio.click();
    this.showToast(
      this.buildDelete
        ? 'SUPPRESSION : visez un meuble acheté et cliquez. Remboursement 80 %.'
        : 'Mode suppression désactivé.',
      this.buildDelete ? '#ff8a94' : '#9fe7ff',
      3600,
    );
    this.redrawTerminal();
  }

  makeGhostBox(w, h, d, color) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, h, d);
    const boxMat = new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      roughness: 0.6,
    });
    const box = new THREE.Mesh(geo, boxMat);
    box.position.y = h / 2;
    g.add(box);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 }),
    );
    edges.position.y = h / 2;
    g.add(edges);
    g.userData.boxMat = boxMat;
    g.userData.edges = edges;
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  ensureGhost() {
    const catalog = this.movingShelf?.catalog || this.buildItem || SHELF;
    const key = `${catalog.width}|${catalog.height}|${catalog.depth}`;
    if (this.ghost && this.ghostKey === key) return;
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost.userData.boxMat.dispose?.();
      this.ghost.userData.edges.geometry?.dispose?.();
      this.ghost.userData.edges.material?.dispose?.();
    }
    this.ghost = this.makeGhostBox(catalog.width, catalog.height, catalog.depth, '#39e6a0');
    this.ghostKey = key;
  }

  ensureDeleteGhost() {
    if (this.deleteGhost) return;
    this.deleteGhost = this.makeGhostBox(1, 1, 1, '#ff5d6c');
  }

  setGhostTint(state) {
    if (!this.ghost) return;
    const color = state === 'move' ? '#ffd76e' : state === 'valid' ? '#39e6a0' : '#ff5d6c';
    this.ghost.userData.boxMat.color.set(color);
    this.ghost.userData.edges.material.color.set(color);
  }

  raycastPlacedItems(origin, dir) {
    this.buildRaycaster.set(origin, dir);
    const groups = [];
    for (const s of this.shelves) {
      if (s.owned && s.group && s.group.visible) groups.push(s.group);
    }
    for (const f of this.furniture) {
      if (f.owned && f.group && f.group.visible) groups.push(f.group);
    }
    if (groups.length === 0) return null;
    const hits = this.buildRaycaster.intersectObjects(groups, true);
    if (!hits.length || hits[0].distance > 9) return null;
    let obj = hits[0].object;
    while (obj && !obj.userData.shelfRef && !obj.userData.furnitureRef) obj = obj.parent;
    return obj?.userData.shelfRef || obj?.userData.furnitureRef || null;
  }

  updateBuildAim(origin, dir) {
    if (!this.buildMode) return;
    this.ensureGhost();

    if (this.buildDelete && !this.movingShelf) {
      this.ensureDeleteGhost();
      const hit = this.raycastPlacedItems(origin, dir);
      this.deleteTarget = hit;
      this.buildHoverItem = null;
      this.buildValid = !!hit;
      if (this.ghost) this.ghost.visible = false;
      if (hit) {
        this.deleteGhost.visible = true;
        this.deleteGhost.position.set(hit.slot.x, 0.02, hit.slot.z);
        this.deleteGhost.rotation.y = hit.slot.rot || 0;
        this.deleteGhost.scale.set(hit.width, hit.height, hit.depth);
      } else if (this.deleteGhost) {
        this.deleteGhost.visible = false;
      }
      return;
    }

    if (this.deleteGhost) this.deleteGhost.visible = false;
    if (this.ghost) this.ghost.visible = true;

    let px = this.buildPos.x;
    let pz = this.buildPos.z;
    let hitItem = null;

    if (!this.movingShelf) {
      hitItem = this.raycastPlacedItems(origin, dir);
      if (hitItem) {
        px = hitItem.slot.x;
        pz = hitItem.slot.z;
      }
    }

    if (!hitItem && dir.y < -0.05) {
      const t = -origin.y / dir.y;
      if (t > 0 && t < 14) {
        px = snapTo(origin.x + dir.x * t, TUNING.buildStep);
        pz = snapTo(origin.z + dir.z * t, TUNING.buildStep);
      }
    }

    this.buildPos.set(px, 0, pz);
    this.buildHoverItem = hitItem;
    const rot = hitItem ? hitItem.slot.rot || 0 : this.buildRot;
    this.ghost.position.set(px, 0.02, pz);
    this.ghost.rotation.y = rot;

    if (hitItem) {
      this.buildValid = true;
      this.setGhostTint('move');
    } else {
      this.buildValid = this.validatePlacement(px, pz, this.buildRot, this.movingShelf);
      this.setGhostTint(this.buildValid ? 'valid' : 'invalid');
    }
  }

  itemHalfExtents(item, rot) {
    const width = item?.width ?? this.buildItem?.width ?? SHELF.width;
    const depth = item?.depth ?? this.buildItem?.depth ?? SHELF.depth;
    const c = Math.abs(Math.cos(rot));
    const s = Math.abs(Math.sin(rot));
    return {
      hx: (c * width + s * depth) / 2 + 0.05,
      hz: (s * width + c * depth) / 2 + 0.05,
    };
  }

  sheetHalfExtents(rot, item = null) {
    return this.itemHalfExtents(item?.catalog || item, rot);
  }

  validatePlacement(x, z, rot, ignoreItem = null) {
    const catalog = ignoreItem?.catalog || this.buildItem || SHELF;
    const e = this.itemHalfExtents(catalog, rot);
    if (x - e.hx < ROOM.minX + 0.25 || x + e.hx > ROOM.maxX - 0.25) return false;
    // on ne bloque pas la porte / le portique
    if (z - e.hz < -8.6) return false;
    if (z + e.hz > 10.5) return false;

    // comptoir
    if (
      overlapAABB(
        x, z, e.hx, e.hz,
        COUNTER.x, COUNTER.z, COUNTER.width / 2 + 0.25, COUNTER.depth / 2 + 0.25,
      )
    ) {
      return false;
    }

    // autres gondoles et meubles
    for (const s of this.shelves) {
      if (s === ignoreItem || !s.owned) continue;
      const se = this.itemHalfExtents(s.catalog, s.slot.rot || 0);
      if (overlapAABB(x, z, e.hx, e.hz, s.slot.x, s.slot.z, se.hx, se.hz)) {
        return false;
      }
    }
    for (const f of this.furniture) {
      if (f === ignoreItem || !f.owned || !f.catalog.solid) continue;
      const fe = this.itemHalfExtents(f.catalog, f.slot.rot || 0);
      if (overlapAABB(x, z, e.hx, e.hz, f.slot.x, f.slot.z, fe.hx, fe.hz)) {
        return false;
      }
    }

    // pas sur le joueur
    if (this.player?.rig) {
      const p = this.player.rig.position;
      const keep = 0.9 + Math.max(e.hx, e.hz) * 0.4;
      if (Math.hypot(x - p.x, z - p.z) < keep) return false;
    }
    return true;
  }

  buildTrigger(hand) {
    if (!this.buildMode) return;

    if (this.buildDelete) {
      if (!this.deleteTarget) {
        this.audio.denied();
        this.showToast('Visez une gondole ou une décoration à supprimer.', '#ffd27d', 2200);
        return;
      }
      this.removePlacedItem(this.deleteTarget);
      return;
    }

    if (!this.movingShelf && this.buildHoverItem) {
      this.startMoveShelf(this.buildHoverItem);
      return;
    }
    if (this.movingShelf) {
      if (!this.buildValid) {
        this.audio.denied();
        return;
      }
      this.finishMoveShelf();
      return;
    }
    this.buildPlaceHere();
  }

  buildPlaceHere() {
    if (!this.buildMode) return;
    if (this.movingShelf) {
      if (!this.buildValid) {
        this.audio.denied();
        this.showToast('Emplacement invalide.', '#ff8a94', 2200);
        return;
      }
      this.finishMoveShelf();
      return;
    }
    if (!this.buildValid) {
      this.audio.denied();
      this.showToast('Emplacement invalide.', '#ff8a94', 2200);
      return;
    }
    const item = this.buildItem || SHELF;
    const cost = item.price ?? 0;
    if (this.money < cost) {
      this.audio.denied();
      this.showToast(`Il manque ${money(cost - this.money)} pour ${item.name}.`, '#ff8a94', 2600);
      return;
    }
    this.money -= cost;
    const slot = { x: this.buildPos.x, z: this.buildPos.z, rot: this.buildRot };
    let placed;
    if (item.kind === 'shelf') {
      placed = new Shelf(this, slot, item, { paidPrice: cost });
      this.shelves.push(placed);
    } else {
      placed = new Furniture(this, slot, item, { paidPrice: cost });
      this.furniture.push(placed);
    }
    placed.install();
    this.audio.buy();
    this.showToast(`${item.name} installé (−${money(cost)}).`, '#39e6a0', 2600);
    this.buildValid = false;
    this.redrawAll();
  }

  startMoveShelf(item) {
    if (!item || !item.owned) return;
    this.movingShelf = item;
    item.group.visible = false;
    if (item.body) item.body.collisionResponse = false;
    this.buildRot = item.slot.rot || 0;
    this.buildPos.set(item.slot.x, 0, item.slot.z);
    this.buildItem = item.catalog;
    this.buildDelete = false;
    this.deleteTarget = null;
    if (this.deleteGhost) this.deleteGhost.visible = false;
    this.ensureGhost();
    if (this.ghost) this.ghost.visible = true;
    this.buildValid = true;
    this.audio.pickup();
    this.showToast(
      `${item.catalog.name} prise. Clic pour la poser, R pour tourner.`,
      '#ffd76e',
      4000,
    );
    this.redrawTerminal();
  }

  finishMoveShelf() {
    const item = this.movingShelf;
    if (!item) return;
    item.updateTransform(this.buildPos.x, this.buildPos.z, this.buildRot);
    item.group.visible = true;
    if (item.body) item.body.collisionResponse = true;
    this.movingShelf = null;
    this.buildValid = false;
    this.audio.place();
    this.showToast(`${item.catalog.name} déplacé.`, '#39e6a0', 2200);
    this.redrawAll();
  }

  cancelMoveShelf() {
    if (!this.movingShelf) return;
    this.movingShelf.group.visible = true;
    if (this.movingShelf.body) this.movingShelf.body.collisionResponse = true;
    this.movingShelf = null;
    this.buildValid = false;
    if (this.ghost) this.ghost.visible = this.buildMode && !this.buildDelete;
    this.audio.click();
    this.redrawTerminal();
  }

  removePlacedItem(item) {
    if (!item || !item.owned) return;
    if (this.movingShelf === item) this.cancelMoveShelf();
    const refund = Math.round((item.paidPrice || 0) * TUNING.shelfRefund * 100) / 100;
    this.money += refund;
    item.dispose();
    if (item.kind === 'shelf') {
      const i = this.shelves.indexOf(item);
      if (i >= 0) this.shelves.splice(i, 1);
    } else {
      const i = this.furniture.indexOf(item);
      if (i >= 0) this.furniture.splice(i, 1);
    }
    this.deleteTarget = null;
    this.buildHoverItem = null;
    this.buildValid = false;
    if (this.deleteGhost) this.deleteGhost.visible = false;
    if (item.kind === 'shelf') {
      for (const c of this.customers.customers) {
        if (c.targetShelves?.includes(item)) {
          c.targetShelves = c.targetShelves.filter((s) => s !== item);
        }
      }
    }
    this.audio.place();
    if (refund > 0) {
      this.showToast(
        `${item.catalog.name} supprimé · remboursement +${money(refund)} (80 %)`,
        '#39e6a0',
        3200,
      );
    } else {
      this.showToast(
        `${item.catalog.name} retiré · meuble de départ, aucun remboursement.`,
        '#ffd27d',
        3200,
      );
    }
    this.redrawAll();
  }

  buildRotate() {
    if (!this.buildMode) return;
    this.buildRot = (this.buildRot + Math.PI / 2) % (Math.PI * 2);
    this.audio.click();
  }

  // -----------------------------------------------------------------------
  //  Collisions partagées (joueur et clients)
  // -----------------------------------------------------------------------
  resolveCircle(pos, radius = 0.3, opts = {}) {
    const allowDoor = !!opts.allowDoor;
    pos.x = Math.max(ROOM.minX + radius, Math.min(ROOM.maxX - radius, pos.x));

    // Les clients peuvent franchir la porte vitrée pour entrer/sortir.
    // Une fois DEHORS, on ne les ramène jamais à l'intérieur : sinon un client
    // qui s'écarte légèrement de l'axe de la porte se retrouve bloqué à
    // clignoter sur le seuil (il « marche » sans avancer).
    const doorHalf = DOOR.width / 2 - radius * 0.55;
    const outside = pos.z < ROOM.minZ;
    const inDoor =
      allowDoor && (Math.abs(pos.x - DOOR.x) < doorHalf || outside);
    const minZ = inDoor ? -15.8 : ROOM.minZ + radius;
    pos.z = Math.max(minZ, Math.min(ROOM.maxZ - radius, pos.z));

    // Inutile de tester le mobilier intérieur quand on est dehors.
    if (pos.z < ROOM.minZ - 0.2) return;

    this.pushOutBox(
      pos,
      COUNTER.x,
      COUNTER.z,
      COUNTER.width / 2 + radius,
      COUNTER.depth / 2 + radius,
    );

    for (const shelf of this.shelves) {
      if (!shelf.owned || shelf === this.movingShelf) continue;
      const e = this.itemHalfExtents(shelf.catalog, shelf.slot.rot || 0);
      this.pushOutBox(pos, shelf.slot.x, shelf.slot.z, e.hx - 0.05 + radius, e.hz - 0.05 + radius);
    }
    for (const furniture of this.furniture) {
      if (!furniture.owned || !furniture.catalog.solid || furniture === this.movingShelf) continue;
      const e = this.itemHalfExtents(furniture.catalog, furniture.slot.rot || 0);
      this.pushOutBox(pos, furniture.slot.x, furniture.slot.z, e.hx - 0.05 + radius, e.hz - 0.05 + radius);
    }
  }

  pushOutBox(pos, cx, cz, halfW, halfD) {
    if (pos.x > cx - halfW && pos.x < cx + halfW && pos.z > cz - halfD && pos.z < cz + halfD) {
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const penX = halfW - Math.abs(dx);
      const penZ = halfD - Math.abs(dz);
      if (penX < penZ) pos.x = cx + (dx >= 0 ? 1 : -1) * halfW;
      else pos.z = cz + (dz >= 0 ? 1 : -1) * halfD;
    }
  }

  // -----------------------------------------------------------------------
  //  Journée
  // -----------------------------------------------------------------------
  endDay() {
    if (this.dayOver) return;
    this.dayOver = true;
    this.isOpen = false;
    this.sign.setOpen(false);
    this.signTargetAngle = 0;
    this.closingTimer = 0;
    // 19:00 : on invite les derniers clients à sortir au lieu de les laisser
    // attendre 60 s en caisse (ce qui bloquait le bouton « Jour suivant »).
    this.customers.closeShop();
    this.daySummary = {
      revenue: this.dayStats.revenue,
      sold: this.dayStats.sold,
      caught: this.dayStats.caught,
      stolen: this.dayStats.stolen,
    };
    this.audio.dayEnd();
    this.showToast(
      '19:00 — journée terminée ! Terminal → JOUR SUIVANT',
      '#ffd76e',
      6000,
    );
    this.redrawAll();
  }

  canNextDay() {
    if (this.isOpen) return false;
    if (this.customers.customers.length > 0) return false;
    if (this.sale.customer) return false;
    return this.dayOver || this.dayTime > 20;
  }

  nextDay() {
    if (!this.canNextDay()) {
      this.audio.denied();
      this.showToast(
        this.isOpen
          ? 'Fermez le magasin avant de terminer la journée.'
          : 'Attendez que les clients soient partis.',
        '#ffd27d',
        3000,
      );
      return;
    }
    this.money -= TUNING.rent;
    this.day += 1;
    this.dayTime = 0;
    this.dayOver = false;
    this.daySummary = null;
    this.closingTimer = 0;
    this.dayStats = { revenue: 0, sold: 0, caught: 0, stolen: 0 };
    this.customers.reset();
    this.orders = [];
    if (this.sale.customer) this.cancelSale(this.sale.customer);
    this.isOpen = false;
    this.sign.setOpen(false);
    this.signTargetAngle = 0;
    this.sign.pivot.rotation.y = 0;
    this.audio.ding();
    this.showToast(`Jour ${this.day} — loyer payé (${money(TUNING.rent)}). Ouvrez le magasin !`, '#9fe7ff', 6000);
    this.redrawAll();
  }

  clockString() {
    if (this.dayOver) return '19:00';
    const frac = Math.min(1, this.dayTime / TUNING.daySeconds);
    const totalMinutes = Math.floor(TUNING.openHour * 60 + frac * (TUNING.closeHour - TUNING.openHour) * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // -----------------------------------------------------------------------
  //  Aides pour l'interface
  // -----------------------------------------------------------------------
  queueCount() {
    return this.customers.queue.length;
  }

  activeThieves() {
    return this.customers.activeThieves();
  }

  shelfStock(productId) {
    return this.shelves
      .filter((s) => s.owned && s.product && s.product.id === productId)
      .reduce((sum, s) => sum + s.stock, 0);
  }

  pendingOrdersFor(productId) {
    return this.orders.filter((o) => o.product.id === productId).length * TUNING.orderSize;
  }

  priceOf(productId) {
    const shelf = this.shelves.find(
      (s) => s.owned && s.product && s.product.id === productId,
    );
    return shelf ? shelf.price : PRODUCT_BY_ID[productId].price;
  }

  showToast(text, color = '#eaf1fb', ms = 3000) {
    this.toast = { text, color, until: performance.now() + ms };
    if (this.hud) this.hud.redraw();
  }

  redrawTerminal() {
    if (this.terminal) this.terminal.redraw();
  }

  redrawAll() {
    if (this.hud) this.hud.redraw();
    if (this.terminal) this.terminal.redraw();
    if (this.registerPanel) this.registerPanel.redraw();
    for (const s of this.shelves) s.redrawTag();
  }
}

function snapTo(value, step) {
  return Math.round(value / step) * step;
}

function overlapAABB(ax, az, ahx, ahz, bx, bz, bhx, bhz) {
  return Math.abs(ax - bx) < ahx + bhx && Math.abs(az - bz) < ahz + bhz;
}
