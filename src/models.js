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
  const g = new THREE.Group();
  const body = new THREE.Mesh(boxGeo(0.52, 0.36, 0.52), cardboard);
  body.position.y = 0.18;
  g.add(body);

  const tape = new THREE.Mesh(boxGeo(0.54, 0.02, 0.1), cardboardDark);
  tape.position.y = 0.365;
  g.add(tape);

  // étiquette produit
  const label = makeProductLabel(product, 256);
  const mat = new THREE.MeshStandardMaterial({ map: label, roughness: 0.7 });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), mat);
  plate.position.set(0, 0.2, 0.262);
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
  tag.position.set(0, 0.06, 0.263);
  g.add(tag);

  g.userData.type = 'crate';
  return g;
}

// ---------------------------------------------------------------------------
//  Client (bonhomme low-poly)
// ---------------------------------------------------------------------------
const skinTones = ['#f1c9a5', '#d9a273', '#b97a4e', '#8b5a3c', '#f5d7bd'];
const hairTones = ['#2b2118', '#4a2f1b', '#111111', '#6b4a2a', '#b5651d', '#8a8a8a'];
const shirtTones = ['#e05252', '#4f8fe0', '#4fb06d', '#e0a44f', '#8b5fd6', '#3fb8b0', '#d66fa8', '#7d8b9c'];
const pantTones = ['#2f3b52', '#3d3d3d', '#5a4632', '#27405a', '#4a2f3d'];

export function createPerson({ thief = false } = {}) {
  const g = new THREE.Group();
  const skin = skinTones[(Math.random() * skinTones.length) | 0];
  const hair = hairTones[(Math.random() * hairTones.length) | 0];
  const shirt = thief ? '#2b2b33' : shirtTones[(Math.random() * shirtTones.length) | 0];
  const pants = pantTones[(Math.random() * pantTones.length) | 0];

  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
  const pantMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#1d1d22', roughness: 0.9 });

  const legGeo = new THREE.CapsuleGeometry(0.075, 0.36, 3, 8);
  const leftLeg = new THREE.Mesh(legGeo, pantMat);
  leftLeg.position.set(-0.09, 0.33, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantMat);
  rightLeg.position.set(0.09, 0.33, 0);
  g.add(leftLeg, rightLeg);

  const shoeGeo = boxGeo(0.14, 0.08, 0.24);
  const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
  leftShoe.position.set(-0.09, 0.04, 0.04);
  const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
  rightShoe.position.set(0.09, 0.04, 0.04);
  g.add(leftShoe, rightShoe);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 4, 10), shirtMat);
  torso.position.y = 0.88;
  torso.scale.z = 0.75;
  g.add(torso);

  const armGeo = new THREE.CapsuleGeometry(0.055, 0.3, 3, 8);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.245, 0.9, 0);
  leftArm.rotation.z = 0.18;
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.245, 0.9, 0);
  rightArm.rotation.z = -0.18;
  g.add(leftArm, rightArm);

  const handGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.position.set(-0.27, 0.7, 0);
  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.position.set(0.27, 0.7, 0);
  g.add(leftHand, rightHand);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), skinMat);
  head.position.y = 1.34;
  head.scale.set(1, 1.08, 0.98);
  g.add(head);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.162, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat);
  hairCap.position.y = 1.36;
  hairCap.rotation.x = -0.12;
  g.add(hairCap);

  // yeux
  const eyeGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1a1a1a' });
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.055, 1.36, 0.145);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.055, 1.36, 0.145);
  g.add(eyeL, eyeR);

  if (thief) {
    const mask = new THREE.Mesh(boxGeo(0.24, 0.055, 0.03), new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.8 }));
    mask.position.set(0, 1.39, 0.145);
    g.add(mask);
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ color: '#b52f3a', roughness: 0.9 }));
    beanie.position.y = 1.4;
    g.add(beanie);
  }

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
  g.userData.parts = { leftLeg, rightLeg, leftArm, rightArm, head, basket };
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
