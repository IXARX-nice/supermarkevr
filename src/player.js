import * as THREE from 'three';
import { PLAYER_SPAWN } from './config.js';

// ---------------------------------------------------------------------------
//  Une main (manette XR ou main virtuelle souris/clavier)
// ---------------------------------------------------------------------------
class Hand {
  constructor(player, index, rayObject, gripObject, isXR) {
    this.player = player;
    this.index = index;
    this.rayObject = rayObject;
    this.gripObject = gripObject;
    this.isXR = isXR;
    this.source = null;
    this.hover = null;
    this.prevTrigger = false;
    this.prevGrip = false;
    this.rayLine = null;
    this.tip = null;
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
  }

  getWorldPosition(target) {
    return this.gripObject.getWorldPosition(target);
  }

  getRay(origin, dir) {
    if (this.isXR) {
      this.rayObject.getWorldPosition(origin);
      this.rayObject.getWorldQuaternion(this._q);
      dir.set(0, 0, -1).applyQuaternion(this._q).normalize();
    } else {
      const cam = this.player.camera;
      cam.getWorldPosition(origin);
      cam.getWorldDirection(dir);
    }
  }

  pulse(strength = 0.5, duration = 40) {
    const gp = this.source?.gamepad;
    const actuator = gp?.hapticActuators?.[0];
    if (actuator && typeof actuator.pulse === 'function') {
      try {
        actuator.pulse(strength, duration);
      } catch (e) {
        /* ignore */
      }
    }
  }
}

// ---------------------------------------------------------------------------
//  Joueur : déplacement, manettes, raycast, saisie
// ---------------------------------------------------------------------------
export class Player {
  constructor({ renderer, camera, scene, game, audio }) {
    this.renderer = renderer;
    this.camera = camera;
    this.scene = scene;
    this.game = game;
    this.audio = audio;

    this.enabled = false;
    this.isXR = false;
    this.yaw = 0;
    this.pitch = 0;
    this.pointerLocked = false;
    this.dragLook = false;
    this.dragging = false;
    this.dragMoved = 0;
    this.lastMouse = { x: 0, y: 0 };
    this.snapCooldown = 0;
    this.grabs = new Map();

    this.rig = new THREE.Group();
    this.rig.position.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
    this.rig.rotation.y = PLAYER_SPAWN.yaw;
    this.scene.add(this.rig);
    this.rig.add(camera);
    camera.position.set(0, 1.62, 0);
    camera.rotation.order = 'YXZ';

    this.desktopHandObject = new THREE.Group();
    this.desktopHandObject.position.set(0.24, -0.2, -0.45);
    camera.add(this.desktopHandObject);

    this.desktopHand = new Hand(this, 10, null, this.desktopHandObject, false);
    this.xrHands = [];
    this.hands = [this.desktopHand];

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 6;
    this.origin = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.tmp2 = new THREE.Vector3();

    this.keys = new Set();
    this.crosshair = document.getElementById('crosshair');

    this.setupXRHands();
    this.setupDesktopInput();
  }

