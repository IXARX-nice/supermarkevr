#!/usr/bin/env node
// ---------------------------------------------------------------------------
//  Supermarché VR — données d'équilibrage partagées
//
//  /shared/{tuning,items,recipes}.json est la SOURCE DE VÉRITÉ du jeu natif.
//  Le bundle web index.html (figé 1.4.1) ne sert qu'à l'extraction initiale.
//
//  Modes :
//    node tools/extract-shared.mjs --extract [--force]
//        Extrait src/config.js de index.html vers /shared puis synchronise
//        StreamingAssets. Refuse d'écraser un /shared déjà modifié, sauf
//        avec --force (à réserver à une ré-extraction volontaire).
//    node tools/extract-shared.mjs --sync
//        Valide /shared et le copie dans StreamingAssets (usage courant après
//        modification de l'équilibrage).
//    node tools/extract-shared.mjs --check
//        Vérifie /shared (JSON + cohérence) et StreamingAssets == /shared.
//        Sans effet de bord (utilisé en CI).
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'index.html');
const SHARED_DIR = path.join(ROOT, 'shared');
const STREAMING_DIR = path.join(ROOT, 'native', 'SupermarcheVR', 'Assets', 'StreamingAssets', 'shared');
const FILE_NAMES = ['tuning.json', 'items.json', 'recipes.json'];

const args = process.argv.slice(2);
const MODE_CHECK = args.includes('--check');
const MODE_SYNC = args.includes('--sync');
const MODE_EXTRACT = args.includes('--extract') || (!MODE_CHECK && !MODE_SYNC);
const FORCE = args.includes('--force');

const NAMES = [
  'PRODUCTS',
  'RECIPES',
  'CUSTOMER_PROFILES',
  'FIRST_NAMES',
  'LAB',
  'TUNING',
  'ROOM',
  'DOOR',
  'CITY',
  'PLAYER_SPAWN',
  'COUNTER',
  'SHELF',
  'SHELF_VARIANTS',
  'FURNITURE_CATALOG',
  'SHELF_SLOTS',
  'DELIVERY',
  'QUEUE',
  'WAYPOINTS',
  'SHELF_APPROACH',
];

function extractConfigSource() {
  const html = fs.readFileSync(INDEX, 'utf8');
  const start = html.indexOf('// ===== src/config.js =====');
  const end = html.indexOf('// ===== src/textures.js =====', start);
  if (start < 0 || end < 0 || end <= start) {
    throw new Error('Section src/config.js introuvable dans index.html');
  }
  return html.slice(start, end);
}

