import * as THREE from 'three';
import { makeProductLabel, makeDeliveryTexture, canvasTexture, makeCanvas } from './textures.js';

// ---------------------------------------------------------------------------
//  Matériaux et petits modèles partagés
// ---------------------------------------------------------------------------

const boxGeoCache = new Map();
function boxGeo(w, h, d) {
  const key = `${w}|${h}|${d}`;
  if (!boxGeoCache.has(key)) boxGeoCache.set(key, new THREE.BoxGeometry(w, h, d));
  return boxGeoCache.get(key);
}

const productMatCache = new Map();
export function productMaterials(product) {
  if (productMatCache.has(product.id)) return productMatCache.get(product.id);
  const label = makeProductLabel(product);
  const side = new THREE.MeshStandardMaterial({ color: product.color, roughness: 0.72 });
  const dark = new THREE.MeshStandardMaterial({ color: product.dark, roughness: 0.8 });
  const front = new THREE.MeshStandardMaterial({ map: label, roughness: 0.62 });
  const mats = [side, side, dark, dark, front, side];
  productMatCache.set(product.id, mats);
  return mats;
}

export function createProductBox(product, w = 0.28, h = 0.34, d = 0.24) {
  return new THREE.Mesh(boxGeo(w, h, d), productMaterials(product));
}

// ---------------------------------------------------------------------------
//  Caisse de livraison
// ---------------------------------------------------------------------------
const cardboard = new THREE.MeshStandardMaterial({ color: '#c99a5b', roughness: 0.9 });
const cardboardDark = new THREE.MeshStandardMaterial({ color: '#a97b40', roughness: 0.9 });

export function createCrate(product) {
  // Origine au centre géométrique : indispensable pour la physique (Cannon).
  const g = new THREE.Group();
  const body = new THREE.Mesh(boxGeo(0.52, 0.36, 0.52), cardboard);
  g.add(body);

  const tape = new THREE.Mesh(boxGeo(0.54, 0.02, 0.1), cardboardDark);
  tape.position.y = 0.185;
  g.add(tape);

  // étiquette produit
  const label = makeProductLabel(product, 256);
  const mat = new THREE.MeshStandardMaterial({ map: label, roughness: 0.7 });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), mat);
  plate.position.set(0, 0.02, 0.262);
  g.add(plate);

  const textCanvas = makeCanvas(256, 64);
  const ctx = textCanvas.getContext('2d');
  ctx.fillStyle = '#f7e9cf';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#5a3c1c';
  ctx.font = '900 34px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('×6', 128, 33);
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.04),
    new THREE.MeshStandardMaterial({ map: canvasTexture(textCanvas), roughness: 0.8 }),
  );
  tag.position.set(0, -0.12, 0.263);
  g.add(tag);

  g.userData.type = 'crate';
  return g;
}

// ---------------------------------------------------------------------------
//  Client (bonhomme low-poly)
// ---------------------------------------------------------------------------
const skinTones = ['#f1c9a5', '#d9a273', '#b97a4e', '#8b5a3c', '#f5d7bd', '#e8b48f'];
const hairTones = ['#2b2118', '#4a2f1b', '#111111', '#6b4a2a', '#b5651d', '#8a8a8a', '#c9a227', '#5a2d3a'];
const shirtTones = ['#e05252', '#4f8fe0', '#4fb06d', '#e0a44f', '#8b5fd6', '#3fb8b0', '#d66fa8', '#7d8b9c', '#2f80ed', '#f2c14e'];
const pantTones = ['#2f3b52', '#3d3d3d', '#5a4632', '#27405a', '#4a2f3d', '#6b7280', '#1f2937'];
const shoeTones = ['#1d1d22', '#3b2a1d', '#e8e8e8', '#2d4a6b', '#4a1f24'];

