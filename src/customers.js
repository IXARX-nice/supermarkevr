import * as THREE from 'three';
import { createPerson, createProductBox, makeAlertSprite } from './models.js';
import { TUNING, QUEUE, ROOM } from './config.js';

// ---------------------------------------------------------------------------
//  Clients, files d'attente et voleurs
// ---------------------------------------------------------------------------
const GAP = 2.7;

function gapFor(x) {
  return x <= 0 ? -GAP : GAP;
}

function d2(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

export class CustomerManager {
  constructor(game) {
    this.game = game;
    this.customers = [];
    this.queue = [];
    this.spawnTimer = 4;
    this.time = 0;
  }

  reset() {
    for (const c of this.customers) {
      this.game.scene.remove(c.group);
    }
    this.customers.length = 0;
    this.queue.length = 0;
    this.spawnTimer = 3;
  }

  get count() {
    return this.customers.length;
  }

  get thiefCount() {
    return this.customers.filter((c) => c.thief && !c.caught && !c.escaped).length;
  }

  update(dt) {
    this.time += dt;
    const game = this.game;

    if (game.isOpen && !game.dayOver && this.customers.length < TUNING.maxCustomers) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const spawned = this.spawnCustomer();
        this.spawnTimer = spawned
          ? TUNING.spawnMin + Math.random() * (TUNING.spawnMax - TUNING.spawnMin)
          : 2.5;
      }
    }

    for (const c of [...this.customers]) {
      c.update(dt);
      if (c.removeMe) this.remove(c);
    }
  }

  remove(customer) {
    const i = this.customers.indexOf(customer);
    if (i >= 0) this.customers.splice(i, 1);
    this.game.scene.remove(customer.group);
    customer.dispose?.();
  }

  // Fermeture du magasin : on vide la file et tout le monde prend la sortie.
  closeShop() {
    if (this.game.sale.customer) this.game.cancelSale(this.game.sale.customer);
    this.queue.length = 0;
    for (const c of [...this.customers]) {
      c.queueIndex = -1;
      c.inSale = false;
      if (c.removeMe || c.ragdoll) continue;
      if (c.state !== 'leaving' && c.state !== 'fleeing') c.leaveAngry(true);
    }
  }

  availableShelves(thief) {
    return this.game.shelves.filter((s) => {
      if (!s.owned || !s.product || s.stock <= 0) return false;
      return true;
    });
  }

  spawnCustomer() {
    const game = this.game;
    const thief = Math.random() < TUNING.thiefChance && game.day > 1;
    const available = this.availableShelves(thief);
    if (available.length === 0) return false;

    const customer = new Customer(this, { thief });
    const shuffled = [...available].sort(() => Math.random() - 0.5);
    const wanted = thief
      ? 1
      : 1 + (Math.random() < 0.55 ? 1 : 0) + (Math.random() < 0.2 ? 1 : 0);
    customer.targetShelves = shuffled.slice(0, Math.min(wanted, 3));

    customer.group.position.set(-0.9 + Math.random() * 1.8, 0, -14.4);
    customer.group.rotation.y = 0;
    game.scene.add(customer.group);
    this.customers.push(customer);

    game.audio.ding();

    const first = customer.targetShelves[0];
    const gap = gapFor(first.slot.x);
    const row = first.slot.z < -3 ? 0 : 1;
    const path = [
      { x: 0, z: -10.3 },
      { x: gap, z: -8.4 },
      { x: gap, z: -4.85 },
    ];
    if (row === 1) path.push({ x: gap, z: 1.15 });
    path.push({ x: first.slot.x, z: first.slot.z + 1.35 });
    customer.setPath(path, () => customer.arriveAtShelf());
    customer.state = 'enter';
    return true;
  }

  queueSlot(index) {
    return { x: QUEUE.x, z: QUEUE.z - index * QUEUE.spacing };
  }

  enqueue(customer) {
    this.queue.push(customer);
    customer.queueIndex = this.queue.length - 1;
    const slot = this.queueSlot(customer.queueIndex);
    customer.state = 'toQueue';
    customer.setPath([slot], () => customer.arriveInQueue());
  }

  reflowQueue() {
    this.queue.forEach((c, index) => {
      c.queueIndex = index;
      const slot = this.queueSlot(index);
      if (index === 0) {
        if (c.state === 'waiting') {
          this.game.beginSale(c);
        } else {
          c.state = 'toQueue';
          c.setPath([slot], () => c.arriveInQueue());
        }
      } else if (c.state === 'waiting') {
        c.state = 'toQueue';
        c.setPath([slot], () => c.arriveInQueue());
      } else if (c.state === 'toQueue') {
        c.setPath([slot], () => c.arriveInQueue());
      }
    });
  }

  removeFromQueue(customer) {
    const i = this.queue.indexOf(customer);
    if (i >= 0) this.queue.splice(i, 1);
    this.reflowQueue();
  }

  serve(customer) {
    this.removeFromQueue(customer);
    customer.leaveHappy();
  }

  catchThief(customer) {
    if (!customer.exposed || customer.caught || customer.escaped) return false;
    customer.caught = true;
    customer.hasItem = false;
    if (customer.alert) customer.alert.visible = false;
    customer.flee();
    return true;
  }

  activeThieves() {
    return this.customers.filter((c) => c.exposed && !c.caught && !c.escaped).length;
  }

  scanExit(customer) {
    if (customer.scannedAtExit) return;
    customer.scannedAtExit = true;
    const unpaid = customer.items.length > 0 && !customer.paid;
    if (unpaid) {
      customer.exposeThief();
      customer.state = 'fleeing';
      customer.stunTimer = TUNING.scannerStun;
      customer.speed = TUNING.thiefSpeed;
      this.game.onScannerAlarm(customer);
    } else {
      this.game.onScannerClear(customer);
    }
  }
}