function loadConfig() {
  const source = extractConfigSource();
  const sandbox = { Math, Object, Array, Number, String, Boolean, JSON };
  const script =
    source +
    '\n;globalThis.__CONFIG_OUT = {' +
    NAMES.map((n) => `${n}: typeof ${n} !== 'undefined' ? ${n} : undefined`).join(',') +
    '};';
  vm.runInNewContext(script, sandbox, { filename: 'src/config.js' });
  const out = sandbox.__CONFIG_OUT;
  for (const name of NAMES) {
    if (out[name] === undefined) throw new Error(`Constante absente de config.js : ${name}`);
  }
  return out;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function buildShared(config) {
  const tuning = {
    schemaVersion: 1,
    source: 'web-1.4.1',
    tuning: clone(config.TUNING),
    room: clone(config.ROOM),
    door: clone(config.DOOR),
    city: clone(config.CITY),
    playerSpawn: clone(config.PLAYER_SPAWN),
    counter: clone(config.COUNTER),
    shelf: clone(config.SHELF),
    lab: clone(config.LAB),
    delivery: clone(config.DELIVERY),
    queue: clone(config.QUEUE),
    waypoints: clone(config.WAYPOINTS),
    shelfSlots: clone(config.SHELF_SLOTS),
    shelfApproach: config.SHELF_APPROACH,
    customers: {
      profiles: clone(config.CUSTOMER_PROFILES),
      firstNames: clone(config.FIRST_NAMES),
    },
  };

  const items = {
    schemaVersion: 1,
    source: 'web-1.4.1',
    products: clone(config.PRODUCTS),
    shelfVariants: clone(config.SHELF_VARIANTS),
    furniture: clone(config.FURNITURE_CATALOG),
  };

  const recipes = {
    schemaVersion: 1,
    source: 'web-1.4.1',
    recipes: clone(config.RECIPES).map((recipe) => ({
      ...recipe,
      product: recipe.product ?? {
        id: recipe.id,
        name: recipe.name,
        short: recipe.short,
        cost: recipe.cost,
        price: recipe.price,
        color: recipe.color,
        dark: recipe.dark,
        house: true,
      },
    })),
  };

  return {
    'tuning.json': tuning,
    'items.json': items,
    'recipes.json': recipes,
  };
}

function serialize(obj) {
  return JSON.stringify(obj, null, 2) + '\n';
}

function validate(files) {
  const tuning = files['tuning.json'];
  const items = files['items.json'];
  const recipes = files['recipes.json'];
  const products = items.products;
  const recipeList = recipes.recipes;
  const ids = new Set(products.map((p) => p.id));
  if (ids.size !== products.length) throw new Error('Identifiants de produits dupliqués');
  for (const r of recipeList) {
    if (!ids.has(r.a) || !ids.has(r.b)) {
      throw new Error(`Recette ${r.id} référence un produit inconnu (${r.a}, ${r.b})`);
    }
    if (!r.product || r.product.id !== r.id) throw new Error(`Recette ${r.id} sans produit maison`);
  }
  const t = tuning.tuning;
  if (!(t.daySeconds > 0) || !(t.shelfCost > 0)) throw new Error('TUNING invalide');
  const furniture = items.furniture;
  if (furniture.length !== Object.keys(items.shelfVariants).length + 12) {
    // garde-fou : 3 gondoles + 12 décorations (schéma web 1.4.1)
    throw new Error('Catalogue de mobilier inattendu');
  }
  return {
    produits: products.length,
    recettes: recipeList.length,
    mobilier: furniture.length,
    reglages: Object.keys(t).length,
  };
}

function readSharedFromDisk() {
  const files = {};
  for (const name of FILE_NAMES) {
    const target = path.join(SHARED_DIR, name);
    if (!fs.existsSync(target)) throw new Error(`Fichier manquant : ${path.relative(ROOT, target)}`);
    try {
      files[name] = JSON.parse(fs.readFileSync(target, 'utf8'));
    } catch (e) {
      throw new Error(`JSON invalide ${path.relative(ROOT, target)} : ${e.message}`);
    }
  }
  return files;
}

function syncStreaming(files) {
  fs.mkdirSync(STREAMING_DIR, { recursive: true });
  for (const name of FILE_NAMES) {
    const text = serialize(files[name]);
    fs.writeFileSync(path.join(STREAMING_DIR, name), text, 'utf8');
    console.log(`synchronisé ${path.relative(ROOT, path.join(STREAMING_DIR, name))}`);
  }
}

function main() {
  if (MODE_CHECK) {
    const files = readSharedFromDisk();
    const stats = validate(files);
    let ok = true;
    for (const name of FILE_NAMES) {
      const streamPath = path.join(STREAMING_DIR, name);
      if (!fs.existsSync(streamPath)) {
        console.error(`✗ manquant : ${path.relative(ROOT, streamPath)}`);
        ok = false;
        continue;
      }
      const expected = serialize(files[name]);
      const actual = fs.readFileSync(streamPath, 'utf8');
      if (actual !== expected) {
        console.error(`✗ StreamingAssets désynchronisé : ${name}`);
        ok = false;
      }
    }
    if (!ok) process.exit(1);
    console.log(
      `✓ /shared valide et synchronisé (${stats.produits} produits, ${stats.recettes} recettes, ${stats.mobilier} meubles)`,
    );
    return;
  }

  if (MODE_SYNC) {
    const files = readSharedFromDisk();
    const stats = validate(files);
    syncStreaming(files);
    console.log(
      `✓ /shared synchronisé vers StreamingAssets (${stats.produits} produits, ${stats.recettes} recettes, ${stats.mobilier} meubles)`,
    );
    return;
  }

  // MODE_EXTRACT : extraction initiale depuis index.html (legacy 1.4.1).
  const generated = buildShared(loadConfig());
  const stats = validate(generated);
  let differences = 0;
  for (const name of FILE_NAMES) {
    const target = path.join(SHARED_DIR, name);
    const expected = serialize(generated[name]);
    if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') !== expected) differences++;
  }
  if (differences > 0 && !FORCE) {
    console.error(
      '✗ /shared a divergé de index.html (source de vérité native).\n' +
        '  Utiliser --sync pour copier /shared vers StreamingAssets, ou --extract --force\n' +
        '  pour ré-extraire volontairement depuis le bundle web legacy.',
    );
    process.exit(1);
  }
  fs.mkdirSync(SHARED_DIR, { recursive: true });
  for (const name of FILE_NAMES) {
    fs.writeFileSync(path.join(SHARED_DIR, name), serialize(generated[name]), 'utf8');
    console.log(`écrit ${path.relative(ROOT, path.join(SHARED_DIR, name))}`);
  }
  syncStreaming(generated);
  console.log(
    `✓ extraction terminée (${stats.produits} produits, ${stats.recettes} recettes, ${stats.mobilier} meubles, ${stats.reglages} réglages)`,
  );
}

try {
  main();
} catch (e) {
  console.error('✗ ' + e.message);
  process.exit(1);
}