export function createPerson({ thief = false } = {}) {
  const g = new THREE.Group();
  const skin = skinTones[(Math.random() * skinTones.length) | 0];
  const hair = hairTones[(Math.random() * hairTones.length) | 0];
  const shirt = shirtTones[(Math.random() * shirtTones.length) | 0];
  const pants = pantTones[(Math.random() * pantTones.length) | 0];
  const shoes = shoeTones[(Math.random() * shoeTones.length) | 0];

  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.82 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.86 });
  const shirtDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shirt).offsetHSL(0, 0, -0.12),
    roughness: 0.9,
  });
  const pantMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.92 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoes, roughness: 0.7 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: 0.9 });

  // jambes + chaussures
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.34, 3, 8);
  const leftLeg = new THREE.Mesh(legGeo, pantMat);
  leftLeg.position.set(-0.09, 0.34, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantMat);
  rightLeg.position.set(0.09, 0.34, 0);
  g.add(leftLeg, rightLeg);

  const shoeGeo = boxGeo(0.15, 0.09, 0.25);
  const soleGeo = boxGeo(0.155, 0.025, 0.26);
  for (const side of [-1, 1]) {
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(side * 0.09, 0.055, 0.035);
    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.position.set(side * 0.09, 0.018, 0.035);
    g.add(shoe, sole);
  }

  // hanches / short
  const hips = new THREE.Mesh(boxGeo(0.26, 0.18, 0.2), pantMat);
  hips.position.y = 0.55;
  g.add(hips);

  // torse
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 4, 10), shirtMat);
  torso.position.y = 0.87;
  torso.scale.z = 0.76;
  g.add(torso);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 6, 14), shirtDark);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.09;
  collar.scale.z = 0.8;
  g.add(collar);

  const belt = new THREE.Mesh(boxGeo(0.27, 0.035, 0.21), new THREE.MeshStandardMaterial({ color: '#2a2118', roughness: 0.8 }));
  belt.position.y = 0.67;
  g.add(belt);
  const buckle = new THREE.Mesh(boxGeo(0.04, 0.035, 0.012), new THREE.MeshStandardMaterial({ color: '#c9a227', roughness: 0.4, metalness: 0.6 }));
  buckle.position.set(0, 0.67, 0.11);
  g.add(buckle);

  // bras articulés (épaule -> manche -> avant-bras -> main)
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.245, 1.0, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.17, 3, 8), shirtMat);
    sleeve.position.y = -0.1;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.15, 3, 8), skinMat);
    forearm.position.y = -0.27;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), skinMat);
    hand.position.y = -0.38;
    arm.add(sleeve, forearm, hand);
    arm.rotation.z = side * -0.12;
    g.add(arm);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // cou
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 8), skinMat);
  neck.position.y = 1.16;
  g.add(neck);

  // tête (groupe pour le bob et le blink)
  const head = new THREE.Group();
  head.position.y = 1.34;
  g.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 14), skinMat);
  skull.scale.set(1, 1.07, 0.98);
  head.add(skull);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), skinMat);
    ear.position.set(side * 0.155, 0.005, 0);
    ear.scale.set(0.6, 1, 0.8);
    head.add(ear);
  }

  // nez + bouche
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), skinMat);
  nose.position.set(0, -0.015, 0.157);
  head.add(nose);
  const mouth = new THREE.Mesh(boxGeo(0.055, 0.012, 0.012), new THREE.MeshStandardMaterial({ color: '#8b3a3a', roughness: 0.8 }));
  mouth.position.set(0, -0.072, 0.15);
  head.add(mouth);

  // yeux + sourcils
  const eyes = new THREE.Group();
  eyes.position.y = 0.028;
  head.add(eyes);
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: '#f7f7f7' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#20242c' });
  for (const side of [-1, 1]) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), eyeWhiteMat);
    white.position.set(side * 0.057, 0, 0.137);
    white.scale.set(1, 1.15, 0.55);
    eyes.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), pupilMat);
    pupil.position.set(side * 0.057, 0, 0.158);
    eyes.add(pupil);
    const brow = new THREE.Mesh(boxGeo(0.055, 0.012, 0.014), hairMat);
    brow.position.set(side * 0.058, 0.055, 0.145);
    brow.rotation.z = side * 0.08;
    head.add(brow);
  }

  // cheveux : cap + variantes
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.162, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
    hairMat,
  );
  hairCap.position.y = 0.022;
  hairCap.rotation.x = -0.1;
  head.add(hairCap);

  const style = Math.random();
  if (style < 0.18) {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.36),
      new THREE.MeshStandardMaterial({ color: shirtDark.color, roughness: 0.9 }),
    );
    cap.position.y = 0.045;
    head.add(cap);
    const brim = new THREE.Mesh(boxGeo(0.2, 0.018, 0.11), cap.material);
    brim.position.set(0, 0.04, 0.15);
    head.add(brim);
  } else if (style < 0.3) {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.46),
      new THREE.MeshStandardMaterial({ color: hairMat.color, roughness: 0.95 }),
    );
    beanie.position.y = 0.03;
    head.add(beanie);
  } else if (style < 0.45) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), hairMat);
    bun.position.set(0, 0.08, -0.14);
    head.add(bun);
  } else if (style < 0.65) {
    const longHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.16, 3, 8), hairMat);
    longHair.position.set(0, -0.08, -0.115);
    longHair.scale.set(1.15, 1, 0.55);
    head.add(longHair);
  }

  if (Math.random() < 0.2) {
    const glassesMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.4, metalness: 0.3 });
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 5, 12), glassesMat);
      lens.position.set(side * 0.058, 0.03, 0.149);
      head.add(lens);
    }
    const bridge = new THREE.Mesh(boxGeo(0.04, 0.007, 0.007), glassesMat);
    bridge.position.set(0, 0.03, 0.154);
    head.add(bridge);
  }

  if (Math.random() < 0.22) {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.35),
      hairMat,
    );
    beard.position.set(0, -0.08, 0.075);
    beard.scale.set(1, 0.9, 0.7);
    head.add(beard);
  }

  // panier
  const basket = new THREE.Group();
  const tray = new THREE.Mesh(boxGeo(0.42, 0.12, 0.3), new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.65 }));
  tray.position.y = 0.02;
  basket.add(tray);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: '#7c1f16', roughness: 0.6 }));
  handle.rotation.x = Math.PI / 2;
  handle.position.y = 0.1;
  basket.add(handle);
  basket.position.set(0, 0.78, 0.3);
  g.add(basket);

  const scale = 0.94 + Math.random() * 0.12;
  g.scale.setScalar(scale);
  g.userData.parts = { leftLeg, rightLeg, leftArm, rightArm, head, eyes, basket };
  g.userData.basket = basket;

  return g;
}

