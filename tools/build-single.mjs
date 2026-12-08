// Construit une version mono-fichier jouable en double-cliquant (file://).
//
// Le jeu n'a aucun backend : ce script se contente de réunir le CSS, Three.js
// et les modules ES du jeu dans un seul HTML, sans imports (donc sans CORS).
//
//   node tools/build-single.mjs
//   → dist/supermarche-vr.html
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(resolve(root, p), 'utf8');

// ---------------------------------------------------------------------------
//  Retire les imports / exports des modules du jeu (tout finit dans un scope)
// ---------------------------------------------------------------------------
function stripModuleSyntax(source) {
  const lines = source.split('\n');
  const out = [];
  let importText = '';
  let inImport = false;

  for (const line of lines) {
    if (inImport) {
      importText += `\n${line}`;
      if (/;\s*$/.test(line)) {
        inImport = false;
        out.push(...aliasesFromImport(importText));
        importText = '';
      }
      continue;
    }
    if (/^\s*import\b/.test(line)) {
      importText = line;
      if (/;\s*$/.test(line)) {
        out.push(...aliasesFromImport(importText));
        importText = '';
      } else {
        inImport = true;
      }
      continue;
    }
    if (/^\s*export\s*\{/.test(line)) continue;
    out.push(line.replace(/^(\s*)export\s+(const|let|var|function|class|async\s+function)\b/, '$1$2'));
  }
  return out.join('\n');
}

// `import { text as drawText }` → `const drawText = text;`
function aliasesFromImport(importText) {
  const match = importText.match(/\{([\s\S]*?)\}\s*from/);
  if (!match) return [];
  const aliases = [];
  for (const spec of match[1].split(',')) {
    const parts = spec.trim().split(/\s+as\s+/);
    if (parts.length === 2) aliases.push(`const ${parts[1].trim()} = ${parts[0].trim()};`);
  }
  return aliases;
}

// ---------------------------------------------------------------------------
//  Transforme Three.js (module ES) en fabrique de namespace THREE
// ---------------------------------------------------------------------------
async function buildThree() {
  const source = await read('vendor/three.module.js');
  const start = source.lastIndexOf('export {');
  if (start < 0) throw new Error('Bloc export de Three.js introuvable.');

  const block = source.slice(start);
  const names = block
    .replace(/^export\s*\{/, '')
    .replace(/\};\s*$/, '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean);

  const body = source.slice(0, start).replace(/^\s*export\s+.*$/gm, '');
  const namespace = names.map((n) => `${n}: ${n}`).join(',\n  ');

  return `const THREE = (() => {\n${body}\nreturn {\n  ${namespace}\n};\n})();\n`;
}

// ---------------------------------------------------------------------------
//  Transforme Cannon-es (module ES) en fabrique de namespace CANNON
// ---------------------------------------------------------------------------
async function buildCannon() {
  const source = await read('vendor/cannon-es.js');
  const start = source.lastIndexOf('export {');
  if (start < 0) throw new Error('Bloc export de Cannon-es introuvable.');

  const block = source.slice(start);
  const names = block
    .replace(/^export\s*\{/, '')
    .replace(/\};\s*$/, '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean);

  const body = source.slice(0, start).replace(/^\s*export\s+.*$/gm, '');
  const namespace = names.map((n) => `${n}: ${n}`).join(',\n  ');

  return `const CANNON = (() => {\n${body}\nreturn {\n  ${namespace}\n};\n})();\n`;
}

// ---------------------------------------------------------------------------
//  Ordre de dépendances (les imports sont supprimés, le scope est partagé)
// ---------------------------------------------------------------------------
const MODULE_ORDER = [
  'src/config.js',
  'src/textures.js',
  'src/models.js',
  'src/physics.js',
  'src/world.js',
  'src/ui.js',
  'src/audio.js',
  'src/customers.js',
  'src/game.js',
  'src/player.js',
  'src/main.js',
];

async function build() {
  const [html, css] = await Promise.all([read('index.html'), read('style.css')]);
  const three = await buildThree();
  const cannon = await buildCannon();

  const modules = [];
  for (const file of MODULE_ORDER) {
    modules.push(`\n// ===== ${file} =====\n${stripModuleSyntax(await read(file))}`);
  }

  const bundle = `(() => {\n'use strict';\n${three}\n${cannon}${modules.join('\n')}\n})();`;

  let out = html
    .replace(
      /\s*<link rel="stylesheet" href="\.\/style\.css(?:\?[^"]*)?" \/>/,
      () => `\n    <style>\n${css}\n    </style>`,
    )
    .replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '')
    .replace(
      /\s*<script type="module" src="\.\/src\/main\.js(?:\?[^"]*)?"><\/script>/,
      () => `\n    <script>\n${bundle}\n    </script>`,
    );

  await mkdir(resolve(root, 'dist'), { recursive: true });
  const target = resolve(root, 'dist/supermarche-vr.html');
  await writeFile(target, out, 'utf8');
  console.log(`OK → ${target}`);
  console.log(`Taille : ${(out.length / 1024 / 1024).toFixed(2)} Mo`);
}

build().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
