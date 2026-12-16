#!/usr/bin/env node
// ---------------------------------------------------------------------------
//  Supermarché VR — génère version.json pour une release native.
//
//  Usage :
//    node tools/make-version.mjs <version> <windows.zip> <quest.apk> \
//      [--tag native-v<version>] [--repo IXARX-nice/supermarkevr] \
//      [--out version.json]
//
//  Calcule taille + SHA-256 des artefacts et construit les URL GitHub
//  Releases. La section `web` reste figée en 1.4.1.
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function usage() {
  console.error('Usage: node tools/make-version.mjs <version> <windows.zip> <quest.apk> [--tag <tag>] [--repo <owner/repo>] [--out <fichier>]');
  process.exit(2);
}

const args = process.argv.slice(2);
const positional = [];
let tag = null;
let repo = 'IXARX-nice/supermarkevr';
let outPath = path.join(ROOT, 'version.json');
let protocol = 1;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--tag') tag = args[++i];
  else if (a === '--repo') repo = args[++i];
  else if (a === '--out') outPath = path.resolve(args[++i]);
  else if (a === '--protocol') protocol = Number(args[++i]);
  else if (a.startsWith('--')) usage();
  else positional.push(a);
}

if (positional.length !== 3) usage();
const [version, windowsFile, questFile] = positional;
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`Version invalide : ${version} (format attendu x.y.z)`);
  process.exit(1);
}
if (!tag) tag = `native-v${version}`;

function assetInfo(filePath, assetName) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    console.error(`Artefact introuvable : ${abs}`);
    process.exit(1);
  }
  const bytes = fs.readFileSync(abs);
  if (bytes.length === 0) {
    console.error(`Artefact vide : ${abs}`);
    process.exit(1);
  }
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  return {
    file: assetName,
    url: `https://github.com/${repo}/releases/download/${tag}/${assetName}`,
    sha256,
    size: bytes.length,
  };
}

const windows = assetInfo(windowsFile, 'SupermarcheVR-Windows.zip');
const quest = assetInfo(questFile, 'SupermarcheVR-Quest.apk');

const manifest = {
  schemaVersion: 1,
  native: {
    version,
    protocol,
    released: new Date().toISOString().slice(0, 10),
    assets: { windows, quest },
  },
  web: {
    version: '1.4.1',
    frozen: true,
  },
};

fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`✓ version.json écrit : ${outPath}`);
console.log(`  version native : ${version} (protocole ${protocol})`);
console.log(`  windows : ${windows.file} (${windows.size} octets, sha256 ${windows.sha256})`);
console.log(`  quest   : ${quest.file} (${quest.size} octets, sha256 ${quest.sha256})`);