// ---------------------------------------------------------------------------
//  Sprite "!" pour les voleurs
// ---------------------------------------------------------------------------
export function makeAlertSprite() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fillStyle = '#e11d48';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 64, 70);
  const tex = canvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.42, 0.42, 1);
  return sprite;
}

// ---------------------------------------------------------------------------
//  Étagère (base visuelle)
// ---------------------------------------------------------------------------
export function buildShelfMesh({ width, height, depth, tiers, style = 'standard' }) {
  const group = new THREE.Group();

  const palette =
    style === 'premium'
      ? {
          wood: '#6b4326',
          woodDark: '#3f2515',
          back: '#2c1c12',
          accent: '#d4af37',
          board: '#7a4d2c',
        }
      : style === 'fresh'
        ? {
            wood: '#e8eef2',
            woodDark: '#a9c0cc',
            back: '#dff3f7',
            accent: '#2e9aa6',
            board: '#cfe9ef',
          }
        : {
            wood: '#b98a55',
            woodDark: '#8a5f34',
            back: '#d8d2c4',
            accent: '#c9a227',
            board: '#b98a55',
          };

  const wood = new THREE.MeshStandardMaterial({
    color: palette.wood,
    roughness: style === 'fresh' ? 0.45 : 0.7,
    metalness: style === 'fresh' ? 0.25 : 0.03,
  });
  const woodDark = new THREE.MeshStandardMaterial({
    color: palette.woodDark,
    roughness: style === 'fresh' ? 0.4 : 0.75,
    metalness: style === 'fresh' ? 0.35 : 0.03,
  });
  const back = new THREE.MeshStandardMaterial({ color: palette.back, roughness: 0.9 });
  const accent = new THREE.MeshStandardMaterial({
    color: palette.accent,
    roughness: 0.3,
    metalness: style === 'premium' ? 0.75 : 0.45,
    emissive: style === 'fresh' ? '#0e4d55' : '#000000',
    emissiveIntensity: style === 'fresh' ? 0.35 : 0,
  });

  const sideGeo = boxGeo(0.06, height, depth);
  const left = new THREE.Mesh(sideGeo, woodDark);
  left.position.set(-width / 2 + 0.03, height / 2, 0);
  const right = new THREE.Mesh(sideGeo, woodDark);
  right.position.set(width / 2 - 0.03, height / 2, 0);
  group.add(left, right);

  const backPanel = new THREE.Mesh(boxGeo(width, height - 0.1, 0.04), back);
  backPanel.position.set(0, height / 2, -depth / 2 + 0.02);
  group.add(backPanel);

  const top = new THREE.Mesh(boxGeo(width, 0.06, depth), wood);
  top.position.set(0, height - 0.03, 0);
  group.add(top);
  const base = new THREE.Mesh(boxGeo(width, 0.08, depth), woodDark);
  base.position.set(0, 0.04, 0);
  group.add(base);

  const tierY = [];
  const boardGeo = boxGeo(width - 0.12, 0.05, depth - 0.06);
  for (let i = 0; i < tiers; i++) {
    const y = 0.55 + i * 0.5;
    tierY.push(y);
    const board = new THREE.Mesh(boardGeo, style === 'fresh' ? wood : wood);
    board.position.set(0, y, 0);
    group.add(board);
    // petit rebord avant
    const lip = new THREE.Mesh(boxGeo(width - 0.12, 0.09, 0.03), style === 'standard' ? woodDark : accent);
    lip.position.set(0, y + 0.06, depth / 2 - 0.03);
    group.add(lip);
  }

  // signature visuelle de chaque gamme
  if (style === 'premium') {
    const crown = new THREE.Mesh(boxGeo(width + 0.08, 0.07, depth + 0.08), accent);
    crown.position.set(0, height + 0.02, 0);
    group.add(crown);
  } else if (style === 'fresh') {
    const led = new THREE.Mesh(boxGeo(width - 0.2, 0.05, 0.06), accent);
    led.position.set(0, height - 0.12, depth / 2 - 0.04);
    group.add(led);
  }

  // pieds
  const footGeo = boxGeo(0.1, 0.06, depth);
  for (const sx of [-1, 1]) {
    const foot = new THREE.Mesh(footGeo, woodDark);
    foot.position.set(sx * (width / 2 - 0.05), 0.03, 0);
    group.add(foot);
  }

  return { group, tierY };
}

