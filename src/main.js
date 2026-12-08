import * as THREE from 'three';
import { Game } from './game.js';
import { Player } from './player.js';
import { AudioManager } from './audio.js';
import { money } from './textures.js';
import { TUNING } from './config.js';

// ---------------------------------------------------------------------------
//  Rendu / scène
// ---------------------------------------------------------------------------
const container = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.05,
  220,
);

const audio = new AudioManager();
const game = new Game({ scene, camera, renderer, audio });
const player = new Player({ renderer, camera, scene, game, audio });
game.player = player;
game.start();

// petits réglages de test : ?fast
if (new URLSearchParams(location.search).has('fast')) {
  TUNING.daySeconds = 70;
  TUNING.deliveryTime = 2;
  TUNING.spawnMin = 3;
  TUNING.spawnMax = 5;
}

// ---------------------------------------------------------------------------
//  Interface HTML
// ---------------------------------------------------------------------------
const overlay = document.getElementById('overlay');
const playBtn = document.getElementById('play');
const vrBtn = document.getElementById('vr');
const pauseHint = document.getElementById('pause-hint');
const hudMoney = document.getElementById('hud-money');
const hudDay = document.getElementById('hud-day');
const hudClock = document.getElementById('hud-clock');
const hudOpen = document.getElementById('hud-open');
const hudQueue = document.getElementById('hud-queue');
const hudThieves = document.getElementById('hud-thieves');
const toastEl = document.getElementById('toast');
const note = document.querySelector('.note');

let hudAccumulator = 0;
let lastToastText = '';

function updateHTMLHUD() {
  if (!hudMoney) return;
  hudMoney.textContent = money(game.money);
  hudMoney.classList.toggle('negative', game.money < 0);
  hudDay.textContent = `JOUR ${game.day}`;
  hudClock.textContent = game.clockString();
  hudOpen.textContent = game.isOpen ? 'OUVERT' : 'FERMÉ';
  hudOpen.classList.toggle('open', game.isOpen);
  hudOpen.classList.toggle('closed', !game.isOpen);
  hudQueue.textContent = `File : ${game.queueCount()}`;
  const thieves = game.activeThieves();
  hudThieves.textContent = thieves > 0 ? `⚠ ${thieves} VOLEUR${thieves > 1 ? 'S' : ''}` : '';

  // message contextuel (mêmes toasts que le HUD 3D)
  if (toastEl) {
    const active =
      game.toast && game.toast.until > performance.now() ? game.toast : null;
    const text = active ? active.text : '';
    if (text !== lastToastText) {
      lastToastText = text;
      toastEl.textContent = text;
      if (active) toastEl.style.color = active.color;
      toastEl.classList.toggle('show', !!active);
    }
  }
}

// ---------------------------------------------------------------------------
//  Démarrage PC
// ---------------------------------------------------------------------------
playBtn.addEventListener('click', () => {
  overlay.classList.add('hidden');
  pauseHint.classList.remove('show');
  player.startDesktop();
});

renderer.domElement.addEventListener('click', () => {
  if (!player.enabled || player.isXR) return;
  if (!player.pointerLocked) player.requestLock();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    audio.init();
    audio.setMuted(!audio.muted);
    game.showToast(audio.muted ? 'Son coupé.' : 'Son activé.', '#9fe7ff', 1800);
  }
});

// ---------------------------------------------------------------------------
//  VR / WebXR (Quest + PC VR)
// ---------------------------------------------------------------------------
async function checkVRSupport() {
  if (!navigator.xr) {
    markVRUnsupported('WebXR non disponible dans ce navigateur.');
    return;
  }
  try {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (supported) vrBtn.classList.remove('unsupported');
    else markVRUnsupported('Aucun casque VR détecté.');
  } catch (e) {
    markVRUnsupported('Impossible de vérifier la VR.');
  }
}

function markVRUnsupported(reason) {
  vrBtn.classList.add('unsupported');
  vrBtn.title =
    reason +
    ' Connectez un casque (Rift S, Quest…) et un runtime OpenXR, puis rechargez la page.';
}

function showVRNote(text) {
  note.textContent = text;
  note.style.color = '#ff8a94';
}

async function enterVR() {
  if (!navigator.xr) {
    showVRNote(
      "WebXR n'est pas disponible ici. Ouvrez le jeu dans Chrome ou Edge récent, avec un casque connecté, en HTTPS ou sur localhost.",
    );
    return;
  }
  // profite du geste utilisateur pour débloquer l'audio
  audio.init();
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor'],
    });
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    renderer.xr.setFoveation(1);
    overlay.classList.add('hidden');
    pauseHint.classList.remove('show');
  } catch (err) {
    console.warn(err);
    showVRNote(
      `Impossible de démarrer la VR : ${err.message || err}. Vérifiez que le casque est connecté et que la page est servie en HTTPS ou sur localhost.`,
    );
  }
}

vrBtn.addEventListener('click', enterVR);
checkVRSupport();

renderer.xr.addEventListener('sessionstart', () => {
  player.enterXR();
  overlay.classList.add('hidden');
  pauseHint.classList.remove('show');
});

renderer.xr.addEventListener('sessionend', () => {
  player.exitXR();
  overlay.classList.remove('hidden');
  playBtn.textContent = 'REPRENDRE';
  pauseHint.classList.remove('show');
});

// ---------------------------------------------------------------------------
//  Boucle de jeu
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  game.update(dt);
  renderer.render(scene, camera);

  hudAccumulator += dt;
  if (hudAccumulator > 0.15) {
    hudAccumulator = 0;
    updateHTMLHUD();
  }
});

updateHTMLHUD();

// ---------------------------------------------------------------------------
//  Redimensionnement
// ---------------------------------------------------------------------------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// debug / test
window.game = game;
window.player = player;
window.audio = audio;
