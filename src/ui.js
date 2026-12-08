import * as THREE from 'three';
import {
  makeCanvas,
  canvasTexture,
  roundRect,
  money,
} from './textures.js';
import { PRODUCTS, TUNING } from './config.js';

// ---------------------------------------------------------------------------
//  Palette d'interface
// ---------------------------------------------------------------------------
export const UI = {
  bg: '#070d18',
  panel: '#101a2b',
  panel2: '#16233a',
  line: '#27374f',
  text: '#eaf1fb',
  muted: '#93a6c2',
  green: '#39e6a0',
  greenDark: '#1c8a5f',
  amber: '#ffbf4d',
  red: '#ff5d6c',
  blue: '#5fb8ff',
  purple: '#b58cff',
};

// ---------------------------------------------------------------------------
//  Panneau en toile (canvas) interactif, posé dans le monde 3D
// ---------------------------------------------------------------------------
export class CanvasPanel {
  constructor({
    width,
    height,
    pixelWidth = 1024,
    pixelHeight = 512,
    draw = null,
    transparent = false,
    doubleSide = false,
    emissive = 0.0,
  }) {
    this.width = width;
    this.height = height;
    this.canvas = makeCanvas(pixelWidth, pixelHeight);
    this.ctx = this.canvas.getContext('2d');
    this.texture = canvasTexture(this.canvas);
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      toneMapped: false,
      depthWrite: !transparent,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.material);
    this.mesh.userData.panel = this;
    this.buttons = [];
    this.hoverId = null;
    this.drawFn = draw;
    this.pixelWidth = pixelWidth;
    this.pixelHeight = pixelHeight;
    this.visible = true;
    this.redraw();
  }

  setDraw(fn) {
    this.drawFn = fn;
    this.redraw();
  }

  clearButtons() {
    this.buttons.length = 0;
  }

  button({
    id,
    x,
    y,
    w,
    h,
    label = '',
    sub = '',
    color = UI.panel2,
    textColor = UI.text,
    disabled = false,
    onClick = null,
    radius = 12,
    align = 'left',
    fontSize = 26,
  }) {
    const hover = this.hoverId === id && !disabled;
    const ctx = this.ctx;
    let fill = color;
    if (disabled) fill = '#1a2334';
    else if (hover) fill = lighten(color, 0.16);
    roundRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = hover ? '#ffffff' : 'rgba(255,255,255,0.10)';
    ctx.lineWidth = hover ? 3 : 1.5;
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = disabled ? '#5d6c82' : textColor;
    ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const tx = align === 'center' ? x + w / 2 : x + 18;
    ctx.fillText(label, tx, y + (sub ? h * 0.36 : h / 2));
    if (sub) {
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.fillStyle = disabled ? '#4a576a' : 'rgba(220,232,248,0.66)';
      ctx.fillText(sub, tx, y + h * 0.7);
    }
    ctx.restore();

    this.buttons.push({ id, x, y, w, h, disabled, onClick });
    return this;
  }

  text(str, x, y, opts) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${opts?.bold === false ? '600' : '800'} ${opts?.size || 26}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = opts?.color || UI.text;
    ctx.textAlign = opts?.align || 'left';
    ctx.textBaseline = opts?.baseline || 'middle';
    if (opts?.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  clear() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.pixelWidth, this.pixelHeight);
    return ctx;
  }

  hitTestUV(uv) {
    const px = uv.x * this.pixelWidth;
    const py = (1 - uv.y) * this.pixelHeight;
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  setHoverUV(uv) {
    const b = uv ? this.hitTestUV(uv) : null;
    const id = b && !b.disabled ? b.id : null;
    if (id !== this.hoverId) {
      this.hoverId = id;
      this.redraw();
      return true;
    }
    return false;
  }

  clickUV(uv) {
    const b = this.hitTestUV(uv);
    if (!b) return false;
    if (b.disabled) return false;
    if (b.onClick) b.onClick();
    return true;
  }

  redraw() {
    this.buttons.length = 0;
    const ctx = this.clear();
    if (this.drawFn) this.drawFn(ctx, this);
    this.texture.needsUpdate = true;
  }

  setVisible(v) {
    this.mesh.visible = v;
  }
}

function lighten(hex, amount) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amount);
  return `#${c.getHexString()}`;
}