// ---------------------------------------------------------------------------
//  Un client
// ---------------------------------------------------------------------------
export class Customer {
  constructor(manager, { thief }) {
    this.manager = manager;
    this.game = manager.game;
    this.thief = thief;
    this.group = createPerson({ thief });
    this.group.userData.customer = this;

    this.state = 'enter';
    this.items = [];
    this.targetShelves = [];
    this.currentRow = 0;
    this.path = [];
    this.onArrive = null;
    this.speed = thief ? TUNING.thiefSpeed : TUNING.customerSpeed;
    this.walkPhase = Math.random() * 6;
    this.waitTime = 0;
    this.browseTime = 0;
    this.queueIndex = -1;
    this.inSale = false;
    this.caught = false;
    this.escaped = false;
    this.hasItem = false;
    this.removeMe = false;
    this.lost = false;
    this.exposed = false;
    this.paid = false;
    this.scannedAtExit = false;
    this.lastZ = this.group.position.z;
    this.stunTimer = 0;
    this.hitCooldown = 0;
    this.ragdoll = false;
    this.ragdollAngle = 0;
    this.ragdollVel = 0;
    this.ragdollSign = 1;
    this.ragdollPhase = 'fall';
    this.ragdollTime = 0;
    this.ragdollDownTime = 0;
    this.ragdollSpin = 0;
    this.ragdollSlide = { x: 0, z: 0 };
    this.prevState = null;
    this.prevPath = null;
    this.prevOnArrive = null;
    this.refusedCount = 0;
    this.blinkCountdown = 1.5 + Math.random() * 3;
    this.blinkAnim = 0;
    this.stuckTime = 0;
    this.stuckCount = 0;
    this.exitStuckTime = 0;
    this.lastExitX = this.group.position.x;
    this.lastExitZ = this.group.position.z;
    this.lastMoveX = this.group.position.x;
    this.lastMoveZ = this.group.position.z;
  }

