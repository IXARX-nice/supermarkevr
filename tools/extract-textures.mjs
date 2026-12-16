#!/usr/bin/env node
// ---------------------------------------------------------------------------
//  Supermarché VR — extraction des textures photo (Poly Haven, CC0)
//
//  Décode les data URI base64 de `PHOTO_TEX` (bundle web legacy index.html)
//  vers des fichiers image dans le projet Unity :
//    native/SupermarcheVR/Assets/Art/Textures/Photo/<nom>.<ext>
//  et écrit un manifeste JSON (dimensions non lues, hash SHA-256, poids).
//
//  Usage :
//    node tools/extract-textures.mjs           # (ré)écrit les fichiers
//    node tools/extract-textures.mjs --check   # vérifie sans écrire (CI)
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'index.html');
const OUT_DIR = path.join(
  ROOT,
  'native',
  'SupermarcheVR',
  'Assets',
  'Art',
  'Textures',
  'Photo',
);
const MANIFEST = path.join(OUT_DIR, 'photo-textures.manifest.json');
const CHECK = process.argv.includes('--check');

const EXPECTED = ['floor', 'wall', 'wood', 'brick', 'sidewalk', 'road'];

function extractPhotoTex() {
  const html = fs.readFileSync(INDEX, 'utf8');
  const start = html.indexOf('const PHOTO_TEX = {');
  if (start < 0) throw new Error('PHOTO_TEX introuvable dans index.html');
  const end = html.indexOf('\n};', start);
  if (end < 0) throw new Error('Fin de PHOTO_TEX introuvable');
  const block = html.slice(start, end + 3);
  const sandbox = {};
  vm.runInNewContext(block + '\n;globalThis.__PHOTO_TEX = PHOTO_TEX;', sandbox, {
    filename: 'PHOTO_TEX',
  });
  return sandbox.__PHOTO_TEX;
}

function decodeDataUri(uri) {
  const m = /^data:image\/([a-z0-9+.-]+);base64,([\s\S]+)$/i.exec(uri);
  if (!m) throw new Error('Data URI image invalide');
  const mimeSub = m[1].toLowerCase();
  const ext = mimeSub === 'jpeg' ? 'jpg' : mimeSub;
  const bytes = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (bytes.length < 1024) throw new Error('Texture suspicieusement petite');
  return { ext, bytes };
}

function main() {
  const photoTex = extractPhotoTex();
  const keys = Object.keys(photoTex).sort();
  if (keys.join(',') !== [...EXPECTED].sort().join(',')) {
    throw new Error(`Clés PHOTO_TEX inattendues : ${keys.join(', ')}`);
  }

  const manifest = { schemaVersion: 1, source: 'web-1.4.1', textures: {} };
  const files = [];
  for (const name of keys) {
    const { ext, bytes } = decodeDataUri(photoTex[name]);
    const fileName = `${name}.${ext}`;
    const target = path.join(OUT_DIR, fileName);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    manifest.textures[name] = { file: fileName, bytes: bytes.length, sha256 };
    files.push({ target, bytes });
  }
  const manifestText = JSON.stringify(manifest, null, 2) + '\n';
  files.push({ target: MANIFEST, text: manifestText });

  if (CHECK) {
    let ok = true;
    for (const f of files) {
      if (!fs.existsSync(f.target)) {
        console.error(`✗ manquant : ${path.relative(ROOT, f.target)}`);
        ok = false;
        continue;
      }
      const current = fs.readFileSync(f.target);
      const expected = f.bytes ?? Buffer.from(f.text, 'utf8');
      if (!current.equals(expected)) {
        console.error(`✗ différent : ${path.relative(ROOT, f.target)}`);
        ok = false;
      }
    }
    if (!ok) process.exit(1);
    console.log('✓ textures photo à jour');
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const f of files) {
    if (f.bytes) {
      fs.writeFileSync(f.target, f.bytes);
      console.log(`écrit ${path.relative(ROOT, f.target)} (${f.bytes.length} octets)`);
    } else {
      fs.writeFileSync(f.target, f.text, 'utf8');
      console.log(`écrit ${path.relative(ROOT, f.target)}`);
    }
  }
  console.log(`✓ ${keys.length} textures photo extraites`);
}

main();