// ---------------------------------------------------------------------------
//  HUD principal (au-dessus de la caisse)
// ---------------------------------------------------------------------------
export function drawHUD(panel, game) {
  const ctx = panel.clear();
  const W = panel.pixelWidth;
  const H = panel.pixelHeight;

  roundRect(ctx, 0, 0, W, H, 26);
  ctx.fillStyle = 'rgba(6,12,22,0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(95,184,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // bloc argent
  panel.text('CAISSE', 34, 46, { size: 22, color: UI.muted });
  panel.text(money(game.money), 34, 108, {
    size: 66,
    color: game.money < 0 ? UI.red : UI.green,
  });
  panel.text(`Loyer : ${money(TUNING.rent)} / jour`, 34, 168, {
    size: 20,
    color: UI.muted,
    bold: false,
  });

  // séparateur
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(372, 28, 2, H - 56);

  // jour + horloge
  panel.text(`JOUR ${game.day}`, 410, 48, { size: 26, color: UI.blue });
  panel.text(game.clockString(), 410, 112, { size: 58, color: UI.text });
  panel.text('09:00 → 19:00', 410, 170, { size: 20, color: UI.muted, bold: false });

  // badge ouvert / fermé
  const open = game.isOpen;
  const badgeW = 220;
  roundRect(ctx, 610, 58, badgeW, 84, 18);
  ctx.fillStyle = open ? 'rgba(57,230,160,0.16)' : 'rgba(255,93,108,0.14)';
  ctx.fill();
  ctx.strokeStyle = open ? UI.green : UI.red;
  ctx.lineWidth = 3;
  ctx.stroke();
  panel.text(open ? '● OUVERT' : '● FERMÉ', 610 + badgeW / 2, 101, {
    size: 34,
    color: open ? UI.green : UI.red,
    align: 'center',
  });

  // stats
  panel.text('CLIENTS SERVIS', 872, 46, { size: 20, color: UI.muted });
  panel.text(String(game.stats.served), 872, 100, { size: 52, color: UI.text });
  panel.text('EN FILE', 872, 142, { size: 20, color: UI.muted });
  panel.text(String(game.queueCount()), 872, 186, { size: 38, color: UI.amber });

  panel.text('VOLS', 990, 46, { size: 20, color: UI.muted });
  panel.text(String(game.stats.thievesCaught), 990, 100, { size: 52, color: UI.text });
  panel.text('ATTRAPÉS', 990, 142, { size: 18, color: UI.muted, bold: false });

  // alerte voleur
  if (game.activeThieves() > 0) {
    const flash = 0.55 + Math.sin(performance.now() * 0.012) * 0.45;
    roundRect(ctx, 34, 196, W - 68, 44, 12);
    ctx.fillStyle = `rgba(255,93,108,${0.18 + flash * 0.3})`;
    ctx.fill();
    ctx.strokeStyle = UI.red;
    ctx.lineWidth = 2;
    ctx.stroke();
    panel.text(
      `⚠  VOL EN COURS — ATTRAPEZ LE VOLEUR ! (${game.activeThieves()})`,
      W / 2,
      218,
      { size: 25, color: '#ffd7db', align: 'center' },
    );
  } else if (game.toast && game.toast.until > performance.now()) {
    roundRect(ctx, 34, 196, W - 68, 44, 12);
    ctx.fillStyle = 'rgba(95,184,255,0.12)';
    ctx.fill();
    panel.text(game.toast.text, W / 2, 218, {
      size: 24,
      color: game.toast.color || UI.text,
      align: 'center',
    });
  }
}

