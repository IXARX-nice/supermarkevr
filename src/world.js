import * as THREE from 'three';
import {
  makeFloorTexture,
  makeWallTexture,
  makeCeilingTexture,
  makeWoodTexture,
  makeSignTexture,
  canvasTexture,
  makeCanvas,
  roundRect,
  text as drawText,
} from './textures.js';
import { ROOM, DOOR, COUNTER, SHELF, SHELF_SLOTS, DELIVERY } from './config.js';
import { buildShelfMesh } from './models.js';

// ---------------------------------------------------------------------------
//  Construction du magasin et de son environnement
// ---------------------------------------------------------------------------
export function buildWorld(scene) {
  const refs = {
    doors: [],
    shelfSlots: [],
    slotPads: [],
    ceilingLights: [],
  };

  scene.background = new THREE.Color('#8ec9ef');
  scene.fog = new THREE.Fog('#c3ddea', 32, 78);

  const floorTex = makeFloorTexture();
  const wallTex = makeWallTexture();
  const ceilTex = makeCeilingTexture();
  const woodTex = makeWoodTexture();

  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.04 });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
  const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.68 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#7a5530', roughness: 0.72 });
  const tealMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.7 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#aeb9c4', roughness: 0.35, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#cdeeff',
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2a2f36', roughness: 0.6 });

  const addBox = (w, h, d, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // -------------------------------------------------------------------------
  //  Sol / plafond / murs
  // -------------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 24), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  scene.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(18, 24), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ROOM.height, 0);
  scene.add(ceiling);

  // murs latéraux et fond
  addBox(0.2, ROOM.height, 24, wallMat, -9.1, ROOM.height / 2, 0);
  addBox(0.2, ROOM.height, 24, wallMat, 9.1, ROOM.height / 2, 0);
  addBox(18.2, ROOM.height, 0.2, wallMat, 0, ROOM.height / 2, 12.1);

  // bandeau décoratif
  addBox(0.06, 0.5, 23.6, tealMat, -8.98, 3.15, 0);
  addBox(0.06, 0.5, 23.6, tealMat, 8.98, 3.15, 0);
  addBox(17.8, 0.5, 0.06, tealMat, 0, 3.15, 11.98);

  // plinthes
  addBox(0.08, 0.16, 23.8, darkMat, -8.96, 0.08, 0);
  addBox(0.08, 0.16, 23.8, darkMat, 8.96, 0.08, 0);
  addBox(17.9, 0.16, 0.08, darkMat, 0, 0.08, 11.96);

  // -------------------------------------------------------------------------
  //  Façade vitrée avec porte coulissante
  // -------------------------------------------------------------------------
  const doorHalf = DOOR.width / 2;
  const wallZ = -12.05;

  // soubassements
  addBox(9 - doorHalf - 0.1, 0.9, 0.22, wallMat, -(9 + doorHalf) / 2 + 0.05, 0.45, wallZ);
  addBox(9 - doorHalf - 0.1, 0.9, 0.22, wallMat, (9 + doorHalf) / 2 - 0.05, 0.45, wallZ);
  // bandeau haut
  addBox(18, ROOM.height - 2.6, 0.22, wallMat, 0, (ROOM.height + 2.6) / 2, wallZ);
  // dessus de porte
  addBox(DOOR.width + 0.4, ROOM.height - DOOR.height, 0.24, wallMat, 0, (ROOM.height + DOOR.height) / 2, wallZ);

  // montants de porte
  addBox(0.16, DOOR.height, 0.3, metalMat, -doorHalf - 0.08, DOOR.height / 2, wallZ);
  addBox(0.16, DOOR.height, 0.3, metalMat, doorHalf + 0.08, DOOR.height / 2, wallZ);
  addBox(DOOR.width + 0.4, 0.16, 0.3, metalMat, 0, DOOR.height + 0.08, wallZ);

  // vitres latérales + meneaux
  for (const side of [-1, 1]) {
    const inner = side * (doorHalf + 0.16);
    const outer = side * 8.9;
    const cx = (inner + outer) / 2;
    const w = Math.abs(outer - inner);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.7), glassMat);
    glass.position.set(cx, 1.75, wallZ + 0.01);
    glass.rotation.y = 0;
    scene.add(glass);

    // cadre
    addBox(w, 0.1, 0.16, metalMat, cx, 0.9, wallZ);
    addBox(w, 0.1, 0.16, metalMat, cx, 2.6, wallZ);
    for (let i = 1; i < 3; i++) {
      const x = inner + ((outer - inner) * i) / 3;
      addBox(0.09, 1.7, 0.16, metalMat, x, 1.75, wallZ);
    }
  }

  // portes coulissantes
  const makeDoorPanel = (sign) => {
    const g = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 2.72), glassMat);
    glass.position.y = 1.4;
    g.add(glass);
    addBox(1.46, 0.08, 0.06, metalMat, 0, 2.8, 0, g);
    addBox(1.46, 0.12, 0.06, metalMat, 0, 0.06, 0, g);
    addBox(0.07, 2.8, 0.06, metalMat, -0.7, 1.4, 0, g);
    addBox(0.07, 2.8, 0.06, metalMat, 0.7, 1.4, 0, g);
    // poignée
    addBox(0.05, 0.5, 0.05, metalMat, -sign * 0.58, 1.25, 0.08, g);
    g.position.set(sign * 0.73, 0, -11.9);
    g.userData.closedX = sign * 0.73;
    g.userData.openX = sign * 2.32;
    scene.add(g);
    refs.doors.push(g);
    return g;
  };
  makeDoorPanel(-1);
  makeDoorPanel(1);

  // paillasson
  const mat = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.1),
    new THREE.MeshStandardMaterial({ color: '#5c4a35', roughness: 1 }),
  );
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(0, 0.012, -10.9);
  scene.add(mat);

  // -------------------------------------------------------------------------
  //  Portique antivol (juste avant la sortie)
  // -------------------------------------------------------------------------
  const gate = new THREE.Group();
  const scannerZ = -10.15;
  const postMat = new THREE.MeshStandardMaterial({ color: '#2b3442', roughness: 0.45, metalness: 0.35 });
  for (const side of [-1, 1]) {
    addBox(0.18, 2.25, 0.3, postMat, side * 1.62, 1.12, scannerZ, gate);
    addBox(0.34, 0.08, 0.42, postMat, side * 1.62, 0.04, scannerZ, gate);
    addBox(0.28, 0.28, 0.3, postMat, side * 1.62, 2.2, scannerZ, gate);
  }
  addBox(3.55, 0.16, 0.3, postMat, 0, 2.26, scannerZ, gate);
  const gateLightMat = new THREE.MeshStandardMaterial({
    color: '#39e6a0',
    emissive: '#0f5c43',
    emissiveIntensity: 1.1,
    roughness: 0.35,
  });
  addBox(3.2, 0.07, 0.12, gateLightMat, 0, 2.16, scannerZ + 0.17, gate);

  const scannerCanvas = makeCanvas(512, 128);
  const sctx = scannerCanvas.getContext('2d');
  sctx.fillStyle = '#0b1220';
  sctx.fillRect(0, 0, 512, 128);
  sctx.strokeStyle = '#39e6a0';
  sctx.lineWidth = 8;
  sctx.strokeRect(4, 4, 504, 120);
  sctx.fillStyle = '#eaf1fb';
  sctx.font = '900 58px Inter, system-ui, sans-serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('ANTIVOL', 256, 66);
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.29),
    new THREE.MeshBasicMaterial({ map: canvasTexture(scannerCanvas), toneMapped: false }),
  );
  signMesh.position.set(0, 2.48, scannerZ + 0.17);
  gate.add(signMesh);
  scene.add(gate);
  refs.antitheft = { group: gate, lightMat: gateLightMat };

  // -------------------------------------------------------------------------
  //  Extérieur
  // -------------------------------------------------------------------------
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#b9b7ae', roughness: 0.95 });
  const roadMat = new THREE.MeshStandardMaterial({ color: '#4a4d52', roughness: 0.95 });
  const groundMat = new THREE.MeshStandardMaterial({ color: '#8b9a7a', roughness: 1 });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.06, -50);
  scene.add(ground);

  const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(80, 4.2), sidewalkMat);
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, -0.02, -14.1);
  scene.add(sidewalk);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(80, 9), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.04, -20.8);
  scene.add(road);

  addBox(80, 0.16, 0.35, new THREE.MeshStandardMaterial({ color: '#9a988f', roughness: 1 }), 0, 0.02, -16.2);
  // marquage route
  for (let x = -36; x <= 36; x += 5) {
    addBox(2.4, 0.02, 0.18, new THREE.MeshStandardMaterial({ color: '#e8e2c8', roughness: 0.9 }), x, 0.005, -20.8);
  }

  // immeubles d'en face
  const buildingTex = makeBuildingTexture();
  const buildingColors = ['#8a93a3', '#9d8a7a', '#7e8f8a', '#a0938a', '#8291a8'];
  for (let i = 0; i < 7; i++) {
    const w = 6 + Math.random() * 4;
    const h = 7 + Math.random() * 10;
    const x = -24 + i * 8 + Math.random() * 2;
    const matB = new THREE.MeshStandardMaterial({
      map: buildingTex,
      color: buildingColors[i % buildingColors.length],
      roughness: 0.9,
    });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 6), matB);
    b.position.set(x, h / 2 - 0.05, -33 - Math.random() * 5);
    scene.add(b);
    // toit
    addBox(w + 0.4, 0.35, 6.4, new THREE.MeshStandardMaterial({ color: '#5b616b', roughness: 1 }), x, h + 0.1, b.position.z);
  }

  // arbres
  for (const x of [-11, 11]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.4, 8), new THREE.MeshStandardMaterial({ color: '#6b4a2a', roughness: 1 }));
    trunk.position.set(x, 1.2, -15.4);
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), new THREE.MeshStandardMaterial({ color: '#4f8f4a', roughness: 1 }));
    crown.position.set(x, 3.1, -15.4);
    crown.scale.y = 1.15;
    scene.add(crown);
  }

  // nuages
  for (let i = 0; i < 6; i++) {
    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }),
    );
    cloud.position.set(-30 + i * 12, 15 + Math.random() * 5, -50 - Math.random() * 10);
    cloud.scale.set(1.8 + Math.random(), 0.5, 1);
    scene.add(cloud);
  }

  // -------------------------------------------------------------------------
  //  Éclairage
  // -------------------------------------------------------------------------
  scene.add(new THREE.HemisphereLight('#d8ecff', '#6b5a44', 1.35));

  const sun = new THREE.DirectionalLight('#fff2d5', 2.1);
  sun.position.set(-8, 16, -26);
  sun.target.position.set(0, 1, 0);
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight('#cfe6ff', 0.5);
  fill.position.set(6, 10, 12);
  scene.add(fill);

  const lightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fff4d6',
    emissiveIntensity: 2.4,
    roughness: 0.5,
  });
  const lampPositions = [
    [-4.5, -7], [4.5, -7],
    [-4.5, -1], [4.5, -1],
    [-4.5, 5], [4.5, 5],
    [0, 9],
  ];
  for (const [x, z] of lampPositions) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), lightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, ROOM.height - 0.02, z);
    scene.add(lamp);
    refs.ceilingLights.push(lamp);
  }

  // deux lumières ponctuelles pour donner du relief
  const p1 = new THREE.PointLight('#ffe9c4', 38, 16, 2);
  p1.position.set(-3.5, 3.7, -2);
  scene.add(p1);
  const p2 = new THREE.PointLight('#ffe9c4', 34, 16, 2);
  p2.position.set(4, 3.7, 4);
  scene.add(p2);

  // -------------------------------------------------------------------------
  //  Comptoir de caisse
  // -------------------------------------------------------------------------
  const counter = new THREE.Group();
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(COUNTER.width, 1.0, COUNTER.depth), woodMat);
  counterBase.position.set(COUNTER.x, 0.5, COUNTER.z);
  counter.add(counterBase);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(COUNTER.width + 0.2, 0.08, COUNTER.depth + 0.16), darkWoodMat);
  counterTop.position.set(COUNTER.x, 1.04, COUNTER.z);
  counter.add(counterTop);
  // façade côté client
  const counterFace = new THREE.Mesh(new THREE.BoxGeometry(COUNTER.width, 0.75, 0.04), new THREE.MeshStandardMaterial({ color: '#efe7d6', roughness: 0.85 }));
  counterFace.position.set(COUNTER.x, 0.58, COUNTER.z - COUNTER.depth / 2 - 0.02);
  counter.add(counterFace);
  // bandeau teal
  const counterBand = new THREE.Mesh(new THREE.BoxGeometry(COUNTER.width, 0.16, 0.05), tealMat);
  counterBand.position.set(COUNTER.x, 1.0, COUNTER.z - COUNTER.depth / 2 - 0.02);
  counter.add(counterBand);

  // logo sur la façade côté client
  const logoCanvas = makeCanvas(1024, 256);
  const logoCtx = logoCanvas.getContext('2d');
  logoCtx.clearRect(0, 0, 1024, 256);
  logoCtx.fillStyle = '#0f766e';
  logoCtx.font = '900 116px Inter, system-ui, sans-serif';
  logoCtx.textAlign = 'center';
  logoCtx.textBaseline = 'middle';
  logoCtx.fillText('SUPERMARCHÉ', 512, 96);
  logoCtx.fillStyle = '#9a7a4a';
  logoCtx.font = '700 54px Inter, system-ui, sans-serif';
  logoCtx.fillText('CAISSE 1', 512, 192);
  const counterLogo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.6),
    new THREE.MeshBasicMaterial({ map: canvasTexture(logoCanvas), transparent: true }),
  );
  counterLogo.position.set(COUNTER.x, 0.6, COUNTER.z - COUNTER.depth / 2 - 0.045);
  counterLogo.rotation.y = Math.PI;
  counter.add(counterLogo);
  scene.add(counter);

  // façade arrière du comptoir (côté caissier)
  const cabinetMat = new THREE.MeshStandardMaterial({ color: '#c49a68', roughness: 0.75 });
  const handleMat = new THREE.MeshStandardMaterial({ color: '#3b3f45', roughness: 0.4, metalness: 0.5 });
  for (let i = -1; i <= 1; i++) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.74, 0.04), cabinetMat);
    door.position.set(COUNTER.x + i * 1.62, 0.5, COUNTER.z + COUNTER.depth / 2 + 0.015);
    scene.add(door);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), handleMat);
    handle.position.set(COUNTER.x + i * 1.62 + 0.5, 0.58, COUNTER.z + COUNTER.depth / 2 + 0.045);
    scene.add(handle);
  }

  // scanner
  const scanner = new THREE.Group();
  const scanBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.46), darkMat);
  scanBase.position.y = 0.06;
  scanner.add(scanBase);
  const scanGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.04, 0.36),
    new THREE.MeshStandardMaterial({ color: '#7fffd4', emissive: '#1fbf8f', emissiveIntensity: 1.1, roughness: 0.2, transparent: true, opacity: 0.9 }),
  );
  scanGlass.position.y = 0.14;
  scanner.add(scanGlass);
  const laser = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.012, 0.012),
    new THREE.MeshBasicMaterial({ color: '#ff3355' }),
  );
  laser.position.y = 0.17;
  scanner.add(laser);
  scanner.position.set(2.05, 1.08, COUNTER.z - 0.05);
  scene.add(scanner);
  refs.scanner = scanner;
  refs.scanGlass = scanGlass;
  refs.scannerPos = new THREE.Vector3(2.05, 1.35, COUNTER.z - 0.05);

  // petit lecteur de carte
  const cardReader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.1), darkMat);
  cardReader.position.set(3.0, 1.17, COUNTER.z + 0.05);
  cardReader.rotation.y = -0.4;
  scene.add(cardReader);

  // -------------------------------------------------------------------------
  //  Emplacements d'étagères
  // -------------------------------------------------------------------------
  for (let i = 0; i < SHELF_SLOTS.length; i++) {
    const slot = SHELF_SLOTS[i];
    const pad = makeSlotPad();
    pad.position.set(slot.x, 0.011, slot.z);
    scene.add(pad);
    refs.slotPads.push(pad);
    refs.shelfSlots.push({ ...slot, index: i });
  }

  // -------------------------------------------------------------------------
  //  Zone de livraison
  // -------------------------------------------------------------------------
  const deliveryPad = makeDeliveryPad();
  deliveryPad.position.set(DELIVERY.x, 0.012, DELIVERY.z);
  scene.add(deliveryPad);
  refs.deliveryPad = deliveryPad;

  // quelques cartons vides décoratifs
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.35, 0.5),
      new THREE.MeshStandardMaterial({ color: i % 2 ? '#c99a5b' : '#b98a4f', roughness: 0.95 }),
    );
    b.position.set(DELIVERY.x - 1.5 + i * 0.55, 0.18, DELIVERY.z + 1.3);
    b.rotation.y = i * 0.5;
    scene.add(b);
  }

  // -------------------------------------------------------------------------
  //  Panneau OUVERT / FERMÉ
  // -------------------------------------------------------------------------
  const signPivot = new THREE.Group();
  signPivot.position.set(0, 2.55, -11.5);
  scene.add(signPivot);

  // attaches
  addBox(0.08, 0.14, 0.08, metalMat, -0.5, 0.05, 0, signPivot);
  addBox(0.08, 0.14, 0.08, metalMat, 0.5, 0.05, 0, signPivot);

  const signBoard = new THREE.Group();
  signBoard.position.y = -0.62;
  signPivot.add(signBoard);

  const chainGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6);
  for (const cx of [-0.5, 0.5]) {
    const chain = new THREE.Mesh(chainGeo, metalMat);
    chain.position.set(cx, 0.1, 0);
    signBoard.add(chain);
  }

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.94, 0.05), darkWoodMat);
  signBoard.add(frame);

  const signTexClosed = makeSignTexture(false);
  const signTexOpen = makeSignTexture(true);
  const signMatA = new THREE.MeshStandardMaterial({ map: signTexClosed, roughness: 0.65, emissive: '#ffffff', emissiveIntensity: 0.06 });
  const signMatB = new THREE.MeshStandardMaterial({ map: signTexClosed, roughness: 0.65, emissive: '#ffffff', emissiveIntensity: 0.06 });
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.84), signMatA);
  signFront.position.z = 0.028;
  signBoard.add(signFront);
  const signBack = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.84), signMatB);
  signBack.position.z = -0.028;
  signBack.rotation.y = Math.PI;
  signBoard.add(signBack);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.07, 0.07), metalMat);
  handle.position.y = -0.55;
  signBoard.add(handle);

  // texte "tournez-moi" au sol
  const signHint = makeFloorHint('TOURNEZ LE PANNEAU');
  signHint.position.set(0, 0.013, -10.1);
  scene.add(signHint);

  refs.sign = {
    pivot: signPivot,
    board: signBoard,
    front: signFront,
    back: signBack,
    matA: signMatA,
    matB: signMatB,
    texOpen: signTexOpen,
    texClosed: signTexClosed,
    setOpen(open) {
      const tex = open ? signTexOpen : signTexClosed;
      signMatA.map = tex;
      signMatB.map = tex;
      signMatA.needsUpdate = true;
      signMatB.needsUpdate = true;
    },
  };

  // -------------------------------------------------------------------------
  //  Décor : plante, caddie, horloge, affiches
  // -------------------------------------------------------------------------
  // plante
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#b56a4a', roughness: 0.9 }));
  pot.position.set(-7.6, 0.25, -10.6);
  scene.add(pot);
  const foliage = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshStandardMaterial({ color: '#3f8a4d', roughness: 1 }));
  foliage.position.set(-7.6, 1.0, -10.6);
  foliage.scale.y = 1.3;
  scene.add(foliage);

  // caddie
  const cart = new THREE.Group();
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 0.85), metalMat);
  basket.position.y = 0.75;
  cart.add(basket);
  for (const [x, z] of [[-0.24, -0.36], [0.24, -0.36], [-0.24, 0.36], [0.24, 0.36]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 8), darkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.07, z);
    cart.add(wheel);
  }
  const cartHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 6), metalMat);
  cartHandle.rotation.z = Math.PI / 2;
  cartHandle.position.set(0, 1.05, 0.48);
  cart.add(cartHandle);
  cart.position.set(7.1, 0, -9.4);
  cart.rotation.y = 0.4;
  scene.add(cart);

  // horloge au-dessus de l'entrée
  const clockFace = makeClockTexture();
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshBasicMaterial({ map: clockFace }));
  clock.position.set(0, 3.65, -11.92);
  scene.add(clock);
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.035, 8, 32), darkMat);
  clockRim.position.set(0, 3.65, -11.9);
  scene.add(clockRim);
  refs.clock = clock;

  // affiches murales
  const posterA = makePosterTexture('PROMO', ['Céréales', '−20% cette semaine', 'Rayon 1'], '#b45309');
  const posterMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.95), new THREE.MeshStandardMaterial({ map: posterA, roughness: 0.9 }));
  posterMesh.position.set(-8.96, 2.3, -3.5);
  posterMesh.rotation.y = Math.PI / 2;
  scene.add(posterMesh);

  const posterB = makePosterTexture('RECRUTEMENT', ['On recherche', 'un caissier motivé', 'Passez nous voir !'], '#1d4ed8');
  const posterMeshB = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.95), new THREE.MeshStandardMaterial({ map: posterB, roughness: 0.9 }));
  posterMeshB.position.set(8.96, 2.3, 1.5);
  posterMeshB.rotation.y = -Math.PI / 2;
  scene.add(posterMeshB);

  // -------------------------------------------------------------------------
  //  Points d'ancrage pour les panneaux d'interface
  // -------------------------------------------------------------------------
  refs.terminalMount = new THREE.Vector3(3.55, 1.62, 8.79);
  refs.hudMount = new THREE.Vector3(COUNTER.x, 2.42, 8.2);
  refs.registerMount = new THREE.Vector3(0.95, 1.18, 7.72);
  refs.helpMount = new THREE.Vector3(-8.9, 1.95, 8.4);
  refs.helpRotationY = Math.PI / 2;
  refs.terminalStand = new THREE.Vector3(3.55, 0, 8.72);

  // support du terminal
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.08, 16), darkMat);
  standBase.position.set(3.55, 0.04, 8.72);
  scene.add(standBase);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.2, 10), metalMat);
  pole.position.set(3.55, 0.62, 8.72);
  scene.add(pole);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.98, 0.06), darkMat);
  bezel.position.set(3.55, 1.62, 8.75);
  bezel.rotation.y = -0.22;
  scene.add(bezel);

  // support du HUD
  const hudBar = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.07), darkMat);
  hudBar.position.set(COUNTER.x, 2.65, 8.2);
  scene.add(hudBar);
  for (const x of [-0.66, 0.66]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.7, 4), darkMat);
    cable.position.set(COUNTER.x + x, 3.5, 8.2);
    scene.add(cable);
  }

  // cadre de l'aide
  const helpFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.22, 1.82), darkWoodMat);
  helpFrame.position.set(-8.93, 1.95, 8.4);
  scene.add(helpFrame);

  // -------------------------------------------------------------------------
  //  Helpers
  // -------------------------------------------------------------------------
  refs.addBox = addBox;
  refs.materials = { woodMat, darkWoodMat, tealMat, metalMat, glassMat, darkMat };
  refs.counter = counter;
  refs.floor = floor;
  return refs;
}