  // -----------------------------------------------------------------------
  //  Manettes XR
  // -----------------------------------------------------------------------
  setupXRHands() {
    for (let i = 0; i < 2; i++) {
      const rayObject = this.renderer.xr.getController(i);
      const gripObject = this.renderer.xr.getControllerGrip(i);
      this.rig.add(rayObject);
      this.rig.add(gripObject);

      const hand = new Hand(this, i, rayObject, gripObject, true);

      // modèle de manette
      const model = makeControllerModel();
      gripObject.add(model);

      // rayon
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -1),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: '#5fb8ff',
        transparent: true,
        opacity: 0.75,
      });
      const line = new THREE.Line(geo, mat);
      line.scale.z = 5;
      rayObject.add(line);
      hand.rayLine = line;

      const tipMat = new THREE.MeshBasicMaterial({ color: '#9fe7ff', transparent: true, opacity: 0.9 });
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), tipMat);
      tip.position.z = -5;
      rayObject.add(tip);
      hand.tip = tip;

      rayObject.addEventListener('connected', (event) => {
        hand.source = event.data;
      });
      rayObject.addEventListener('disconnected', () => {
        hand.source = null;
        hand.hover = null;
      });

      this.xrHands.push(hand);
    }
  }

  // -----------------------------------------------------------------------
  //  Souris / clavier (mode PC)
  // -----------------------------------------------------------------------
  setupDesktopInput() {
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === document.body;
      if (!this.pointerLocked && this.enabled && !this.isXR && !this.dragLook) {
        document.getElementById('pause-hint')?.classList.add('show');
      } else {
        document.getElementById('pause-hint')?.classList.remove('show');
      }
    });

    // Si le navigateur refuse le pointer lock, on bascule sur le glisser-regarder.
    document.addEventListener('pointerlockerror', () => this.enableDragLook());

    document.addEventListener('mousemove', (e) => {
      if (this.isXR || !this.enabled) return;

      if (this.pointerLocked) {
        this.lookFromDelta(e.movementX, e.movementY);
        return;
      }

      if (this.dragLook && this.dragging) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        this.dragMoved += Math.abs(dx) + Math.abs(dy);
        this.lookFromDelta(dx, dy);
      }
    });

    document.addEventListener('mousedown', (e) => {
      if (this.isXR || !this.enabled) return;
      if (e.button !== 0) return;

      if (this.pointerLocked) {
        this.game.handleTrigger(this.desktopHand.hover, this.desktopHand);
        this.desktopHand.pulse(0.3, 25);
        return;
      }

      if (this.dragLook) {
        this.dragging = true;
        this.dragMoved = 0;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        document.body.classList.add('dragging');
      }
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button !== 0 || !this.dragLook || !this.dragging) return;
      this.dragging = false;
      document.body.classList.remove('dragging');
      // un clic sans déplacement = interaction
      if (this.dragMoved < 6) {
        this.game.handleTrigger(this.desktopHand.hover, this.desktopHand);
        this.desktopHand.pulse(0.3, 25);
      }
    });

    document.addEventListener('contextmenu', (e) => {
      if (this.dragLook && this.enabled) e.preventDefault();
    });

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (!this.enabled || this.isXR) return;
      if (e.code === 'KeyE') {
        if (this.grabs.has(this.desktopHand.index)) this.releaseGrab(this.desktopHand);
        else this.tryGrab(this.desktopHand);
      }
      if (e.code === 'KeyF') {
        this.throwGrab(this.desktopHand);
      }
      if (e.code === 'KeyO') {
        this.game.toggleSign();
      }
      if (e.code === 'KeyB') {
        this.game.toggleBuildMode();
      }
      if (e.code === 'KeyR') {
        this.game.buildRotate();
      }
      if (e.code === 'Escape') {
        this.game.toggleBuildMode(false);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.dragging = false;
      document.body.classList.remove('dragging');
    });
  }

  lookFromDelta(dx, dy) {
    this.yaw -= dx * 0.0022;
    this.pitch -= dy * 0.0022;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch));
    this.rig.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  // -----------------------------------------------------------------------
  //  Cycle de vie
  // -----------------------------------------------------------------------
  startDesktop() {
    this.enabled = true;
    this.isXR = false;
    this.hands = [this.desktopHand];
    this.camera.position.set(0, 1.62, 0);
    this.camera.rotation.set(0, 0, 0);
    this.rig.position.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
    this.rig.rotation.y = PLAYER_SPAWN.yaw;
    this.yaw = PLAYER_SPAWN.yaw;
    this.pitch = 0;
    this.audio.init();
    this.requestLock();
  }

  requestLock() {
    if (this.isXR || this.dragLook) return;
    if (document.pointerLockElement === document.body) return;

    if (typeof document.body.requestPointerLock !== 'function') {
      this.enableDragLook();
      return;
    }
    try {
      const result = document.body.requestPointerLock();
      if (result && typeof result.catch === 'function') {
        result.catch(() => this.enableDragLook());
      }
    } catch (err) {
      this.enableDragLook();
    }
  }

  enableDragLook() {
    if (this.dragLook) return;
    this.dragLook = true;
    document.body.classList.add('drag-look');
    document.getElementById('pause-hint')?.classList.remove('show');
    if (this.enabled && !this.isXR) {
      this.game.showToast(
        'Souris libre : maintenez le clic et glissez pour regarder autour.',
        '#9fe7ff',
        7000,
      );
    }
  }

  enterXR() {
    this.enabled = true;
    this.isXR = true;
    this.hands = this.xrHands;
    this.grabs.clear();
    this.desktopHandObject.visible = false;
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    this.rig.position.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
    this.rig.rotation.y = PLAYER_SPAWN.yaw;
    this.yaw = PLAYER_SPAWN.yaw;
    this.pitch = 0;
    this.audio.init();
  }

  exitXR() {
    this.isXR = false;
    this.hands = [this.desktopHand];
    this.grabs.clear();
    this.desktopHandObject.visible = false;
    this.camera.position.set(0, 1.62, 0);
    this.camera.rotation.set(0, 0, 0);
    this.rig.position.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
    this.rig.rotation.y = PLAYER_SPAWN.yaw;
    this.yaw = PLAYER_SPAWN.yaw;
    this.pitch = 0;
    if (!this.dragLook) {
      document.getElementById('pause-hint')?.classList.add('show');
    }
  }

  forceRelease() {
    for (const grab of this.grabs.values()) {
      if (grab.mode === 'custom') this.game.endSignGrab();
    }
    this.grabs.clear();
  }

  // -----------------------------------------------------------------------
  //  Boucle
  // -----------------------------------------------------------------------
  update(dt) {
    if (!this.enabled) return;
    this.snapCooldown = Math.max(0, this.snapCooldown - dt);
    if (this.isXR) this.updateXR(dt);
    else this.updateDesktop(dt);
    this.updateGrab(dt);
    this.updateHover();
  }
  updateDesktop(dt) {
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 4.4 : 2.7;
    const forward = this.tmp.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = this.tmp2.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(speed * dt);
      this.rig.position.add(move);
      this.collide(this.rig.position);
    }
  }

  updateXR(dt) {
    const session = this.renderer.xr.getSession();
    if (!session) return;

    let moveX = 0;
    let moveY = 0;
    let turn = 0;
    let usedLeft = false;
    let usedRight = false;

    for (const hand of this.xrHands) {
      const gp = hand.source?.gamepad;
      if (!gp) {
        hand.prevTrigger = false;
        hand.prevGrip = false;
        continue;
      }
      const axes = gp.axes;
      const ax = axes.length >= 4 ? axes[2] : axes[0];
      const ay = axes.length >= 4 ? axes[3] : axes[1];
      const handed = hand.source.handedness;

      if (handed === 'left') {
        moveX = ax;
        moveY = ay;
        usedLeft = true;
      } else if (handed === 'right') {
        turn = ax;
        usedRight = true;
      } else if (!usedLeft) {
        moveX = ax;
        moveY = ay;
        usedLeft = true;
      } else {
        turn = ax;
        usedRight = true;
      }

      const trigger = !!gp.buttons[0]?.pressed;
      const grip = !!gp.buttons[1]?.pressed;

      if (trigger && !hand.prevTrigger) {
        this.game.handleTrigger(hand.hover, hand);
        hand.pulse(0.35, 30);
      }
      if (grip && !hand.prevGrip) this.tryGrab(hand);
      if (!grip && hand.prevGrip) this.releaseGrab(hand);

      hand.prevTrigger = trigger;
      hand.prevGrip = grip;
    }

    if (Math.abs(moveX) < 0.15) moveX = 0;
    if (Math.abs(moveY) < 0.15) moveY = 0;

    if (moveX !== 0 || moveY !== 0) {
      const e = new THREE.Euler().setFromQuaternion(
        this.camera.getWorldQuaternion(new THREE.Quaternion()),
        'YXZ',
      );
      const yaw = e.y;
      const forward = this.tmp.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = this.tmp2.set(Math.cos(yaw), 0, -Math.sin(yaw));
      const move = new THREE.Vector3();
      move.addScaledVector(right, moveX);
      move.addScaledVector(forward, -moveY);
      if (move.lengthSq() > 1) move.normalize();
      this.rig.position.addScaledVector(move, 2.2 * dt);
      this.collide(this.rig.position);
    }

    if (Math.abs(turn) > 0.7 && this.snapCooldown <= 0) {
      this.snapTurn(turn > 0 ? -Math.PI / 6 : Math.PI / 6);
      this.snapCooldown = 0.35;
    }
  }

  snapTurn(angle) {
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    this.rig.rotation.y += angle;
    this.rig.updateMatrixWorld(true);
    const newHead = this.camera.getWorldPosition(new THREE.Vector3());
    this.rig.position.x += head.x - newHead.x;
    this.rig.position.z += head.z - newHead.z;
    this.collide(this.rig.position);
  }

  collide(pos) {
    this.game.resolveCircle(pos, 0.32);
  }

  // -----------------------------------------------------------------------
  //  Saisie d'objets
  // -----------------------------------------------------------------------
  tryGrab(hand) {
    if (this.grabs.has(hand.index)) return;
    if (!hand.hover?.interactable) return;
    const result = this.game.handleGrab(hand.hover, hand);
    if (!result) return;
    if (result.mode === 'attach') {
      hand.gripObject.attach(result.object);
      result.object.position.set(0, -0.12, 0.18);
      result.object.quaternion.identity();
      result.object.scale.set(1, 1, 1);
    }
    const grab = {
      ...result,
      hand,
      velocity: new THREE.Vector3(),
      prevPos: result.object.getWorldPosition(new THREE.Vector3()),
    };
    this.grabs.set(hand.index, grab);
  }

  releaseGrab(hand) {
    const grab = this.grabs.get(hand.index);
    if (!grab) return;
    if (grab.mode === 'attach') {
      this.scene.attach(grab.object);
    }
    this.game.handleRelease(hand, grab.object, grab.mode, grab.velocity);
    this.grabs.delete(hand.index);
  }

  throwGrab(hand) {
    const grab = this.grabs.get(hand.index);
    if (!grab) return;
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    const speed = 8.5;
    grab.velocity.set(dir.x * speed, Math.max(0, dir.y * speed) + 1.4, dir.z * speed);
    this.audio.place();
    this.releaseGrab(hand);
  }

  updateGrab(dt) {
    for (const grab of this.grabs.values()) {
      if (grab.mode === 'custom') this.game.updateGrab(grab.hand, grab);
      if (grab.mode === 'attach' && grab.object && dt > 0) {
        const p = grab.object.getWorldPosition(this.tmp);
        const v = this.tmp2.set(
          (p.x - grab.prevPos.x) / dt,
          (p.y - grab.prevPos.y) / dt,
          (p.z - grab.prevPos.z) / dt,
        );
        grab.velocity.lerp(v, 0.45);
        grab.prevPos.copy(p);
      }
    }
  }

  // -----------------------------------------------------------------------
  //  Visée / survol
  // -----------------------------------------------------------------------
  updateHover() {
    const hoveredPanels = new Set();
    let anyHover = false;

    for (const hand of this.hands) {
      if (hand.isXR && !hand.source) {
        hand.hover = null;
        if (hand.rayLine) hand.rayLine.visible = false;
        if (hand.tip) hand.tip.visible = false;
        continue;
      }

      hand.getRay(this.origin, this.dir);
      this.raycaster.set(this.origin, this.dir);
      this.raycaster.far = hand.isXR ? 5 : 6;

      const hits = this.raycaster.intersectObjects(this.game.targetList, true);
      let found = null;
      for (const hit of hits) {
        let obj = hit.object;
        while (obj) {
          if (obj.userData.panel) {
            found = { hit, panel: obj.userData.panel, interactable: null, object: obj };
            break;
          }
          if (obj.userData.interactable) {
            found = { hit, panel: null, interactable: obj.userData.interactable, object: obj };
            break;
          }
          obj = obj.parent;
        }
        if (found) break;
      }
      hand.hover = found;

      if (found) {
        anyHover = true;
        if (found.panel) {
          found.panel.setHoverUV(found.hit.uv);
          hoveredPanels.add(found.panel);
        }
      }

      if (hand.isXR && hand.rayLine) {
        const dist = found ? found.hit.distance : 5;
        hand.rayLine.visible = true;
        hand.rayLine.scale.z = Math.max(0.3, dist);
        hand.rayLine.material.color.set(found ? '#39e6a0' : '#5fb8ff');
        hand.rayLine.material.opacity = found ? 0.95 : 0.55;
        if (hand.tip) {
          hand.tip.visible = true;
          hand.tip.position.z = -Math.max(0.3, dist);
          hand.tip.material.color.set(found ? '#39e6a0' : '#9fe7ff');
        }
      }
    }

    for (const panel of this.game.panels) {
      if (!hoveredPanels.has(panel)) panel.setHoverUV(null);
    }

    if (this.game.buildMode) {
      const primary = this.isXR
        ? this.hands.find((h) => h.source) || null
        : this.desktopHand;
      if (primary && !primary.hover?.panel) {
        primary.getRay(this.origin, this.dir);
        this.game.updateBuildAim(this.origin, this.dir);
      }
    }

    if (this.crosshair) {
      this.crosshair.classList.toggle('hot', anyHover && !this.isXR);
    }
  }
}

// ---------------------------------------------------------------------------
//  Petit modèle de manette
// ---------------------------------------------------------------------------
function makeControllerModel() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#e7edf5', roughness: 0.4, metalness: 0.15 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#5fb8ff', roughness: 0.3, metalness: 0.4 });

  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.09, 4, 8), bodyMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.02;
  g.add(handle);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 6, 16), accentMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.z = -0.07;
  g.add(ring);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), accentMat);
  tip.position.z = -0.11;
  g.add(tip);

  return g;
}