// ---------------------------------------------------------------------------
//  Terminal de commandes
// ---------------------------------------------------------------------------
export function drawTerminal(panel, game) {
  const ctx = panel.clear();
  const W = panel.pixelWidth;
  const H = panel.pixelHeight;

  ctx.fillStyle = UI.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(95,184,255,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  // entête
  ctx.fillStyle = UI.panel;
  ctx.fillRect(4, 4, W - 8, 92);
  panel.text('TERMINAL DU PATRON', 26, 50, { size: 34, color: UI.text });
  panel.text(money(game.money), W - 26, 50, {
    size: 34,
    color: game.money < 0 ? UI.red : UI.green,
    align: 'right',
  });

  // commandes produits OU récapitulatif de fin de journée
  if (game.daySummary) {
    ctx.fillStyle = UI.panel;
    roundRect(ctx, 24, 148, 640, 520, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(57,230,160,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    panel.text('JOURNÉE TERMINÉE', 48, 210, { size: 42, color: UI.green });
    panel.text(`Jour ${game.day} · 19:00`, 48, 252, {
      size: 23,
      color: UI.muted,
      bold: false,
    });

    const rows = [
      ['Recettes', money(game.daySummary.revenue)],
      ['Articles vendus', `${game.daySummary.sold}`],
      ['Voleurs attrapés', `${game.daySummary.caught}`],
      ['Vols subis', `${game.daySummary.stolen}`],
      ['Loyer à payer', money(TUNING.rent)],
    ];
    rows.forEach(([label, value], i) => {
      const y = 330 + i * 54;
      panel.text(label, 48, y, { size: 25, color: UI.muted, bold: false });
      panel.text(value, 636, y, { size: 27, color: UI.text, align: 'right' });
    });

    panel.text('Fermez le magasin, attendez les clients,', 48, 618, {
      size: 20,
      color: UI.muted,
      bold: false,
    });
    panel.text('puis utilisez JOUR SUIVANT →', 48, 646, {
      size: 20,
      color: UI.muted,
      bold: false,
    });
  } else {
    panel.text('COMMANDER DES PRODUITS (caisse de 6)', 26, 126, {
      size: 24,
      color: UI.muted,
    });

    const startX = 24;
    const startY = 148;
    const bw = 306;
    const bh = 150;
    const gap = 16;
    PRODUCTS.forEach((p, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = startX + col * (bw + gap);
      const y = startY + row * (bh + 12);
      const pending = game.pendingOrdersFor(p.id);
      const stock = game.shelfStock(p.id);
      const disabled = game.money < p.cost * TUNING.orderSize;
      panel.button({
        id: `order-${p.id}`,
        x,
        y,
        w: bw,
        h: bh,
        label: `${p.name}  ·  ${money(p.cost * TUNING.orderSize)}`,
        sub: `Rayon : ${stock}   ·   En route : ${pending}`,
        color: p.dark,
        textColor: '#ffffff',
        disabled,
        onClick: () => game.orderProduct(p.id),
        fontSize: 30,
      });
    });
  }

  // colonne de droite
  const rx = 690;
  panel.text('GESTION', rx, 126, { size: 24, color: UI.muted });

  const owned = game.shelves.filter((s) => s.owned).length;
  panel.button({
    id: 'buy-shelf',
    x: rx,
    y: 148,
    w: W - rx - 24,
    h: 120,
    label: '＋ ÉTAGÈRE',
    sub: `${owned} / ${game.shelves.length} installées · ${money(TUNING.shelfCost)}`,
    color: '#244a3b',
    disabled: game.money < TUNING.shelfCost || owned >= game.shelves.length,
    onClick: () => game.buyShelf(),
    fontSize: 30,
  });

  panel.button({
    id: 'toggle-sign',
    x: rx,
    y: 282,
    w: W - rx - 24,
    h: 104,
    label: game.isOpen ? 'TOURNER → FERMER' : 'TOURNER → OUVRIR',
    sub: 'Ou utilisez le panneau à l’entrée',
    color: game.isOpen ? '#4a2430' : '#1f4a35',
    onClick: () => game.toggleSign(),
    fontSize: 25,
  });

  const dayOver = game.canNextDay();
  panel.button({
    id: 'next-day',
    x: rx,
    y: 400,
    w: W - rx - 24,
    h: 104,
    label: 'JOUR SUIVANT',
    sub: dayOver ? `Loyer à payer : ${money(TUNING.rent)}` : 'Fermez le magasin d’abord',
    color: '#2b3f6b',
    disabled: !dayOver,
    onClick: () => game.nextDay(),
    fontSize: 28,
  });

  // infos livraison / résumé
  ctx.fillStyle = UI.panel;
  roundRect(ctx, rx, 520, W - rx - 24, 168, 14);
  ctx.fill();
  panel.text('LIVRAISONS', rx + 18, 548, { size: 20, color: UI.muted });
  const pending = game.orders.length;
  panel.text(
    pending > 0 ? `${pending} caisse(s) en route` : 'Aucune livraison en route',
    rx + 18,
    584,
    { size: 24, color: pending ? UI.amber : UI.text },
  );
  panel.text('Déposez les caisses', rx + 18, 622, {
    size: 20,
    color: UI.muted,
    bold: false,
  });
  panel.text('sur les étagères.', rx + 18, 650, {
    size: 20,
    color: UI.muted,
    bold: false,
  });
  panel.text('Touchez avec la caisse.', rx + 18, 678, {
    size: 18,
    color: '#6e7f99',
    bold: false,
  });
}

// ---------------------------------------------------------------------------
//  Étiquette de prix sur une étagère
// ---------------------------------------------------------------------------
export function drawShelfTag(panel, shelf) {
  const ctx = panel.clear();
  const W = panel.pixelWidth;
  const H = panel.pixelHeight;

  roundRect(ctx, 0, 0, W, H, 18);
  ctx.fillStyle = 'rgba(8,14,24,0.95)';
  ctx.fill();
  ctx.strokeStyle = shelf.product ? shelf.product.color : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 4;
  ctx.stroke();

  if (!shelf.product) {
    panel.text('ÉTAGÈRE VIDE', W / 2, 52, {
      size: 30,
      color: UI.muted,
      align: 'center',
    });
    panel.text('Portez une caisse ici', W / 2, 92, {
      size: 19,
      color: '#6e7f99',
      align: 'center',
      bold: false,
    });
    return;
  }

  panel.text(shelf.product.name.toUpperCase(), 22, 38, {
    size: 26,
    color: shelf.product.color,
  });
  panel.text(money(shelf.price), 22, 96, { size: 52, color: UI.text });
  panel.text(`Stock ${shelf.stock}/${shelf.capacity}`, 22, 146, {
    size: 19,
    color: UI.muted,
    bold: false,
  });

  panel.button({
    id: `minus-${shelf.id}`,
    x: W - 150,
    y: 104,
    w: 58,
    h: 52,
    label: '−',
    color: '#3a2230',
    textColor: UI.red,
    fontSize: 34,
    onClick: () => shelf.adjustPrice(-0.5),
  });
  panel.button({
    id: `plus-${shelf.id}`,
    x: W - 84,
    y: 104,
    w: 58,
    h: 52,
    label: '＋',
    color: '#1f3f33',
    textColor: UI.green,
    fontSize: 34,
    onClick: () => shelf.adjustPrice(0.5),
  });
}

// ---------------------------------------------------------------------------
//  Caisse enregistreuse
// ---------------------------------------------------------------------------
export function drawRegister(panel, game) {
  const ctx = panel.clear();
  const W = panel.pixelWidth;
  const H = panel.pixelHeight;

  roundRect(ctx, 0, 0, W, H, 16);
  ctx.fillStyle = 'rgba(6,12,20,0.96)';
  ctx.fill();
  ctx.strokeStyle = game.sale.total > 0 ? UI.green : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  panel.text('CAISSE', 18, 26, { size: 20, color: UI.muted });
  panel.text(money(game.sale.total), 18, 70, {
    size: 46,
    color: game.sale.total > 0 ? UI.green : UI.muted,
  });
  panel.text(
    game.sale.customer
      ? `${game.sale.scanned} / ${game.sale.items.length} article(s) scanné(s)`
      : 'En attente d’un client',
    18,
    108,
    { size: 18, color: UI.muted, bold: false },
  );

  const ready = game.sale.customer && game.sale.ready;
  panel.button({
    id: 'charge',
    x: 18,
    y: 126,
    w: W - 36,
    h: 62,
    label: 'ENCAISSER',
    color: ready ? '#1c6f4c' : '#1a2334',
    textColor: ready ? '#ffffff' : '#5d6c82',
    disabled: !ready,
    onClick: () => game.completeSale(),
    fontSize: 26,
    align: 'center',
  });
}

// ---------------------------------------------------------------------------
//  Panneau d'aide
// ---------------------------------------------------------------------------
export function drawHelp(panel) {
  const ctx = panel.clear();
  const W = panel.pixelWidth;
  const H = panel.pixelHeight;
  ctx.fillStyle = '#fdf8ec';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, W, 76);
  panel.text('BIENVENUE !', W / 2, 40, {
    size: 38,
    color: '#ffffff',
    align: 'center',
  });

  const lines = [
    ['1. TOURNEZ LE PANNEAU', 'à l’entrée pour ouvrir le magasin.', '#0f766e'],
    ['2. COMMANDEZ', 'des produits sur le terminal à droite.', '#1d4ed8'],
    ['3. PORTEZ LES CAISSES', 'sur les étagères (poignée + gâchette).', '#b45309'],
    ['4. SCANNEZ', 'les articles des clients, puis encaissez.', '#7c3aed'],
    ['5. ATTRAPEZ LES VOLEURS', 'avec la gâchette, près d’eux !', '#be123c'],
  ];
  let y = 120;
  for (const [title, sub, color] of lines) {
    panel.text(title, 34, y, { size: 27, color });
    panel.text(sub, 34, y + 30, { size: 20, color: '#3f3f46', bold: false });
    y += 74;
  }
  panel.text('Gâchette = interagir / frapper · Poignée = attraper', 34, H - 28, {
    size: 19,
    color: '#52525b',
    bold: false,
  });
}

export function drawSummary(panel, game) {
  // utilisé plus tard si besoin
}
