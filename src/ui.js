import * as THREE from 'three';
import {
  makeCanvas,
  canvasTexture,
  roundRect,
  money,
} from './textures.js';
import { PRODUCTS, TUNING, FURNITURE_CATALOG } from './config.js';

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

  // catalogue de construction, commandes produits ou récapitulatif
  if (game.buildMode) {
    drawBuildCatalog(panel, game);
  } else if (game.daySummary) {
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
  if (game.buildMode) {
    drawBuildPanel(panel, game, rx, W, H);
    return;
  }
  panel.text('GESTION', rx, 126, { size: 24, color: UI.muted });

  const owned = game.shelves.filter((s) => s.owned).length + game.furniture.length;
  const cheapest = Math.min(...FURNITURE_CATALOG.map((item) => item.price));
  panel.button({
    id: 'build-mode',
    x: rx,
    y: 148,
    w: W - rx - 24,
    h: 120,
    label: '＋ CONSTRUCTION',
    sub: `${owned} meubles · dès ${money(cheapest)}`,
    color: '#244a3b',
    onClick: () => game.toggleBuildMode(),
    fontSize: 27,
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
  let nextDayHint;
  if (dayOver) nextDayHint = `Loyer à payer : ${money(TUNING.rent)}`;
  else if (game.isOpen) nextDayHint = 'Fermez le magasin d’abord';
  else if (game.customers.count > 0)
    nextDayHint = `Attente des clients (${game.customers.count})`;
  else if (game.sale.customer) nextDayHint = 'Terminez la vente en cours';
  else nextDayHint = 'Attendez la fin de la journée';
  panel.button({
    id: 'next-day',
    x: rx,
    y: 400,
    w: W - rx - 24,
    h: 104,
    label: 'JOUR SUIVANT',
    sub: nextDayHint,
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
//  Catalogue et colonne "construction" du terminal
// ---------------------------------------------------------------------------
function drawBuildCatalog(panel, game) {
  panel.text('CATALOGUE — CLIQUEZ POUR CHOISIR', 26, 126, {
    size: 24,
    color: UI.muted,
  });

  const startX = 24;
  const startY = 148;
  const cols = 3;
  const gap = 10;
  const cellW = 202;
  const cellH = 142;

  FURNITURE_CATALOG.forEach((item, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (cellW + gap);
    const y = startY + row * (cellH + gap);
    const selected = game.buildItem?.id === item.id;
    const isShelf = item.kind === 'shelf';
    panel.button({
      id: `catalog-${item.id}`,
      x,
      y,
      w: cellW,
      h: cellH,
      label: item.name,
      sub: `${money(item.price)} · ${isShelf ? `${item.capacity} pl.` : item.description}`,
      color: selected ? '#2b4a68' : isShelf ? '#1e3a30' : '#2c2740',
      textColor: selected ? '#ffffff' : UI.text,
      fontSize: isShelf ? 18 : 16,
      onClick: () => game.selectBuildItem(item.id),
    });
    if (selected) {
      roundRect(panel.ctx, x - 3, y - 3, cellW + 6, cellH + 6, 14);
      panel.ctx.strokeStyle = UI.amber;
      panel.ctx.lineWidth = 3;
      panel.ctx.stroke();
    }
  });

  panel.text(
    'Les gondoles se réapprovisionnent ; les décors se placent librement.',
    26,
    630,
    { size: 17, color: '#6e7f99', bold: false },
  );
}

function drawBuildPanel(panel, game, rx, W, H) {
  const width = W - rx - 24;
  const item = game.buildItem || FURNITURE_CATALOG[0];
  panel.text('CONSTRUCTION', rx, 126, { size: 26, color: UI.amber });

  roundRect(panel.ctx, rx, 146, width, 128, 14);
  panel.ctx.fillStyle = 'rgba(255,191,77,0.10)';
  panel.ctx.fill();
  panel.ctx.strokeStyle = 'rgba(255,191,77,0.35)';
  panel.ctx.lineWidth = 2;
  panel.ctx.stroke();
  panel.text(item.name, rx + 16, 176, { size: 22, color: UI.text });
  panel.text(
    `${money(item.price)} · ${item.kind === 'shelf' ? `${item.capacity} emplacements` : item.description}`,
    rx + 16,
    204,
    { size: 18, color: UI.muted, bold: false },
  );
  if (game.buildDelete) {
    panel.text(
      game.deleteTarget
        ? `Cible : ${game.deleteTarget.catalog.name}`
        : 'Visez un meuble à supprimer',
      rx + 16,
      232,
      { size: 17, color: game.deleteTarget ? UI.red : UI.muted, bold: false },
    );
    const refund = game.deleteTarget
      ? Math.round((game.deleteTarget.paidPrice || 0) * TUNING.shelfRefund * 100) / 100
      : 0;
    panel.text(
      refund > 0
        ? `Remboursement +${money(refund)}`
        : game.deleteTarget
          ? 'Aucun remboursement (meuble de départ)'
          : 'Remboursement : 80 % du prix payé',
      rx + 16,
      256,
      { size: 17, color: refund > 0 ? UI.green : UI.amber, bold: false },
    );
  } else {
    panel.text(
      game.movingShelf ? 'Déplacement en cours' : 'Clic dans le monde pour placer',
      rx + 16,
      232,
      { size: 17, color: game.movingShelf ? UI.amber : UI.muted, bold: false },
    );
    panel.text('Suppression : 80 % remboursé', rx + 16, 256, {
      size: 17,
      color: UI.muted,
      bold: false,
    });
  }

  panel.button({
    id: 'build-rotate',
    x: rx,
    y: 284,
    w: width,
    h: 74,
    label: '↻ TOURNER 90°',
    color: '#2b3f6b',
    textColor: '#cfe6ff',
    fontSize: 22,
    align: 'center',
    onClick: () => game.buildRotate(),
  });

  panel.button({
    id: 'build-place',
    x: rx,
    y: 366,
    w: width,
    h: 74,
    label: game.movingShelf ? 'POSER ICI' : 'PLACER ICI',
    color: game.buildDelete ? '#1a2334' : game.buildValid ? '#1c6f4c' : '#1a2334',
    textColor: game.buildValid && !game.buildDelete ? '#ffffff' : '#5d6c82',
    disabled: game.buildDelete || !game.buildValid,
    fontSize: 24,
    align: 'center',
    onClick: () => game.buildPlaceHere(),
  });

  panel.button({
    id: 'build-delete',
    x: rx,
    y: 448,
    w: width,
    h: 74,
    label: game.buildDelete ? 'QUITTER LA SUPPRESSION' : 'SUPPRIMER (80 %)',
    color: game.buildDelete ? '#7a2331' : '#3a2230',
    textColor: game.buildDelete ? '#ffffff' : UI.red,
    fontSize: 18,
    align: 'center',
    onClick: () => game.toggleBuildDelete(),
  });

  panel.button({
    id: 'build-exit',
    x: rx,
    y: 530,
    w: width,
    h: 74,
    label: game.movingShelf ? 'ANNULER LE DÉPLACEMENT' : 'QUITTER',
    color: '#3a2230',
    textColor: UI.red,
    fontSize: game.movingShelf ? 16 : 22,
    align: 'center',
    onClick: () =>
      game.movingShelf ? game.cancelMoveShelf() : game.toggleBuildMode(false),
  });

  panel.text('R : tourner · clic/gâchette : poser', rx, 634, {
    size: 16,
    color: '#6e7f99',
    bold: false,
  });
  panel.text('Visez un meuble pour le déplacer.', rx, 658, {
    size: 16,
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
    panel.text('Portez une caisse ici', W / 2, 96, {
      size: 20,
      color: '#6e7f99',
      align: 'center',
      bold: false,
    });
    panel.text('ou un produit à la main + gâchette', W / 2, 126, {
      size: 17,
      color: '#56657a',
      align: 'center',
      bold: false,
    });
    return;
  }

  if (shelf.editingPrice) {
    drawPriceEditor(panel, shelf);
    return;
  }

  panel.text(shelf.product.name.toUpperCase(), 24, 36, {
    size: 27,
    color: shelf.product.color,
  });
  panel.text(shelf.catalog.name, W - 24, 36, {
    size: 15,
    color: '#6e7f99',
    align: 'right',
  });

  const priceText = money(shelf.price);
  const priceSize = priceText.length > 16 ? 30 : priceText.length > 12 ? 38 : 52;
  panel.text(priceText, 24, 96, { size: priceSize, color: UI.text });
  panel.text(`Stock ${shelf.stock}/${shelf.capacity}`, 24, 146, {
    size: 20,
    color: UI.muted,
    bold: false,
  });

  panel.button({
    id: `price-${shelf.id}`,
    x: 24,
    y: 174,
    w: W - 48,
    h: 54,
    label: 'MODIFIER LE PRIX',
    color: '#0f3f3b',
    textColor: '#7ff0dd',
    fontSize: 23,
    align: 'center',
    onClick: () => shelf.openPriceEditor(),
  });
  panel.text('Cliquez sur un produit pour le prendre.', 24, 258, {
    size: 17,
    color: '#6e7f99',
    bold: false,
  });
  panel.text('Gâchette avec un produit : le reposer.', 24, 286, {
    size: 17,
    color: '#6e7f99',
    bold: false,
  });
  panel.text('Prix libre — les clients jugent en secret.', 24, 318, {
    size: 17,
    color: '#56657a',
    bold: false,
  });
  panel.text('Exemple : 1,46 ou 95786566,56', 24, 348, {
    size: 16,
    color: '#56657a',
    bold: false,
  });
}

function drawPriceEditor(panel, shelf) {
  const W = panel.pixelWidth;

  panel.text(`PRIX · ${shelf.product.name.toUpperCase()}`, 18, 24, {
    size: 22,
    color: shelf.product.color,
  });
  panel.button({
    id: `cancel-${shelf.id}`,
    x: W - 122,
    y: 8,
    w: 104,
    h: 34,
    label: 'ANNULER',
    color: '#3a2230',
    textColor: UI.red,
    fontSize: 17,
    align: 'center',
    onClick: () => shelf.closePriceEditor(false),
  });

  const shown = shelf.priceBuffer.length ? shelf.priceBuffer : '0';
  roundRect(panel.ctx, 16, 46, W - 32, 58, 10);
  panel.ctx.fillStyle = 'rgba(0,0,0,0.45)';
  panel.ctx.fill();
  panel.ctx.strokeStyle = shelf.priceError ? UI.red : 'rgba(95,184,255,0.5)';
  panel.ctx.lineWidth = 2;
  panel.ctx.stroke();
  const shownSize = shown.length > 16 ? 26 : shown.length > 11 ? 34 : 42;
  panel.text(`$${shown}`, 28, 76, { size: shownSize, color: UI.text });

  if (shelf.priceError) {
    panel.text(shelf.priceError, 20, 122, { size: 16, color: UI.red });
  }

  const keys = [
    ['7', '8', '9', 'back'],
    ['4', '5', '6', 'clear'],
    ['1', '2', '3', ','],
  ];
  const bw = 112;
  const bh = 46;
  const gap = 8;
  const startX = 16;
  const startY = 132;

  keys.forEach((row, r) => {
    row.forEach((key, c) => {
      const label = key === 'back' ? '⌫' : key === 'clear' ? 'C' : key;
      panel.button({
        id: `key-${shelf.id}-${key}`,
        x: startX + c * (bw + gap),
        y: startY + r * (bh + gap),
        w: bw,
        h: bh,
        label,
        color: key === 'back' || key === 'clear' ? '#3a2230' : '#1a2334',
        textColor: key === 'back' || key === 'clear' ? UI.red : UI.text,
        fontSize: 28,
        align: 'center',
        onClick: () => shelf.pressPriceKey(key),
      });
    });
  });

  const rowY = startY + 3 * (bh + gap);
  panel.button({
    id: `key-${shelf.id}-0`,
    x: startX,
    y: rowY,
    w: 168,
    h: bh,
    label: '0',
    color: '#1a2334',
    textColor: UI.text,
    fontSize: 28,
    align: 'center',
    onClick: () => shelf.pressPriceKey('0'),
  });
  panel.button({
    id: `save-${shelf.id}`,
    x: startX + 176,
    y: rowY,
    w: 140,
    h: bh,
    label: 'VALIDER',
    color: '#1c6f4c',
    textColor: '#ffffff',
    fontSize: 20,
    align: 'center',
    onClick: () => shelf.closePriceEditor(true),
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

  panel.text('CAISSE', 18, 24, { size: 20, color: UI.muted });
  panel.text(money(game.sale.total), 18, 68, {
    size: 42,
    color: game.sale.total > 0 ? UI.green : UI.muted,
  });

  const payment = game.sale.payment;
  const ready = game.sale.customer && game.sale.ready;

  let status = 'En attente d’un client';
  if (game.sale.customer) {
    status = `${game.sale.scanned} / ${game.sale.items.length} article(s) scanné(s)`;
  }
  if (payment) {
    status = payment.mode === 'card' ? 'Paiement carte en cours' : payment.mode === 'cash' ? 'Paiement espèces en cours' : 'Choisissez le paiement';
  }
  panel.text(status, 18, 108, { size: 16, color: UI.muted, bold: false });

  if (payment) {
    panel.button({
      id: 'close-payment',
      x: 18,
      y: 128,
      w: W - 36,
      h: 68,
      label: 'FERMER',
      color: '#3a2230',
      textColor: UI.red,
      onClick: () => game.closePayment(),
      fontSize: 24,
      align: 'center',
    });
  } else {
    panel.button({
      id: 'charge',
      x: 18,
      y: 128,
      w: W - 36,
      h: 68,
      label: ready ? 'PAYER' : 'SCANNEZ',
      color: ready ? '#1c6f4c' : '#1a2334',
      textColor: ready ? '#ffffff' : '#5d6c82',
      disabled: !ready,
      onClick: () => game.openPayment(),
      fontSize: 24,
      align: 'center',
    });
  }
}

// ---------------------------------------------------------------------------
//  Terminal de paiement (carte / espèces)
// ---------------------------------------------------------------------------
export function drawPayment(panel, game) {
  const ctx = panel.clear();
  const W = panel.pixelWidth;
  const H = panel.pixelHeight;
  const sale = game.sale;
  const payment = sale.payment;

  roundRect(ctx, 0, 0, W, H, 22);
  ctx.fillStyle = 'rgba(6,12,22,0.98)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(95,184,255,0.45)';
  ctx.lineWidth = 4;
  ctx.stroke();

  panel.text('PAIEMENT', 34, 46, { size: 34, color: UI.text });
  panel.text(money(sale.total), W - 34, 46, {
    size: 40,
    color: UI.green,
    align: 'right',
  });
  panel.text(`${sale.scanned} article(s) · ${sale.customer ? sale.customer.items.length : 0} au panier`, 34, 84, {
    size: 19,
    color: UI.muted,
    bold: false,
  });

  if (!payment) return;

  if (!payment.mode) {
    panel.text('COMMENT LE CLIENT PAIE-T-IL ?', 34, 132, {
      size: 23,
      color: UI.muted,
    });
    panel.button({
      id: 'pay-card',
      x: 34,
      y: 164,
      w: 408,
      h: 236,
      label: 'CARTE BLEUE',
      sub: 'Saisir le montant exact',
      color: '#123c5a',
      textColor: '#9fe7ff',
      fontSize: 42,
      align: 'center',
      onClick: () => game.setPaymentMode('card'),
    });
    panel.button({
      id: 'pay-cash',
      x: 472,
      y: 164,
      w: 414,
      h: 236,
      label: 'ESPÈCES',
      sub: 'Billets et pièces',
      color: '#3b2f16',
      textColor: '#ffd27d',
      fontSize: 42,
      align: 'center',
      onClick: () => game.setPaymentMode('cash'),
    });
    panel.button({
      id: 'pay-cancel',
      x: 34,
      y: 430,
      w: W - 68,
      h: 70,
      label: 'ANNULER',
      color: '#3a2230',
      textColor: UI.red,
      fontSize: 26,
      align: 'center',
      onClick: () => game.closePayment(),
    });
    return;
  }

  panel.button({
    id: 'pay-back',
    x: W - 190,
    y: 100,
    w: 156,
    h: 46,
    label: '← RETOUR',
    color: '#1a2334',
    textColor: UI.muted,
    fontSize: 18,
    align: 'center',
    onClick: () => game.setPaymentMode(null),
  });

  if (payment.mode === 'card') {
    drawCardPayment(panel, game, payment);
  } else {
    drawCashPayment(panel, game, payment);
  }
}

function drawCardPayment(panel, game, payment) {
  const W = panel.pixelWidth;
  panel.text('MONTANT À DÉBITER', 34, 154, { size: 19, color: UI.muted });
  roundRect(panel.ctx, 34, 166, W - 68, 66, 12);
  panel.ctx.fillStyle = 'rgba(0,0,0,0.45)';
  panel.ctx.fill();
  panel.ctx.strokeStyle = payment.error ? UI.red : 'rgba(95,184,255,0.6)';
  panel.ctx.lineWidth = 2;
  panel.ctx.stroke();
  const shown = payment.input.length ? payment.input : '0';
  const size = shown.length > 14 ? 30 : 42;
  panel.text(`$${shown}`, 52, 201, { size, color: UI.text });

  if (payment.message) {
    panel.text(payment.message, 34, 256, {
      size: 18,
      color: payment.error ? UI.red : UI.green,
    });
  }

  const keys = [
    ['7', '8', '9', 'back'],
    ['4', '5', '6', 'clear'],
    ['1', '2', '3', ','],
  ];
  const bw = 196;
  const bh = 58;
  const gap = 12;
  const startX = 34;
  const startY = 272;
  keys.forEach((row, r) => {
    row.forEach((key, c) => {
      const label = key === 'back' ? '⌫' : key === 'clear' ? 'C' : key;
      panel.button({
        id: `card-${key}`,
        x: startX + c * (bw + gap),
        y: startY + r * (bh + gap),
        w: bw,
        h: bh,
        label,
        color: key === 'back' || key === 'clear' ? '#3a2230' : '#1a2334',
        textColor: key === 'back' || key === 'clear' ? UI.red : UI.text,
        fontSize: 28,
        align: 'center',
        onClick: () => game.paymentKey(key),
      });
    });
  });

  const rowY = startY + 3 * (bh + gap);
  panel.button({
    id: 'card-0',
    x: startX,
    y: rowY,
    w: 196,
    h: bh,
    label: '0',
    color: '#1a2334',
    textColor: UI.text,
    fontSize: 28,
    align: 'center',
    onClick: () => game.paymentKey('0'),
  });
  panel.button({
    id: 'card-validate',
    x: startX + 208,
    y: rowY,
    w: 400,
    h: bh,
    label: 'VALIDER LA CARTE',
    color: '#1c6f4c',
    textColor: '#ffffff',
    fontSize: 22,
    align: 'center',
    onClick: () => game.paymentValidateCard(),
  });
}

function drawCashPayment(panel, game, payment) {
  const W = panel.pixelWidth;
  const totalCents = Math.round(game.sale.total * 100);
  const received = payment.cashCents / 100;
  const missing = Math.max(0, totalCents - payment.cashCents) / 100;
  const change = Math.max(0, payment.cashCents - totalCents) / 100;

  panel.text(`REÇU : ${money(received)}`, 34, 154, { size: 24, color: UI.text });
  panel.text(
    missing > 0.005 ? `MANQUE : ${money(missing)}` : `RENDU : ${money(change)}`,
    34,
    190,
    { size: 24, color: missing > 0.005 ? UI.amber : UI.green },
  );

  if (payment.message) {
    panel.text(payment.message, 34, 226, {
      size: 18,
      color: payment.error ? UI.red : UI.green,
    });
  }

  const bills = [
    ['10 $', 1000],
    ['5 $', 500],
    ['1 $', 100],
    ['10 c', 10],
    ['5 c', 5],
    ['1 c', 1],
  ];
  const bw = 132;
  const bh = 66;
  const gap = 10;
  bills.forEach(([label, cents], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    panel.button({
      id: `cash-${cents}`,
      x: 34 + col * (bw + gap),
      y: 252 + row * (bh + gap),
      w: bw,
      h: bh,
      label,
      color: cents >= 100 ? '#3b2f16' : '#1f2937',
      textColor: cents >= 100 ? '#ffd27d' : '#cbd5e1',
      fontSize: 24,
      align: 'center',
      onClick: () => game.paymentAddCash(cents),
    });
  });

  panel.button({
    id: 'cash-clear',
    x: 465,
    y: 252,
    w: 196,
    h: 66,
    label: 'EFFACER',
    color: '#3a2230',
    textColor: UI.red,
    fontSize: 20,
    align: 'center',
    onClick: () => {
      const p = game.sale.payment;
      if (!p) return;
      p.cashCents = 0;
      p.message = '';
      p.error = false;
      game.paymentPanel.redraw();
    },
  });
  panel.button({
    id: 'cash-exact',
    x: 671,
    y: 252,
    w: 215,
    h: 66,
    label: 'MONTANT EXACT',
    color: '#123c5a',
    textColor: '#9fe7ff',
    fontSize: 18,
    align: 'center',
    onClick: () => {
      const p = game.sale.payment;
      if (!p) return;
      p.cashCents = totalCents;
      p.message = '';
      p.error = false;
      game.paymentPanel.redraw();
    },
  });
  panel.button({
    id: 'cash-validate',
    x: 465,
    y: 332,
    w: 421,
    h: 66,
    label: 'VALIDER LES ESPÈCES',
    color: payment.cashCents >= totalCents ? '#1c6f4c' : '#1a2334',
    textColor: payment.cashCents >= totalCents ? '#ffffff' : '#5d6c82',
    disabled: payment.cashCents < totalCents,
    fontSize: 20,
    align: 'center',
    onClick: () => game.paymentValidateCash(),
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
    ['1. OUVREZ', 'tournez le panneau à l’entrée.', '#0f766e'],
    ['2. COMMANDEZ & PORTEZ', 'les caisses : poignée, puis lancez !', '#b45309'],
    ['3. PRENEZ & REPOSEZ', 'produits des rayons, remettez-les en place.', '#0f766e'],
    ['4. CONSTRUISEZ & DÉCOREZ', 'gondoles, plantes, bancs… supprimez = 80 % rendu.', '#1d4ed8'],
    ['5. ENCAISSEZ', 'carte ou espèces, avec rendu de monnaie.', '#7c3aed'],
    ['6. PORTIQUE ANTIVOL', 'il scanne les articles à la sortie.', '#be123c'],
  ];
  let y = 118;
  for (const [title, sub, color] of lines) {
    panel.text(title, 34, y, { size: 25, color });
    panel.text(sub, 34, y + 28, { size: 18, color: '#3f3f46', bold: false });
    y += 70;
  }
  panel.text('Gâchette = interagir · Poignée = porter / lancer · R = tourner', 34, H - 22, {
    size: 17,
    color: '#52525b',
    bold: false,
  });
}

export function drawSummary(panel, game) {
  // utilisé plus tard si besoin
}