// ---------------------------------------------------------------------------
//  Mobilier et décoration plaçables
// ---------------------------------------------------------------------------
export function buildDecoMesh(item) {
  const g = new THREE.Group();
  const w = item.width;
  const d = item.depth;
  const h = item.height;

  if (item.model === 'plant') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.34, w * 0.27, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: '#b56a4a', roughness: 0.9 }),
    );
    pot.position.y = 0.21;
    g.add(pot);
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.31, w * 0.31, 0.03, 12),
      new THREE.MeshStandardMaterial({ color: '#3d2a1c', roughness: 1 }),
    );
    soil.position.y = 0.43;
    g.add(soil);
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3f8a4d', roughness: 1 });
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28 + Math.random() * 0.12, 9, 7), leafMat);
      const a = (i / 5) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 0.16, 0.7 + i * 0.15, Math.sin(a) * 0.16);
      leaf.scale.set(1, 1.15, 1);
      g.add(leaf);
    }
    return g;
  }

  if (item.model === 'rug') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.025, d),
      new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 1 }),
    );
    base.position.y = 0.0125;
    g.add(base);
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.82, 0.03, d * 0.78),
      new THREE.MeshStandardMaterial({ color: '#a78bfa', roughness: 1 }),
    );
    inner.position.y = 0.018;
    g.add(inner);
    const lineMat = new THREE.MeshStandardMaterial({ color: '#f5e9ff', roughness: 0.9 });
    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.032, 0.06), lineMat);
      stripe.position.set(0, 0.02, side * d * 0.32);
      g.add(stripe);
    }
    return g;
  }

  if (item.model === 'bench') {
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5f34', roughness: 0.72 });
    const metal = new THREE.MeshStandardMaterial({ color: '#2f3742', roughness: 0.5, metalness: 0.45 });
    const seat = new THREE.Mesh(boxGeo(w, 0.08, d), wood);
    seat.position.y = 0.45;
    g.add(seat);
    const back = new THREE.Mesh(boxGeo(w, 0.38, 0.06), wood);
    back.position.set(0, 0.72, -d / 2 + 0.04);
    g.add(back);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(boxGeo(0.06, 0.45, d * 0.8), metal);
      leg.position.set(sx * (w / 2 - 0.08), 0.225, 0);
      g.add(leg);
    }
    return g;
  }

  if (item.model === 'sign') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#8a5f34', roughness: 0.8 });
    const boardMat = new THREE.MeshStandardMaterial({ color: '#fdfaf1', roughness: 0.85 });
    const board = new THREE.Mesh(boxGeo(w * 0.82, h * 0.6, 0.05), boardMat);
    board.position.set(0, h * 0.62, 0);
    g.add(board);
    const topBar = new THREE.Mesh(boxGeo(w * 0.9, 0.06, 0.07), frameMat);
    topBar.position.set(0, h * 0.93, 0);
    g.add(topBar);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(boxGeo(0.07, h * 0.95, 0.07), frameMat);
      leg.position.set(side * w * 0.36, h * 0.46, 0.08);
      leg.rotation.x = side * 0.18;
      g.add(leg);
    }
    const label = makeCanvas(512, 256);
    const lctx = label.getContext('2d');
    lctx.fillStyle = '#fdfaf1';
    lctx.fillRect(0, 0, 512, 256);
    lctx.fillStyle = '#b45309';
    lctx.font = '900 72px Inter, system-ui, sans-serif';
    lctx.textAlign = 'center';
    lctx.textBaseline = 'middle';
    lctx.fillText('PROMO', 256, 92);
    lctx.fillStyle = '#27272a';
    lctx.font = '800 46px Inter, system-ui, sans-serif';
    lctx.fillText('−20 %', 256, 166);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.68, h * 0.42),
      new THREE.MeshStandardMaterial({ map: canvasTexture(label), roughness: 0.8 }),
    );
    plate.position.set(0, h * 0.62, 0.031);
    g.add(plate);
    return g;
  }

  if (item.model === 'counter') {
    const wood = new THREE.MeshStandardMaterial({ color: '#c49a68', roughness: 0.75 });
    const dark = new THREE.MeshStandardMaterial({ color: '#6b4326', roughness: 0.7 });
    const base = new THREE.Mesh(boxGeo(w, h * 0.92, d * 0.85), wood);
    base.position.y = (h * 0.92) / 2;
    g.add(base);
    const top = new THREE.Mesh(boxGeo(w + 0.1, 0.07, d), dark);
    top.position.y = h * 0.94;
    g.add(top);
    const band = new THREE.Mesh(boxGeo(w + 0.02, 0.1, 0.03), new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.7 }));
    band.position.set(0, h * 0.84, d * 0.43);
    g.add(band);
    return g;
  }

  if (item.model === 'cart') {
    const metal = new THREE.MeshStandardMaterial({ color: '#aeb9c4', roughness: 0.35, metalness: 0.65 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2a2f36', roughness: 0.6 });
    const basket = new THREE.Mesh(boxGeo(w * 0.8, h * 0.4, d * 0.9), metal);
    basket.position.y = h * 0.62;
    g.add(basket);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 8), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x * w * 0.28, 0.07, z * d * 0.32);
      g.add(wheel);
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, w * 0.7, 6), metal);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, h * 0.9, d * 0.48);
    g.add(handle);
    return g;
  }

  // repli : simple caisse décorative
  const fallback = new THREE.Mesh(
    boxGeo(w, h, d),
    new THREE.MeshStandardMaterial({ color: '#8a5f34', roughness: 0.85 }),
  );
  fallback.position.y = h / 2;
  g.add(fallback);
  return g;
}
