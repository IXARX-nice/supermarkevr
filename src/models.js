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
export function buildShelfMesh({ width, height, depth, tiers }) {
  const group = new THREE.Group();

  const wood = new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.7 });
  const woodDark = new THREE.MeshStandardMaterial({ color: '#8a5f34', roughness: 0.75 });
  const back = new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.9 });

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
    const board = new THREE.Mesh(boardGeo, wood);
    board.position.set(0, y, 0);
    group.add(board);
    // petit rebord avant
    const lip = new THREE.Mesh(boxGeo(width - 0.12, 0.09, 0.03), woodDark);
    lip.position.set(0, y + 0.06, depth / 2 - 0.03);
    group.add(lip);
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
