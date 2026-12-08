import * as THREE from 'three';

// ---------------------------------------------------------------------------
//  Petits utilitaires de dessin / textures procédurales
// ---------------------------------------------------------------------------

export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function canvasTexture(canvas, { repeat = null, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawBrick(ctx, x, y, w, h, color, radius = 10) {
  roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

export function text(ctx, str, x, y, {
  size = 32,
  color = '#ffffff',
  align = 'left',
  baseline = 'middle',
  bold = false,
  font = 'Inter, system-ui, sans-serif',
} = {}) {
  ctx.save();
  ctx.font = `${bold ? '800 ' : '600 '}${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function money(n) {
  const value = Number.isFinite(n) ? n : 0;
  const sign = value < 0 ? '-' : '';
  const [whole, cents] = Math.abs(value).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}$${grouped},${cents}`;
}

// ---------------------------------------------------------------------------
//  Sol : carrelage de supermarché
// ---------------------------------------------------------------------------
export function makeFloorTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const size = 128;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const alt = (x + y) % 2 === 0;
      ctx.fillStyle = alt ? '#e9e4d8' : '#ddd7c8';
      ctx.fillRect(x * size, y * size, size, size);
      // légères variations de teinte
      ctx.fillStyle = `rgba(120,110,90,${0.02 + Math.random() * 0.035})`;
      ctx.fillRect(x * size + 2, y * size + 2, size - 4, size - 4);
      // joints
      ctx.strokeStyle = 'rgba(90,82,66,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x * size + 1, y * size + 1, size - 2, size - 2);
      // petits reflets
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x * size + 10, y * size + 10, size - 20, 8);
    }
  }
  return canvasTexture(c, { repeat: [9, 12] });
}

export function makeWallTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cfd8d3';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.045)';
  ctx.fillRect(0, 210, 256, 46);
  return canvasTexture(c, { repeat: [4, 2] });
}

export function makeCeilingTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8e8e6';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(80,80,80,0.18)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  return canvasTexture(c, { repeat: [6, 8] });
}

// ---------------------------------------------------------------------------
//  Bois (étagères, comptoir)
// ---------------------------------------------------------------------------
export function makeWoodTexture(base = '#b98a55', dark = '#8a5f34') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(90,55,25,${0.08 + Math.random() * 0.16})`;
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    const y = Math.random() * 256;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(70, y + Math.random() * 14 - 7, 170, y + Math.random() * 14 - 7, 256, y);
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = 'rgba(70,40,18,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(Math.random() * 256, Math.random() * 256, 9, 4, Math.random(), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = dark;
  ctx.globalAlpha = 0.12;
  ctx.fillRect(0, 0, 256, 4);
  ctx.fillRect(0, 252, 256, 4);
  ctx.globalAlpha = 1;
  return canvasTexture(c);
}

// ---------------------------------------------------------------------------
//  Étiquettes produits
// ---------------------------------------------------------------------------
const labelCache = new Map();

export function makeProductLabel(product, size = 256) {
  if (labelCache.has(product.id)) return labelCache.get(product.id);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = product.color;
  ctx.fillRect(0, 0, size, size);

  // bande de couleur
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(0, size * 0.56, size, size * 0.44);
  ctx.fillStyle = product.dark;
  ctx.fillRect(0, size * 0.54, size, size * 0.045);

  // petit logo
  ctx.save();
  ctx.translate(size * 0.5, size * 0.29);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = product.dark;
  ctx.font = `900 ${size * 0.13}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(product.short, 0, size * 0.012);
  ctx.restore();

  ctx.fillStyle = product.dark;
  ctx.font = `900 ${size * 0.135}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(product.name.toUpperCase(), size * 0.5, size * 0.78);

  const tex = canvasTexture(c);
  labelCache.set(product.id, tex);
  return tex;
}

// ---------------------------------------------------------------------------
//  Panneau OUVERT / FERMÉ
// ---------------------------------------------------------------------------
export function makeSignTexture(open) {
  const c = makeCanvas(512, 320);
  const ctx = c.getContext('2d');
  const bg = open ? '#1f9d55' : '#c0392b';
  const bg2 = open ? '#167a41' : '#962d21';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 488, 296);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(12, 12, 488, 74);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 104px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(open ? 'OUVERT' : 'FERMÉ', 256, 150);

  ctx.font = '700 36px Inter, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(open ? 'BIENVENUE !' : 'REVENEZ VITE', 256, 238);

  // trous de fixation
  ctx.fillStyle = bg2;
  ctx.beginPath();
  ctx.arc(70, 40, 11, 0, Math.PI * 2);
  ctx.arc(442, 40, 11, 0, Math.PI * 2);
  ctx.fill();

  return canvasTexture(c);
}

// ---------------------------------------------------------------------------
//  Divers
// ---------------------------------------------------------------------------
export function makePosterTexture(title, lines, color = '#0f766e') {
  const c = makeCanvas(768, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fdfaf1';
  ctx.fillRect(0, 0, 768, 512);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 768, 104);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 384, 54);

  ctx.textAlign = 'left';
  let y = 160;
  for (const line of lines) {
    ctx.fillStyle = '#2b2b2b';
    ctx.font = `${line.bold ? '800' : '600'} ${line.size || 30}px Inter, system-ui, sans-serif`;
    ctx.fillText(line.text, 48, y);
    y += line.gap || 44;
  }
  return canvasTexture(c);
}

export function makeDeliveryTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9b46a';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#c49a4d';
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      if ((x + y) % 128 === 0) ctx.fillRect(x, y, 64, 64);
    }
  }
  ctx.strokeStyle = 'rgba(90,60,20,0.35)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 502);
  return canvasTexture(c);
}