  get position() {
    return this.group.position;
  }

  setPath(points, onArrive = null) {
    this.path = points.map((p) => ({ x: p.x, z: p.z }));
    this.onArrive = onArrive;
  }

  update(dt) {
    const g = this.group;
    let moving = false;

    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.ragdoll) {
      this.updateRagdoll(dt);
      return;
    }

    // Magasin fermé (19:00) : tout client encore à l'intérieur doit sortir,
    // sinon il reste planté devant la caisse et bloque la journée suivante.
    if (
      this.game.dayOver &&
      this.state !== 'leaving' &&
      this.state !== 'fleeing'
    ) {
      this.leaveAngry(true);
    }

    if (this.stunTimer > 0) {
      this.stunTimer -= dt;
    } else if (this.path.length > 0) {
      const target = this.path[0];
      const dx = target.x - g.position.x;
      const dz = target.z - g.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 0.12) {
        this.path.shift();
        if (this.path.length === 0) {
          const cb = this.onArrive;
          this.onArrive = null;
          if (cb) cb();
        }
      } else {
        moving = true;
        const step = Math.min(dist, this.speed * dt);
        g.position.x += (dx / dist) * step;
        g.position.z += (dz / dist) * step;
        this.game.resolveCircle(g.position, 0.34, { allowDoor: true });
        const targetYaw = Math.atan2(dx, dz);
        g.rotation.y = lerpAngle(g.rotation.y, targetYaw, 1 - Math.exp(-10 * dt));
        this.walkPhase += dt * (this.thief ? 14 : 8.5);
      }
    }

    // portique antivol : on ne sait pas qu'un client vole avant la sortie
    if (
      (this.state === 'leaving' || this.state === 'fleeing') &&
      !this.scannedAtExit &&
      this.lastZ > TUNING.scannerZ &&
      g.position.z <= TUNING.scannerZ
    ) {
      this.manager.scanExit(this);
    }
    this.lastZ = g.position.z;

    // anti-blocage : une gondole mal placée ne doit pas figer un client.
    if (moving && (this.state === 'enter' || this.state === 'toQueue')) {
      const travelled = Math.hypot(
        g.position.x - this.lastMoveX,
        g.position.z - this.lastMoveZ,
      );
      this.lastMoveX = g.position.x;
      this.lastMoveZ = g.position.z;
      if (travelled < this.speed * dt * 0.3) this.stuckTime += dt;
      else this.stuckTime = 0;
      if (this.stuckTime > 3.5) {
        this.stuckTime = 0;
        this.stuckCount += 1;
        this.path.length = 0;
        this.onArrive = null;
        if (this.stuckCount > 1) {
          this.leaveAngry(true);
        } else if (this.items.length > 0) {
          this.goToQueue();
        } else if (this.targetShelves.length > 1) {
          this.targetShelves.shift();
          this.goToNextShelf();
        } else {
          this.leaveAngry(true);
        }
      }
    } else {
      this.stuckTime = 0;
      this.lastMoveX = g.position.x;
      this.lastMoveZ = g.position.z;
    }

    // Anti-blocage à la sortie : si un client « marche » sur place sur le
    // seuil (porte étroite, objet poussé, angle…), on le recadre vers l'axe
    // de la porte puis on le fait sortir. Sans ça, il bloquait la journée.
    if (
      moving &&
      (this.state === 'leaving' || this.state === 'fleeing') &&
      this.path.length > 0
    ) {
      const travelled = Math.hypot(
        g.position.x - this.lastExitX,
        g.position.z - this.lastExitZ,
      );
      this.lastExitX = g.position.x;
      this.lastExitZ = g.position.z;
      if (travelled < this.speed * dt * 0.25) this.exitStuckTime += dt;
      else this.exitStuckTime = 0;

      if (this.exitStuckTime > 2) {
        this.exitStuckTime = 0;
        if (g.position.z < ROOM.minZ - 0.8) {
          this.finishExit();
        } else {
          const exitPoints =
            g.position.z < -10.3
              ? [{ x: 0, z: -14.8 }]
              : [{ x: 0, z: -10.3 }, { x: 0, z: -14.8 }];
          this.setPath(exitPoints, () => this.finishExit());
        }
      }
    } else {
      this.exitStuckTime = 0;
      this.lastExitX = g.position.x;
      this.lastExitZ = g.position.z;
    }

    // animation de marche
    const parts = g.userData.parts;
    if (parts) {
      const swing = moving ? Math.sin(this.walkPhase) * 0.55 : 0;
      parts.leftLeg.rotation.x = swing;
      parts.rightLeg.rotation.x = -swing;
      parts.leftArm.rotation.x = -swing * 0.7;
      parts.rightArm.rotation.x = swing * 0.7;
      const bob = moving ? Math.abs(Math.sin(this.walkPhase)) * 0.025 : 0;
      parts.head.position.y = 1.34 + bob;
      if (parts.eyes) {
        this.blinkCountdown -= dt;
        if (this.blinkCountdown <= 0) {
          this.blinkCountdown = 2 + Math.random() * 4.5;
          this.blinkAnim = 0.12;
        }
        if (this.blinkAnim > 0) {
          this.blinkAnim -= dt;
          const t = Math.max(0.08, Math.abs(Math.cos((1 - this.blinkAnim / 0.12) * Math.PI * 0.5)));
          parts.eyes.scale.y = t;
        } else {
          parts.eyes.scale.y = 1;
        }
      }
    }

    if (this.alert) {
      this.alert.position.y = 2.0 + Math.sin(this.manager.time * 6) * 0.07;
      this.alert.material.rotation = Math.sin(this.manager.time * 4) * 0.15;
    }

    switch (this.state) {
      case 'browse': {
        this.browseTime -= dt;
        // regarde l'étagère
        const shelf = this.targetShelves[0];
        if (shelf) {
          const yaw = Math.atan2(shelf.slot.x - g.position.x, shelf.slot.z - g.position.z);
          g.rotation.y = lerpAngle(g.rotation.y, yaw, 1 - Math.exp(-6 * dt));
        }
        if (this.browseTime <= 0) {
          this.takeNextProduct();
        }
        break;
      }
      case 'waiting': {
        this.waitTime += dt;
        if (!this.inSale && this.waitTime > TUNING.patience) {
          this.leaveAngry();
        }
        break;
      }
      case 'fleeing':
      case 'leaving': {
        if (g.position.z < -14.0 && this.path.length === 0) {
          this.finishExit();
        }
        break;
      }
      default:
        break;
    }
  }

  arriveAtShelf() {
    this.pruneTargets();
    const shelf = this.targetShelves[0];
    if (!shelf) {
      if (this.items.length > 0) this.goToQueue();
      else this.leaveAngry(true);
      return;
    }
    this.currentRow = shelf.slot.z < -3 ? 0 : 1;
    this.state = 'browse';
    this.browseTime = 1.1 + Math.random() * 1.2;
    // face à l'étagère
    this.group.rotation.y = Math.PI;
  }

  // Une gondole peut être supprimée pendant que des clients la visent.
  pruneTargets() {
    if (!this.targetShelves.some((s) => !s || !s.owned)) return;
    this.targetShelves = this.targetShelves.filter((s) => s && s.owned);
  }

  wantsToBuy(shelf) {
    if (!shelf.product) return false;
    if (shelf.price <= 0) return true;
    const base = Math.max(0.01, shelf.product.price);
    const ratio = shelf.price / base;
    const excess = Math.max(0, ratio - 1);
    // Pile ou face caché : ×2 le prix de base = 50 % de chance d'acheter.
    const chance = 1 / (1 + Math.pow(excess, TUNING.priceFairness));
    return Math.random() < chance;
  }

  exposeThief() {
    if (this.exposed) return;
    this.exposed = true;
    if (!this.alert) {
      this.alert = makeAlertSprite();
      this.alert.position.y = 2.0;
      this.group.add(this.alert);
    }
    this.alert.visible = true;
  }

  beginStolenExit() {
    this.state = 'leaving';
    this.inSale = false;
    this.speed = TUNING.customerSpeed * 0.95;
    this.exitPath();
  }

  takeNextProduct() {
    this.pruneTargets();
    const shelf = this.targetShelves.shift();
    if (shelf && shelf.owned) {
      if (this.thief || this.wantsToBuy(shelf)) {
        const product = this.game.takeFromShelf(shelf);
        if (product) {
          this.items.push({ product, price: shelf.price });
          this.addBasketItem(product);
          this.hasItem = true;
          this.game.audio.pickup();
        }
      } else {
        this.refusedCount += 1;
      }
    }

    if (this.thief) {
      if (this.hasItem) {
        // Il sort calmement : le portique le détectera à la porte.
        this.beginStolenExit();
      } else {
        this.leaveAngry(true);
      }
      return;
    }

    if (this.targetShelves.length > 0) {
      this.goToNextShelf();
    } else if (this.items.length === 0) {
      this.leaveAngry(true);
    } else {
      this.goToQueue();
    }
  }

  goToNextShelf() {
    this.pruneTargets();
    const next = this.targetShelves[0];
    if (!next) {
      if (this.items.length > 0) this.goToQueue();
      else this.leaveAngry(true);
      return;
    }
    const targetRow = next.slot.z < -3 ? 0 : 1;
    const gap = gapFor(next.slot.x);
    const path = [];
    if (this.currentRow === 0 && targetRow === 0) {
      path.push({ x: next.slot.x, z: -4.85 });
    } else if (this.currentRow === 0 && targetRow === 1) {
      path.push({ x: gap, z: -4.85 }, { x: gap, z: 1.15 }, { x: next.slot.x, z: 1.15 });
    } else if (this.currentRow === 1 && targetRow === 1) {
      path.push({ x: next.slot.x, z: 1.15 });
    } else {
      path.push({ x: gap, z: 1.15 }, { x: gap, z: -4.85 }, { x: next.slot.x, z: -4.85 });
    }
    this.state = 'enter';
    this.setPath(path, () => this.arriveAtShelf());
  }

  goToQueue() {
    const gap = gapFor(this.group.position.x);
    const path = [];
    if (this.currentRow === 0) {
      path.push({ x: gap, z: -4.85 }, { x: gap, z: 1.15 });
    }
    path.push({ x: 0, z: 3.6 });
    this.state = 'toQueue';
    this.setPath(path, () => this.manager.enqueue(this));
  }

  arriveInQueue() {
    this.state = 'waiting';
    this.waitTime = 0;
    this.group.rotation.y = 0;
    if (this.queueIndex === 0) {
      this.game.beginSale(this);
    }
  }

  addBasketItem(product) {
    const box = createProductBox(product, 0.18, 0.16, 0.14);
    box.position.set((Math.random() - 0.5) * 0.16, 0.11, (Math.random() - 0.5) * 0.12);
    box.rotation.y = Math.random() * 0.8 - 0.4;
    this.group.userData.basket.add(box);
  }

  clearBasket() {
    const basket = this.group.userData.basket;
    while (basket.children.length > 0) {
      const child = basket.children[0];
      basket.remove(child);
    }
  }

  beginBeingServed() {
    this.inSale = true;
    this.waitTime = 0;
    this.clearBasket();
  }

  leaveHappy() {
    this.state = 'leaving';
    this.inSale = false;
    this.group.rotation.y = 0;
    this.speed = TUNING.customerSpeed * 1.1;
    this.exitPath();
  }

  leaveAngry(empty = false) {
    if (this.inSale) this.game.cancelSale(this);
    // Évite les « fantômes » dans la file quand un client part de lui-même.
    this.manager.removeFromQueue(this);
    this.state = 'leaving';
    this.inSale = false;
    // Il abandonne son panier : pas de faux vol au portique.
    this.items.length = 0;
    this.clearBasket();
    this.game.onCustomerLeave(this, empty ? 'empty' : 'angry');
    this.speed = TUNING.customerSpeed * 1.15;
    this.exitPath();
  }

  flee() {
    this.state = 'fleeing';
    this.inSale = false;
    this.speed = TUNING.thiefSpeed;
    this.exitPath();
  }

  // -----------------------------------------------------------------------
  //  Ragdoll : renversé par un objet lancé
  // -----------------------------------------------------------------------
  knockDown(velocity) {
    if (this.ragdoll || this.removeMe) return false;
    const vx = velocity?.x || 0;
    const vz = velocity?.z || 0;
    const speed = Math.hypot(vx, vz);
    if (speed < 1.5) return false;

    this.ragdoll = true;
    this.ragdollAngle = 0;
    this.ragdollVel = 1.6 + Math.min(5.5, speed * 0.65);
    this.ragdollPhase = 'fall';
    this.ragdollTime = 0;
    this.ragdollDownTime = 0;
    const yaw = this.group.rotation.y;
    const dot = vx * Math.sin(yaw) + vz * Math.cos(yaw);
    this.ragdollSign = dot >= 0 ? 1 : -1;
    this.ragdollSpin = (Math.random() - 0.5) * 2.2;
    this.ragdollSlide.x = Math.max(-2.6, Math.min(2.6, vx * 0.17));
    this.ragdollSlide.z = Math.max(-2.6, Math.min(2.6, vz * 0.17));

    this.prevState = this.state;
    this.prevPath = this.path.map((p) => ({ x: p.x, z: p.z }));
    this.prevOnArrive = this.onArrive;
    this.state = 'ragdoll';
    this.path.length = 0;
    this.onArrive = null;
    this.stunTimer = 0;
    this.hitCooldown = TUNING.ragdollCooldown;
    this.game.audio.punch();
    if (!this.caught) {
      this.game.showToast(
        this.thief ? 'Le voleur est sonné !' : 'Aïe ! Le client a été percuté…',
        '#ffb36b',
        2200,
      );
    }
    return true;
  }

  updateRagdoll(dt) {
    this.ragdollTime += dt;
    const g = this.group;

    if (this.ragdollPhase === 'fall') {
      this.ragdollVel += 10.5 * dt;
      this.ragdollAngle += this.ragdollVel * dt;
      if (this.ragdollAngle >= Math.PI / 2) {
        this.ragdollAngle = Math.PI / 2;
        if (Math.abs(this.ragdollVel) > 2.2) {
          this.ragdollVel *= -0.18;
        } else {
          this.ragdollVel = 0;
          this.ragdollPhase = 'down';
          this.ragdollDownTime = 0;
        }
      }
    } else if (this.ragdollPhase === 'down') {
      this.ragdollDownTime += dt;
      if (this.ragdollDownTime > 1.35) {
        this.ragdollPhase = 'up';
        this.ragdollTime = 0;
      }
    } else {
      this.ragdollAngle = Math.max(0, this.ragdollAngle - dt * 4.8);
      if (this.ragdollAngle <= 0.001) {
        this.endRagdoll();
        return;
      }
    }

    // glisse au sol puis s'arrête
    g.position.x += this.ragdollSlide.x * dt;
    g.position.z += this.ragdollSlide.z * dt;
    const decay = Math.exp(-3.4 * dt);
    this.ragdollSlide.x *= decay;
    this.ragdollSlide.z *= decay;
    this.game.resolveCircle(g.position, 0.34, { allowDoor: true });

    g.rotation.x = this.ragdollAngle * this.ragdollSign;
    g.rotation.y += this.ragdollSpin * dt;
    this.ragdollSpin *= Math.exp(-2.6 * dt);

    const parts = g.userData.parts;
    if (parts) {
      const k = this.ragdollPhase === 'fall' ? 1 : 0.3;
      const flail = Math.sin(this.ragdollTime * 22) * k;
      parts.leftArm.rotation.x = flail * 0.9;
      parts.rightArm.rotation.x = -flail * 0.9;
      parts.leftLeg.rotation.x = -flail * 0.7;
      parts.rightLeg.rotation.x = flail * 0.7;
      parts.head.position.y = 1.34;
      if (parts.eyes) parts.eyes.scale.y = 1;
    }
  }

  endRagdoll() {
    this.ragdoll = false;
    this.ragdollAngle = 0;
    this.ragdollTime = 0;
    const g = this.group;
    g.rotation.x = 0;

    const parts = g.userData.parts;
    if (parts) {
      parts.leftArm.rotation.set(0, 0, 0.12);
      parts.rightArm.rotation.set(0, 0, -0.12);
      parts.leftLeg.rotation.x = 0;
      parts.rightLeg.rotation.x = 0;
      parts.head.position.y = 1.34;
      if (parts.eyes) parts.eyes.scale.y = 1;
    }

    const state =
      this.prevState && this.prevState !== 'ragdoll' ? this.prevState : 'enter';
    const interrupted = this.state !== 'ragdoll';

    if (!interrupted) {
      this.state = state;
      if (this.prevPath && this.prevPath.length > 0) {
        this.path = this.prevPath;
        this.onArrive = this.prevOnArrive;
      } else {
        this.path = [];
        this.onArrive = null;
      }
    }
    this.prevState = null;
    this.prevPath = null;
    this.prevOnArrive = null;

    if (interrupted) return;

    if ((state === 'leaving' || state === 'fleeing') && this.path.length === 0) {
      this.exitPath();
    } else if (state === 'waiting') {
      this.waitTime = 0;
      if (!this.inSale && this.queueIndex >= 0 && this.manager.queue.includes(this)) {
        const slot = this.manager.queueSlot(this.queueIndex);
        this.state = 'toQueue';
        this.setPath([slot], () => this.arriveInQueue());
      }
    } else if (state === 'browse') {
      this.browseTime = Math.max(0.6, this.browseTime);
    }
  }

  exitPath() {
    const gap = gapFor(this.group.position.x);
    // Le point de sortie reste dans la largeur de la porte : sinon le client
    // vise un point derrière le mur et se bloque sur le seuil.
    const exitX = Math.max(-1.05, Math.min(1.05, this.group.position.x * 0.2));
    const path = [];
    if (this.group.position.z < -8.0) {
      // déjà près de la porte : sortie directe
      path.push({ x: 0, z: -10.3 }, { x: exitX, z: -14.6 });
      this.setPath(path, () => this.finishExit());
      return;
    }
    if (this.group.position.z < 3.0) {
      if (this.currentRow === 0) {
        path.push({ x: gap, z: -4.85 });
      } else {
        path.push({ x: gap, z: 1.15 });
      }
      path.push({ x: gap, z: -4.85 }, { x: gap, z: -8.4 });
    } else {
      path.push({ x: gap, z: 1.15 }, { x: gap, z: -4.85 }, { x: gap, z: -8.4 });
    }
    path.push({ x: 0, z: -10.3 }, { x: exitX, z: -14.6 });
    this.setPath(path, () => this.finishExit());
  }

  finishExit() {
    if (this.removeMe) return;
    this.removeMe = true;
    const unpaid = this.items.length > 0 && !this.paid;
    if (unpaid && !this.caught && !this.escaped) {
      this.escaped = true;
      this.exposeThief();
      this.game.onThiefEscape(this);
    }
  }

  dispose() {}
}

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
