// ---------------------------------------------------------------------------
//  SUPERMARCHÉ VR — configuration et réglages du jeu
// ---------------------------------------------------------------------------

export const PRODUCTS = [
  {
    id: 'cereales',
    name: 'Céréales',
    short: 'CÉR',
    cost: 3.0,
    price: 6.0,
    color: '#f0b13c',
    dark: '#a86f14',
  },
  {
    id: 'lait',
    name: 'Lait',
    short: 'LAI',
    cost: 2.0,
    price: 4.5,
    color: '#eef3f7',
    dark: '#8aa4bd',
  },
  {
    id: 'pain',
    name: 'Pain',
    short: 'PAI',
    cost: 1.2,
    price: 3.0,
    color: '#c98b4b',
    dark: '#8b572a',
  },
  {
    id: 'cafe',
    name: 'Café',
    short: 'CAF',
    cost: 4.0,
    price: 8.0,
    color: '#6b4128',
    dark: '#3b2113',
  },
  {
    id: 'savon',
    name: 'Savon',
    short: 'SAV',
    cost: 2.2,
    price: 5.0,
    color: '#6fd0c6',
    dark: '#2e8d84',
  },
  {
    id: 'chips',
    name: 'Chips',
    short: 'CHI',
    cost: 2.4,
    price: 5.0,
    color: '#d8543f',
    dark: '#8f2c1d',
  },
];

export const PRODUCT_BY_ID = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

// --------------------------------------------------------------------------
//  Économie / rythme
// --------------------------------------------------------------------------
export const TUNING = {
  startMoney: 200,
  rent: 60,
  shelfCost: 140,
  orderSize: 6,
  deliveryTime: 6, // secondes avant l'arrivée d'une caisse
  daySeconds: 240, // durée réelle d'une journée de magasin
  openHour: 9,
  closeHour: 19,
  spawnMin: 6.5,
  spawnMax: 11,
  maxCustomers: 9,
  thiefChance: 0.16,
  thiefSpeed: 2.6,
  customerSpeed: 1.15,
  patience: 60, // secondes d'attente en caisse avant de partir
  priceFairness: 1.7, // plus haut = clients plus tolérants (50/50 à ×2)
  scannerZ: -9.9, // ligne du portique antivol
  scannerStun: 0.85, // le voleur est stoppé par l'alarme
  buildStep: 0.5, // pas de la grille de construction
  shelfRefund: 0.8, // remboursement à la suppression d'un meuble acheté
  ragdollSpeed: 3.2, // vitesse minimale d'un objet pour renverser un client
  ragdollCooldown: 2.2,
  securityBonus: 12,
  scanRange: 0.95,
  punchRange: 1.25,
  stockRange: 1.8,
  physicsStep: 1 / 60,
  crateMass: 3.2,
  playerForce: 6,
};

// --------------------------------------------------------------------------
//  Géométrie du magasin (en mètres)
// --------------------------------------------------------------------------
export const ROOM = {
  minX: -9,
  maxX: 9,
  minZ: -12,
  maxZ: 12,
  height: 4.4,
};

export const DOOR = {
  x: 0,
  z: ROOM.minZ,
  width: 2.9,
  height: 2.9,
};

export const PLAYER_SPAWN = { x: 0.4, z: 10.1, yaw: 0 };

export const COUNTER = {
  x: 0.4,
  z: 7.4,
  width: 5.2,
  depth: 1.05,
  height: 1.05,
};

export const SHELF = {
  id: 'shelf_standard',
  name: 'Gondole standard',
  kind: 'shelf',
  style: 'standard',
  description: '12 emplacements',
  price: 140,
  width: 2.4,
  height: 2.35,
  depth: 0.82,
  capacity: 12,
  tiers: 3,
  cols: 4,
  tagY: 1.7,
};

// Meilleures gondoles et mobilier de décoration plaçables.
export const SHELF_VARIANTS = {
  standard: SHELF,
  premium: {
    ...SHELF,
    id: 'shelf_premium',
    name: 'Gondole premium',
    style: 'premium',
    description: '24 emplacements',
    price: 360,
    width: 2.8,
    height: 2.75,
    depth: 0.95,
    capacity: 24,
    tiers: 4,
    cols: 6,
    tagY: 2.2,
  },
  fresh: {
    ...SHELF,
    id: 'shelf_fresh',
    name: 'Vitrine fraîcheur',
    style: 'fresh',
    description: '18 emplacements',
    price: 520,
    width: 2.8,
    height: 2.6,
    depth: 0.95,
    capacity: 18,
    tiers: 3,
    cols: 6,
    tagY: 1.9,
  },
};

export const FURNITURE_CATALOG = [
  SHELF_VARIANTS.standard,
  SHELF_VARIANTS.premium,
  SHELF_VARIANTS.fresh,
  {
    id: 'deco_plant',
    name: 'Plante',
    kind: 'deco',
    model: 'plant',
    description: 'Décoration',
    price: 45,
    width: 0.75,
    height: 1.55,
    depth: 0.75,
    solid: true,
  },
  {
    id: 'deco_rug',
    name: 'Tapis',
    kind: 'deco',
    model: 'rug',
    description: 'Décoration',
    price: 65,
    width: 2.2,
    height: 0.03,
    depth: 1.4,
    solid: false,
  },
  {
    id: 'deco_bench',
    name: 'Banc',
    kind: 'deco',
    model: 'bench',
    description: 'Décoration',
    price: 95,
    width: 1.7,
    height: 0.62,
    depth: 0.58,
    solid: true,
  },
  {
    id: 'deco_sign',
    name: 'Chevalet promo',
    kind: 'deco',
    model: 'sign',
    description: 'Décoration',
    price: 70,
    width: 0.9,
    height: 1.35,
    depth: 0.62,
    solid: true,
  },
  {
    id: 'deco_counter',
    name: 'Comptoir d’appoint',
    kind: 'deco',
    model: 'counter',
    description: 'Mobilier',
    price: 190,
    width: 1.6,
    height: 1.05,
    depth: 0.8,
    solid: true,
  },
  {
    id: 'deco_cart',
    name: 'Caddie déco',
    kind: 'deco',
    model: 'cart',
    description: 'Décoration',
    price: 120,
    width: 0.75,
    height: 1.05,
    depth: 0.95,
    solid: true,
  },
];

export const FURNITURE_BY_ID = Object.fromEntries(
  FURNITURE_CATALOG.map((item) => [item.id, item]),
);

export const SHELF_SLOTS = [
  { x: -5.4, z: -6.2, rot: 0 },
  { x: 0.0, z: -6.2, rot: 0 },
  { x: 5.4, z: -6.2, rot: 0 },
  { x: -5.4, z: -0.2, rot: 0 },
  { x: 0.0, z: -0.2, rot: 0 },
  { x: 5.4, z: -0.2, rot: 0 },
];

export const DELIVERY = { x: -6.6, z: -9.6 };

export const QUEUE = {
  x: 0.5,
  z: 6.1,
  spacing: 1.15,
};

// Points de passage communs pour l'IA (évite de traverser les rayons).
export const WAYPOINTS = {
  doorInside: { x: 0, z: -10.3 },
  doorOutside: { x: 0, z: -13.4 },
  aisle: { x: 0, z: -8.4 },
  frontAisle: { x: 0, z: 3.4 },
};

export const SHELF_APPROACH = 1.35;