// ---------------------------------------------------------------------------
//  Textures spécifiques au décor
// ---------------------------------------------------------------------------
function makeBuildingTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 30; y < 500; y += 54) {
    for (let x = 18; x < 240; x += 46) {
      const lit = Math.random() > 0.45;
      ctx.fillStyle = lit ? 'rgba(255,236,170,0.9)' : 'rgba(40,52,66,0.55)';
      ctx.fillRect(x, y, 28, 30);
    }
  }
  return canvasTexture(c);
}

function makeSlotPad() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(245,180,40,0.5)';
  ctx.lineWidth = 10;
  ctx.setLineDash([30, 24]);
  ctx.strokeRect(24, 24, 464, 464);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(245,180,40,0.055)';
  ctx.fillRect(24, 24, 464, 464);
  ctx.fillStyle = 'rgba(255,205,90,0.6)';
  ctx.font = '900 44px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMPLACEMENT', 256, 236);
  ctx.font = '700 32px Inter, system-ui, sans-serif';
  ctx.fillText('ÉTAGÈRE', 256, 290);
  const tex = canvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.3),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = 0;
  return mesh;
}

function makeDeliveryPad() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.fillStyle = 'rgba(57,230,160,0.12)';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(57,230,160,0.8)';
  ctx.lineWidth = 10;
  ctx.setLineDash([26, 18]);
  ctx.strokeRect(16, 16, 480, 480);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(57,230,160,0.95)';
  ctx.font = '900 52px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LIVRAISONS', 256, 232);
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.fillText('posez les caisses ici', 256, 288);
  const tex = canvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function makeFloorHint(label) {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  roundRect(ctx, 4, 4, 504, 120, 24);
  ctx.fillStyle = 'rgba(15,118,110,0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  ctx.stroke();
  drawText(ctx, label, 256, 66, { size: 42, align: 'center', color: '#ffffff' });
  const tex = canvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.55),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function makeClockTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fdfaf1';
  ctx.beginPath();
  ctx.arc(128, 128, 126, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a2f36';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#2a2f36';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + 44, 128 - 34);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 - 18, 128 - 62);
  ctx.stroke();
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();
  return canvasTexture(c);
}

function makePosterTexture(title, lines, color) {
  const c = makeCanvas(512, 384);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fdfaf1';
  ctx.fillRect(0, 0, 512, 384);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 82);
  drawText(ctx, title, 256, 43, { size: 42, align: 'center', color: '#ffffff' });
  let y = 150;
  for (const line of lines) {
    drawText(ctx, line, 256, y, { size: 32, align: 'center', color: '#27272a' });
    y += 52;
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 378);
  return canvasTexture(c);
}

function makeCheckoutSign() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  roundRect(ctx, 6, 6, 500, 116, 22);
  ctx.fillStyle = '#0f766e';
  ctx.fill();
  ctx.strokeStyle = '#39e6a0';
  ctx.lineWidth = 5;
  ctx.stroke();
  drawText(ctx, 'CAISSE', 256, 66, { size: 62, align: 'center', color: '#ffffff' });
  return canvasTexture(c);
}
