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
  shelfRefund: 0.5,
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
  width: 2.4,
  height: 2.35,
  depth: 0.82,
  capacity: 12,
  tiers: 3,
};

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
