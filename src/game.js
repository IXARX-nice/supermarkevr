import * as THREE from 'three';
import {
  PRODUCTS,
  PRODUCT_BY_ID,
  TUNING,
  SHELF,
  SHELF_SLOTS,
  DELIVERY,
  QUEUE,
} from './config.js';
import { buildWorld } from './world.js';
import { buildShelfMesh, createProductBox, createCrate, productMaterials } from './models.js';
import { CustomerManager } from './customers.js';
import {
  CanvasPanel,
  drawHUD,
  drawTerminal,
  drawShelfTag,
  drawRegister,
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
  constructor(game, index, slot) {
    this.game = game;
    this.index = index;
    this.slot = slot;
    this.owned = false;
    this.product = null;
    this.stock = 0;
    this.price = 0;
    this.capacity = SHELF.capacity;
    this.group = null;
    this.boxes = [];
    this.tagPanel = null;
    this.id = `shelf-${index}`;
  }

  install() {
    if (this.owned) return;
    const mesh = buildShelfMesh(SHELF);
    this.group = mesh.group;
    this.group.position.set(this.slot.x, 0, this.slot.z);
    this.game.scene.add(this.group);
    this.tierY = mesh.tierY;

    // affiche promotionnelle au dos de la gondole (visible depuis l'entrée)
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.0),
      new THREE.MeshStandardMaterial({ map: shelfBackPosterTexture(), roughness: 0.9 }),
    );
    poster.position.set(0, 1.45, -SHELF.depth / 2 - 0.022);
    poster.rotation.y = Math.PI;
    this.group.add(poster);

    const cols = [-0.87, -0.29, 0.29, 0.87];
    for (let tier = 0; tier < SHELF.tiers; tier++) {
      for (let col = 0; col < 4; col++) {
        const box = createProductBox(PRODUCTS[0]);
        box.position.set(cols[col], this.tierY[tier] + 0.2, 0.1);
        box.rotation.y = (Math.random() - 0.5) * 0.12;
        box.visible = false;
        this.group.add(box);
        this.boxes.push(box);
      }
    }

    // étiquette de prix interactive
    const panel = new CanvasPanel({
      width: 0.66,
      height: 0.42,
      pixelWidth: 384,
      pixelHeight: 240,
      draw: (ctx, p) => drawShelfTag(p, this),
    });
    panel.mesh.position.set(0, 1.76, SHELF.depth / 2 + 0.04);
    this.group.add(panel.mesh);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.46, 0.02),
      new THREE.MeshStandardMaterial({ color: '#1c2430', roughness: 0.8 }),
    );
    frame.position.set(0, 1.76, SHELF.depth / 2 + 0.025);
    this.group.add(frame);

    this.tagPanel = panel;
    this.owned = true;
    this.game.panels.push(panel);
    this.game.addTarget(panel.mesh);
    this.game.refs.slotPads[this.index].visible = false;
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
      this.boxes[i].visible = this.product !== null && i < this.stock;
    }
  }

  adjustPrice(delta) {
    if (!this.product) return;
    const min = 0.5;
    const max = this.product.price * 3;
    this.price = Math.max(min, Math.min(max, Math.round((this.price + delta) * 10) / 10));
    this.game.audio.click();
    this.redrawTag();
    this.game.redrawTerminal();
  }

  redrawTag() {
    if (this.tagPanel) this.tagPanel.redraw();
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

    this.targets = new Set();
    this.targetList = [];
    this.panels = [];

    this.refs = buildWorld(scene);
    this.sign = this.refs.sign;
    this.sign.board.userData.interactable = { kind: 'sign', object: this.sign.board };
    this.addTarget(this.sign.board);

    // ces collections doivent exister avant la création des panneaux,
    // car leurs fonctions de dessin lisent déjà l'état du jeu.
    this.shelves = [];
    this.customers = new CustomerManager(this);

    this.setupPanels();
    this.setupShelves();

    // toast de bienvenue
    this.showToast('Bienvenue ! Ouvrez avec le panneau à l’entrée ou le terminal.', '#9fe7ff', 9000);
  }

  emptySale() {
    return { customer: null, items: [], meshes: [], total: 0, scanned: 0, ready: false };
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

    this.panels.push(this.terminal, this.registerPanel);
  }

  setupShelves() {
    this.shelves = SHELF_SLOTS.map((slot, i) => new Shelf(this, i, slot));
    const initial = ['cereales', 'lait', 'pain'];
    for (let i = 0; i < 3; i++) {
      this.shelves[i].install();
      this.shelves[i].assignProduct(PRODUCT_BY_ID[initial[i]], 12);
    }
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
    this.customers.update(dt);
    this.updateOrders(dt);
    this.updateSign(dt);
    this.updateDoors(dt);
    this.updateSparkles(dt);
    this.updateAlarm(dt);

    if (this.isOpen && !this.dayOver) {
      this.dayTime += dt;
      if (this.dayTime >= TUNING.daySeconds) {
        this.dayTime = TUNING.daySeconds;
        this.endDay();
      }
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
    const shelf = this.shelves.find((s) => !s.owned);
    if (!shelf) {
      this.audio.denied();
      this.showToast('Toutes les étagères sont déjà installées.', '#ff8a94');
      return;
    }
    if (this.money < TUNING.shelfCost) {
      this.audio.denied();
      this.showToast('Pas assez d’argent pour une étagère.', '#ff8a94');
      return;
    }
    this.money -= TUNING.shelfCost;
    shelf.install();
    this.audio.buy();
    this.showToast(`Étagère installée (−${money(TUNING.shelfCost)}).`, '#39e6a0');
    this.redrawAll();
  }

  spawnCrate(product) {
    const crate = createCrate(product);
    crate.userData.product = product;
    crate.userData.remaining = TUNING.orderSize;
    const idx = this.crates.length;
    const ox = ((idx % 3) - 1) * 0.75;
    const oz = (Math.floor(idx / 3) % 2) * 0.75;
    crate.position.set(DELIVERY.x + ox, 0, DELIVERY.z + oz);
    crate.rotation.y = Math.random() * Math.PI;
    crate.userData.interactable = {
      kind: 'crate',
      object: crate,
      grabMode: 'attach',
    };
    this.scene.add(crate);
    this.crates.push(crate);
    this.addTarget(crate);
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

  removeCrate(crate) {
    if (crate.parent) crate.parent.remove(crate);
    else this.scene.remove(crate);
    this.removeTarget(crate);
    const i = this.crates.indexOf(crate);
    if (i >= 0) this.crates.splice(i, 1);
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

  completeSale() {
    const sale = this.sale;
    if (!sale.customer || !sale.ready) {
      this.audio.denied();
      return;
    }
    const total = sale.total;
    const customer = sale.customer;
    this.money += total;
    this.dayStats.revenue += total;
    this.dayStats.sold += sale.scanned;
    this.stats.served += 1;
    this.audio.cash();
    this.addSparkle(new THREE.Vector3(0.9, 1.4, 7.6), '#ffd76e', 12);
    this.showToast(`Encaissé : +${money(total)} — merci !`, '#39e6a0', 3000);

    for (const mesh of sale.meshes) {
      this.scene.remove(mesh);
      this.removeTarget(mesh);
    }
    this.sale = this.emptySale();
    this.customers.serve(customer);
    this.registerPanel.redraw();
    this.hud.redraw();
    this.redrawTerminal();
  }

  cancelSale(customer) {
    if (this.sale.customer !== customer) return;
    for (const mesh of this.sale.meshes) {
      this.scene.remove(mesh);
      this.removeTarget(mesh);
    }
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

  onThiefTakesItem(customer) {
    this.showToast('⚠ VOL ! Frappez le voleur avec la gâchette !', '#ff8a94', 4000);
    this.audio.alarm();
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
      if (!c.thief || c.caught || c.escaped) continue;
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
      this.audio.pickup();
      this.showToast('Caisse prise. Approchez une étagère et appuyez sur la gâchette.', '#9fe7ff', 3500);
      return { mode: 'attach', object: it.object, interactable: it };
    }
    if (it.kind === 'sign') {
      this.beginSignGrab(hand);
      return { mode: 'custom', object: it.object, interactable: it };
    }
    return null;
  }

  handleRelease(hand, object, mode) {
    if (mode === 'custom') {
      this.endSignGrab();
      return;
    }
    if (mode === 'attach' && object) {
      if (this.heldCrate === object) this.heldCrate = null;
      object.position.y = 0;
      object.rotation.x = 0;
      object.rotation.z = 0;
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
  //  Journée
  // -----------------------------------------------------------------------
  endDay() {
    if (this.dayOver) return;
    this.dayOver = true;
    this.isOpen = false;
    this.sign.setOpen(false);
    this.signTargetAngle = 0;
    this.daySummary = {
      revenue: this.dayStats.revenue,
      sold: this.dayStats.sold,
      caught: this.dayStats.caught,
      stolen: this.dayStats.stolen,
    };
    this.audio.dayEnd();
    this.showToast('19:00 — journée terminée !', '#ffd76e', 6000);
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
