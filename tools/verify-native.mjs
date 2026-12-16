#!/usr/bin/env node
// ---------------------------------------------------------------------------
//  Supermarché VR — vérifications du socle natif (CI + local, sans Unity).
//
//  1. /shared/*.json valides et identiques à StreamingAssets/shared ;
//  2. chaque clé JSON existe dans SharedData.cs (JsonUtility ignore
//     silencieusement les champs manquants -> contrat vérifié) ;
//  3. équilibrage des accolades/parenthèses/crochets des scripts C# ;
//  4. manifeste Unity et version.json valides, packages requis présents.
//
//  Usage : node tools/verify-native.mjs
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const info = [];

function fail(msg) {
  errors.push(msg);
}

function readJson(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs)) {
    fail(`fichier manquant : ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    fail(`JSON invalide ${relPath} : ${e.message}`);
    return null;
  }
}

// 1. Données partagées + synchronisation StreamingAssets
const sharedFiles = ['tuning.json', 'items.json', 'recipes.json'];
const sharedData = {};
for (const name of sharedFiles) {
  const rootPath = path.join(ROOT, 'shared', name);
  const streamPath = path.join(ROOT, 'native', 'SupermarcheVR', 'Assets', 'StreamingAssets', 'shared', name);
  const data = readJson(path.join('shared', name));
  sharedData[name] = data;
  if (!fs.existsSync(streamPath)) {
    fail(`StreamingAssets manquant : ${path.relative(ROOT, streamPath)}`);
  } else if (fs.existsSync(rootPath)) {
    const a = fs.readFileSync(rootPath, 'utf8');
    const b = fs.readFileSync(streamPath, 'utf8');
    if (a !== b) fail(`StreamingAssets désynchronisé : ${name}`);
  }
}

// Cohérence métier de base
if (sharedData['items.json'] && sharedData['recipes.json'] && sharedData['tuning.json']) {
  const items = sharedData['items.json'];
  const recipes = sharedData['recipes.json'];
  const tuning = sharedData['tuning.json'];
  const ids = new Set(items.products.map((p) => p.id));
  for (const r of recipes.recipes) {
    if (!ids.has(r.a) || !ids.has(r.b)) fail(`recette ${r.id} : produit inconnu`);
    if (!r.product || r.product.id !== r.id) fail(`recette ${r.id} : produit maison manquant`);
  }
  const t = tuning.tuning;
  const requiredNumbers = [
    'startMoney', 'rent', 'shelfCost', 'orderSize', 'daySeconds', 'buildStep',
    'scannerZ', 'punchMinSpeed', 'gorillaMaxSpeed', 'xrMoveSpeed',
  ];
  for (const key of requiredNumbers) {
    if (typeof t[key] !== 'number') fail(`tuning.${key} manquant ou non numérique`);
  }
  info.push(`${items.products.length} produits, ${recipes.recipes.length} recettes, ${items.furniture.length} meubles`);
}

// 2. Contrat JSON <-> SharedData.cs
const sharedDataCsPath = path.join(ROOT, 'native', 'SupermarcheVR', 'Assets', 'Scripts', 'Core', 'SharedData.cs');
let sharedDataCs = '';
if (!fs.existsSync(sharedDataCsPath)) {
  fail('SharedData.cs manquant');
} else {
  sharedDataCs = fs.readFileSync(sharedDataCsPath, 'utf8');
  const keys = new Set();
  const collect = (value) => {
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 3)) collect(item);
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        keys.add(k);
        collect(v);
      }
    }
  };
  for (const data of Object.values(sharedData)) collect(data);
  // Champs gérés par les métadonnées / non désérialisés côté C#
  const ignored = new Set(['schemaVersion', 'source']);
  for (const key of keys) {
    if (ignored.has(key)) continue;
    const re = new RegExp(`\\b${key}\\b`);
    if (!re.test(sharedDataCs)) fail(`clé JSON absente de SharedData.cs : ${key}`);
  }
  info.push(`${keys.size} clés JSON vérifiées dans SharedData.cs`);
}

// 3. Équilibre syntaxique des fichiers C#
function walkCSharp(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['bin', 'obj', 'Library', 'Temp', 'Logs', 'Build', 'Builds'].includes(entry.name)) continue;
      out.push(...walkCSharp(full));
    } else if (entry.name.endsWith('.cs')) {
      out.push(full);
    }
  }
  return out;
}

function checkBalance(file, src) {
  const pairs = { '{': '}', '(': ')', '[': ']' };
  const closers = new Set(Object.values(pairs));
  const stack = [];
  let line = 1;
  let i = 0;
  let blockComment = false;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '\n') line++;
    if (blockComment) {
      if (c === '*' && n === '/') { blockComment = false; i += 2; continue; }
      i++;
      continue;
    }
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && n === '*') { blockComment = true; i += 2; continue; }
    if (c === '"') {
      // Chaîne normale ou interpolée : les accolades internes sont ignorées.
      i++;
      while (i < src.length) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '\n') line++;
        if (src[i] === '"') { i++; break; }
        i++;
      }
      continue;
    }
    if (c === "'") {
      i++;
      while (i < src.length) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === "'") { i++; break; }
        i++;
      }
      continue;
    }
    if (pairs[c]) {
      stack.push({ ch: c, line });
    } else if (closers.has(c)) {
      const top = stack.pop();
      if (!top || pairs[top.ch] !== c) {
        fail(`${path.relative(ROOT, file)}:${line} : fermeture '${c}' inattendue`);
        return;
      }
    }
    i++;
  }
  if (stack.length > 0) {
    const top = stack[stack.length - 1];
    fail(`${path.relative(ROOT, file)} : '${top.ch}' ouvert ligne ${top.line} non fermé`);
  }
}

const csRoot = path.join(ROOT, 'native');
const csFiles = walkCSharp(csRoot);
for (const file of csFiles) {
  checkBalance(file, fs.readFileSync(file, 'utf8'));
}
info.push(`${csFiles.length} fichiers C# vérifiés (équilibre syntaxique)`);

// 4. Manifeste Unity + version.json
const manifest = readJson('native/SupermarcheVR/Packages/manifest.json');
if (manifest) {
  const deps = manifest.dependencies || {};
  const required = [
    'com.unity.xr.openxr',
    'com.unity.xr.interaction.toolkit',
    'com.unity.xr.management',
    'com.unity.netcode.gameobjects',
    'com.unity.services.authentication',
    'com.unity.services.lobby',
    'com.unity.services.relay',
    'com.unity.inputsystem',
  ];
  for (const pkg of required) {
    if (!deps[pkg]) fail(`package Unity manquant dans manifest.json : ${pkg}`);
  }
}

const version = readJson('version.json');
if (version) {
  if (!version.native || !version.native.version) fail('version.json : native.version manquant');
  if (!version.native || version.native.protocol !== 1) fail('version.json : native.protocol doit valoir 1');
  if (!version.native.assets || !version.native.assets.windows || !version.native.assets.quest)
    fail('version.json : assets windows/quest manquants');
  if (!version.web || version.web.version !== '1.4.1' || version.web.frozen !== true)
    fail('version.json : web doit rester figé en 1.4.1');
}

// Textures extraites
const photoDir = path.join(ROOT, 'native', 'SupermarcheVR', 'Assets', 'Art', 'Textures', 'Photo');
for (const name of ['floor', 'wall', 'wood', 'brick', 'sidewalk', 'road']) {
  const jpg = path.join(photoDir, `${name}.jpg`);
  if (!fs.existsSync(jpg)) fail(`texture photo manquante : ${name}.jpg`);
}

if (errors.length > 0) {
  console.error('✗ Vérification native échouée :');
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('✓ Socle natif valide');
for (const line of info) console.log('  · ' + line);
