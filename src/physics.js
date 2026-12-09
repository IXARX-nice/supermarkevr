import * as CANNON from 'cannon-es';

// ---------------------------------------------------------------------------
//  Monde physique (Cannon-es)
//  - solides dynamiques pour les caisses / produits lançables
//  - murs, comptoir et gondoles statiques
//  - poussée par les mains (PC et VR) + lancer
// ---------------------------------------------------------------------------
export class PhysicsWorld {
  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -9.82, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = 12;
    this.world.solver.tolerance = 0.002;

    this.objMaterial = new CANNON.Material('obj');
    this.groundMaterial = new CANNON.Material('ground');
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.objMaterial, this.groundMaterial, {
        friction: 0.55,
        restitution: 0.12,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.objMaterial, this.objMaterial, {
        friction: 0.4,
        restitution: 0.18,
      }),
    );

    const ground = new CANNON.Body({
      mass: 0,
      material: this.groundMaterial,
      shape: new CANNON.Plane(),
    });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);

    this.dynamic = [];
    this.statics = [];
    this._impulse = new CANNON.Vec3();
    this._zero = new CANNON.Vec3(0, 0, 0);
  }

  addStaticBox(x, y, z, hx, hy, hz, rotY = 0) {
    const body = new CANNON.Body({
      mass: 0,
      material: this.groundMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
    });
    body.position.set(x, y, z);
    body.quaternion.setFromEuler(0, rotY, 0);
    this.world.addBody(body);
    this.statics.push(body);
    return body;
  }

  moveStatic(body, x, y, z, rotY = 0) {
    if (!body) return;
    body.position.set(x, y, z);
    body.quaternion.setFromEuler(0, rotY, 0);
    body.aabbNeedsUpdate = true;
  }

  removeStatic(body) {
    if (!body) return;
    const i = this.statics.indexOf(body);
    if (i >= 0) this.statics.splice(i, 1);
    this.world.removeBody(body);
  }

  addDynamic(mesh, half, mass = 2) {
    const body = new CANNON.Body({
      mass,
      material: this.objMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(half[0], half[1], half[2])),
    });
    body.position.set(mesh.position.x, mesh.position.y, mesh.position.z);
    body.quaternion.setFromEuler(0, mesh.rotation.y, 0);
    body.linearDamping = 0.12;
    body.angularDamping = 0.28;
    body.sleepSpeedLimit = 0.18;
    body.sleepTimeLimit = 0.7;
    this.world.addBody(body);

    const entry = {
      body,
      mesh,
      mass,
      half,
      held: false,
      radius: Math.max(half[0], half[1], half[2]),
    };
    mesh.userData.physicsEntry = entry;
    this.dynamic.push(entry);
    return entry;
  }

  remove(entry) {
    if (!entry) return;
    const i = this.dynamic.indexOf(entry);
    if (i >= 0) this.dynamic.splice(i, 1);
    this.world.removeBody(entry.body);
    if (entry.mesh) entry.mesh.userData.physicsEntry = null;
  }

  grab(entry) {
    if (!entry) return;
    entry.held = true;
    entry.body.type = CANNON.Body.KINEMATIC;
    entry.body.velocity.set(0, 0, 0);
    entry.body.angularVelocity.set(0, 0, 0);
    entry.body.wakeUp();
  }

  release(entry, velocity) {
    if (!entry) return;
    entry.held = false;
    const body = entry.body;
    body.type = CANNON.Body.DYNAMIC;
    body.wakeUp();

    // Le mesh vient d'être rattaché à la scène : sa position est mondiale.
    body.position.set(entry.mesh.position.x, entry.mesh.position.y, entry.mesh.position.z);
    body.quaternion.set(
      entry.mesh.quaternion.x,
      entry.mesh.quaternion.y,
      entry.mesh.quaternion.z,
      entry.mesh.quaternion.w,
    );

    const v = velocity || { x: 0, y: 0, z: 0 };
    const speed = Math.hypot(v.x, v.y, v.z);
    body.velocity.set(
      clamp(v.x, -14, 14),
      clamp(v.y, -8, 12),
      clamp(v.z, -14, 14),
    );
    if (speed > 1) {
      body.angularVelocity.set(
        (Math.random() - 0.5) * speed * 0.7,
        (Math.random() - 0.5) * speed * 0.7,
        (Math.random() - 0.5) * speed * 0.7,
      );
    }
    body.aabbNeedsUpdate = true;
  }

  // Aligne un corps cinématique (objet tenu) sur la main.
  syncHeld(entry) {
    if (!entry || !entry.held) return;
    const mesh = entry.mesh;
    mesh.updateWorldMatrix(true, false);
    const p = mesh.matrixWorld.elements;
    entry.body.position.set(p[12], p[13], p[14]);
    const q = mesh.getWorldQuaternion ? mesh.getWorldQuaternion(mesh.userData._q || (mesh.userData._q = new mesh.quaternion.constructor())) : mesh.quaternion;
    entry.body.quaternion.set(q.x, q.y, q.z, q.w);
    entry.body.aabbNeedsUpdate = true;
  }

  // Pousse les objets proches d'une main qui bouge.
  pushAt(point, velocity, radius = 0.42) {
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    if (speed < 0.8) return;
    for (const entry of this.dynamic) {
      if (entry.held) continue;
      const b = entry.body;
      const dx = b.position.x - point.x;
      const dy = b.position.y - point.y;
      const dz = b.position.z - point.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > radius + entry.radius) continue;
      b.wakeUp();
      const k = entry.mass * Math.min(0.12, 0.03 + speed * 0.012);
      this._impulse.set(velocity.x * k, Math.max(0, velocity.y) * k * 0.6, velocity.z * k);
      b.applyImpulse(this._impulse, this._zero);
    }
  }

  step(dt) {
    this.world.step(1 / 60, Math.min(dt, 0.05), 4);
    for (const entry of this.dynamic) {
      if (entry.held) continue;
      entry.mesh.position.copy(entry.body.position);
      entry.mesh.quaternion.copy(entry.body.quaternion);
      if (entry.mesh.position.y < -2) {
        entry.body.position.y = 0.6;
        entry.body.velocity.set(0, 0, 0);
        entry.body.angularVelocity.set(0, 0, 0);
      }
    }
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
