import './style.css';

/* ------------------------------------------------------------------ *
 *  Config
 * ------------------------------------------------------------------ */
// Every image dropped into src/photos/ is picked up automatically (unlimited).
const photoModules = import.meta.glob('./photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const PHOTOS = Object.keys(photoModules).sort().map((k) => photoModules[k]);
const SLIDE_TICK_MS = 1000;        // one square swaps (blur out / blur in) every tick
const VOICE_DELAY_MS = 5000;       // voice starts shortly after reveal

const BG_VOLUME_START = 0.2;      // before the voice
const BG_VOLUME_DUCKED = 0.07;     // while voice plays (10–15%)
const BG_VOLUME_AFTER = 0.15;      // soft music during final wish

const BALLOON_COLORS = [
  '#e11d2e', '#b3121f', '#ff3b4e',   // red
  '#17171b', '#2b2b31',              // black
  '#ffb3d1', '#f3c98b',              // blush pink, gold (theme er sathe milanor jonno)
];
const CONFETTI_COLORS = ['#ff7eb3', '#c58bff', '#7ec8ff', '#ffb38a', '#ffe27a', '#8fe3c0', '#ff9ec7'];

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmall = window.matchMedia('(max-width: 680px)').matches;
const MAX_BALLOONS = reduceMotion ? 5 : isSmall ? 7 : 11;
const MAX_FALLERS = reduceMotion ? 14 : isSmall ? 26 : 44;

/* ------------------------------------------------------------------ *
 *  Helpers
 * ------------------------------------------------------------------ */
const $ = (sel) => document.querySelector(sel);
const rand = (min, max) => Math.random() * (max - min) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const SVGNS = 'http://www.w3.org/2000/svg';

const els = {
  invite: $('#invite'),
  startBtn: $('#startBtn'),
  hearts: $('#hearts'),
  reveal: $('#reveal'),
  balloons: $('#fx-balloons'),
  confetti: $('#fx-confetti'),
  bg: $('#bgMusic'),
  voice: $('#voiceMsg'),
  voiceStatus: $('#voiceStatus'),
  voiceBar: $('#voiceBar'),
  voicePlayBtn: $('#voicePlayBtn'),
  wish: $('#wishCard'),
  slots: [...document.querySelectorAll('.slot')],
};

const timers = { hearts: null, balloons: null, confetti: null, slide: null };
/* ------------------------------------------------------------------ *
 *  12:00 AM lock  (change the date to the real birthday!)
 *  +06:00 = Bangladesh time. Test with  yoursite.com/?open=1
 * ------------------------------------------------------------------ */
const UNLOCK_AT = new Date('2026-12-14T00:00:00+06:00').getTime();
const BYPASS_LOCK = new URLSearchParams(location.search).has('open');
const BTN_TEXT = els.startBtn.textContent.trim();
let lockTimer = null;

function formatLeft(ms) {
  const t = Math.ceil(ms / 1000);
  const d = Math.floor(t / 86400);
  const h = String(Math.floor((t % 86400) / 3600)).padStart(2, '0');
  const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const s = String(t % 60).padStart(2, '0');
  return `${d > 0 ? d + 'd ' : ''}${h}:${m}:${s}`;
}

function tickLock() {
  const left = UNLOCK_AT - Date.now();
  if (BYPASS_LOCK || left <= 0) {
    els.startBtn.disabled = false;
    els.startBtn.textContent = BTN_TEXT;
    clearInterval(lockTimer);
    lockTimer = null;
    return;
  }
  els.startBtn.disabled = true;
  els.startBtn.textContent = `🔒 Opens in ${formatLeft(left)}`;
}
tickLock();
if (els.startBtn.disabled) lockTimer = setInterval(tickLock, 1000);

/* ------------------------------------------------------------------ *
 *  Invitation: floating hearts (limited DOM, auto-removed)
 * ------------------------------------------------------------------ */
function spawnHeart() {
  if (reduceMotion || els.hearts.childElementCount >= 14) return;
  const h = document.createElement('span');
  h.className = 'heart';
  h.textContent = pick(['💗', '💖', '✨', '💕', '🌸']);
  h.style.setProperty('--x', `${rand(2, 94)}%`);
  h.style.setProperty('--s', `${rand(14, 28)}px`);
  h.style.setProperty('--d', `${rand(7, 12)}s`);
  h.addEventListener('animationend', () => h.remove(), { once: true });
  els.hearts.appendChild(h);
}
timers.hearts = setInterval(spawnHeart, 650);
for (let i = 0; i < 5; i++) setTimeout(spawnHeart, i * 150);

/* ------------------------------------------------------------------ *
 *  Audio engine
 *  Web Audio GainNode is used for the background music because iOS
 *  Safari ignores `audio.volume`. Falls back to element.volume.
 * ------------------------------------------------------------------ */
let audioCtx = null;
let bgGain = null;
let fadeTimer = null;
let currentBgVol = BG_VOLUME_START;

function setupAudioGraph() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { els.bg.volume = BG_VOLUME_START; return; }
  try {
    audioCtx = new AC();
    const src = audioCtx.createMediaElementSource(els.bg);
    bgGain = audioCtx.createGain();
    bgGain.gain.value = BG_VOLUME_START;
    src.connect(bgGain).connect(audioCtx.destination);
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    audioCtx = null;
    bgGain = null;
    els.bg.volume = BG_VOLUME_START;
  }
}

function fadeBgTo(target, seconds = 2) {
  clearInterval(fadeTimer);
  if (bgGain && audioCtx) {
    const now = audioCtx.currentTime;
    bgGain.gain.cancelScheduledValues(now);
    bgGain.gain.setValueAtTime(bgGain.gain.value, now);
    bgGain.gain.linearRampToValueAtTime(target, now + seconds);
    currentBgVol = target;
    return;
  }
  const from = els.bg.volume;
  const steps = Math.max(1, Math.round((seconds * 1000) / 50));
  let i = 0;
  fadeTimer = setInterval(() => {
    i++;
    els.bg.volume = Math.min(1, Math.max(0, from + ((target - from) * i) / steps));
    if (i >= steps) { clearInterval(fadeTimer); currentBgVol = target; }
  }, 50);
}

function startBackgroundMusic() {
  setupAudioGraph();
  els.bg.loop = true;
  const p = els.bg.play();
  if (p && p.catch) p.catch(() => { /* music is optional; experience continues */ });
}

/* Unlock the voice element inside the click gesture (needed on iOS),
   so we can start it a moment later without another tap. */
function unlockVoice() {
  els.voice.muted = true;
  const p = els.voice.play();
  if (p && p.then) {
    p.then(() => {
      els.voice.pause();
      els.voice.currentTime = 0;
      els.voice.muted = false;
    }).catch(() => { els.voice.muted = false; });
  } else {
    els.voice.muted = false;
  }
}

/* ------------------------------------------------------------------ *
 *  Voice message + final wish
 * ------------------------------------------------------------------ */
let wishShown = false;

function showWish() {
  if (wishShown) return;
  wishShown = true;
  els.wish.classList.add('show');
  els.wish.setAttribute('aria-hidden', 'false');
  setTimeout(() => {
    els.wish.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  }, 500);
}

function startVoice() {
  els.voice.volume = 0.85;
  els.voice.muted = false;
  els.voice.currentTime = 0;
  const p = els.voice.play();
  if (p && p.catch) {
    p.catch(() => {
      // Autoplay blocked or file missing → friendly fallback
      els.voiceStatus.textContent = 'Tap below to hear my little message 💗';
      els.voicePlayBtn.hidden = false;
    });
  }
}

els.voice.addEventListener('playing', () => {
  els.voicePlayBtn.hidden = true;
  els.voiceStatus.textContent = 'Playing… 💗';
  fadeBgTo(BG_VOLUME_DUCKED, 1.8);
});

els.voice.addEventListener('timeupdate', () => {
  const d = els.voice.duration;
  if (d && isFinite(d)) els.voiceBar.style.width = `${(els.voice.currentTime / d) * 100}%`;
});

els.voice.addEventListener('ended', () => {
  els.voiceBar.style.width = '100%';
  els.voiceStatus.textContent = 'That was my message for you 💗';
  fadeBgTo(BG_VOLUME_AFTER, 3);
  showWish();
});

els.voice.addEventListener('error', () => {
  els.voiceStatus.textContent = "My voice message couldn't load, but the wish is still for you 💗";
  els.voicePlayBtn.hidden = true;
  setTimeout(showWish, 3500);
});

els.voicePlayBtn.addEventListener('click', startVoice);

/* ------------------------------------------------------------------ *
 *  Balloons: bottom → top (capped, removed when finished)
 * ------------------------------------------------------------------ */
function makeString(color) {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', 'b-string');
  svg.setAttribute('viewBox', '0 0 20 90');
  const path = document.createElementNS(SVGNS, 'path');
  path.setAttribute('d', 'M10 0 C2 14, 18 30, 10 46 S2 74, 10 90');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', color);
  path.setAttribute('stroke-width', '1.4');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('opacity', '.75');
  svg.appendChild(path);
  return svg;
}

function spawnBalloon() {
  if (els.balloons.childElementCount >= MAX_BALLOONS) return;
  const color = pick(BALLOON_COLORS);
  const size = rand(isSmall ? 44 : 56, isSmall ? 70 : 92);

  const wrap = document.createElement('div');
  wrap.className = 'balloon';
  wrap.style.setProperty('--x', `${rand(2, 92)}%`);
  wrap.style.setProperty('--dur', `${rand(11, 19)}s`);

  const sway = document.createElement('div');
  sway.className = 'b-sway';
  sway.style.setProperty('--s', `${size}px`);
  sway.style.setProperty('--c', color);
  sway.style.setProperty('--rot', `${rand(-12, 12)}deg`);
  sway.style.setProperty('--sway-dur', `${rand(2.6, 4.4)}s`);

  const body = document.createElement('div');
  body.className = 'b-body';
  const knot = document.createElement('div');
  knot.className = 'b-knot';

  sway.append(body, knot, makeString('#e6c9b8'));
  wrap.appendChild(sway);
  wrap.addEventListener('animationend', (e) => {
    if (e.target === wrap) wrap.remove();
  });
  els.balloons.appendChild(wrap);
}

/* ------------------------------------------------------------------ *
 *  Confetti, ribbons, streamers, spirals: top → bottom
 * ------------------------------------------------------------------ */
function svgEl(name, attrs) {
  const n = document.createElementNS(SVGNS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}

function makeStreamer(color) {
  const svg = svgEl('svg', { width: 26, height: 150, viewBox: '0 0 26 150' });
  svg.appendChild(svgEl('path', {
    d: 'M13 0 C1 13, 25 26, 13 39 S1 65, 13 78 S25 104, 13 117 S1 143, 13 150',
    fill: 'none', stroke: color, 'stroke-width': 5, 'stroke-linecap': 'round',
  }));
  return svg;
}

function makeSpiral(color) {
  const svg = svgEl('svg', { width: 30, height: 96, viewBox: '0 0 30 96' });
  for (let i = 0; i < 8; i++) {
    svg.appendChild(svgEl('ellipse', {
      cx: 15, cy: 8 + i * 11, rx: 12, ry: 5.5,
      fill: 'none', stroke: color, 'stroke-width': 3, opacity: 0.95,
    }));
  }
  return svg;
}

function spawnFaller(initialDelay = 0) {
  if (els.confetti.childElementCount >= MAX_FALLERS) return;

  const kind = pick(['piece', 'piece', 'piece', 'paper', 'ribbon', 'ribbon', 'streamer', 'spiral']);
  const color = pick(CONFETTI_COLORS);

  const outer = document.createElement('div');
  outer.className = 'fall';
  outer.style.setProperty('--x', `${rand(0, 97)}%`);
  outer.style.setProperty('--dur', `${rand(6.5, 12)}s`);
  outer.style.setProperty('--delay', `${initialDelay}s`);

  const swing = document.createElement('div');
  swing.className = 'swing';
  swing.style.setProperty('--sway', `${rand(10, 38)}px`);
  swing.style.setProperty('--sw-dur', `${rand(1.4, 3)}s`);
  swing.style.setProperty('--r0', `${rand(-40, 0)}deg`);
  swing.style.setProperty('--r1', `${rand(0, 40)}deg`);

  let node;
  if (kind === 'piece' || kind === 'paper') {
    node = document.createElement('div');
    node.className = `piece ${kind === 'paper' ? 'paper flip' : 'flip'}`;
    node.style.setProperty('--w', `${kind === 'paper' ? rand(6, 9) : rand(7, 10)}px`);
    node.style.setProperty('--h', `${kind === 'paper' ? rand(6, 9) : rand(12, 18)}px`);
    node.style.setProperty('--c', color);
    node.style.setProperty('--fl-dur', `${rand(1.2, 2.6)}s`);
  } else if (kind === 'ribbon') {
    node = document.createElement('div');
    node.className = 'ribbon flip';
    node.style.setProperty('--w', `${rand(5, 8)}px`);
    node.style.setProperty('--h', `${rand(70, 140)}px`);
    node.style.setProperty('--c', color);
    node.style.setProperty('--c2', pick(CONFETTI_COLORS));
    node.style.setProperty('--fl-dur', `${rand(2.2, 4)}s`);
  } else if (kind === 'streamer') {
    node = makeStreamer(color);
  } else {
    node = makeSpiral(color);
  }

  swing.appendChild(node);
  outer.appendChild(swing);
  outer.addEventListener('animationend', (e) => {
    if (e.target === outer) outer.remove();
  });
  els.confetti.appendChild(outer);
}

function startFx() {
  // initial burst
  for (let i = 0; i < (reduceMotion ? 8 : isSmall ? 18 : 30); i++) spawnFaller(rand(0, 1.8));
  for (let i = 0; i < 4; i++) setTimeout(spawnBalloon, i * 450);
  // continuous, capped
  timers.balloons = setInterval(spawnBalloon, reduceMotion ? 2600 : isSmall ? 1900 : 1400);
  timers.confetti = setInterval(() => spawnFaller(0), reduceMotion ? 900 : isSmall ? 420 : 280);
}

/* ------------------------------------------------------------------ *
 *  Photo gallery: 6 squares around the heading. A random square blurs
 *  out and a different photo from the (unlimited) pool blurs in.
 * ------------------------------------------------------------------ */
const shown = [];            // photo currently displayed in each slot
const lastShownAt = new Map();
let slotOrder = [];
let lastSlot = -1;

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildSlot(slot, index, initial) {
  const a = document.createElement('img');
  const b = document.createElement('img');
  [a, b].forEach((img) => {
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    slot.appendChild(img);
  });
  slot._imgs = [a, b];
  slot._front = 0;
  if (!initial) {
    const f = document.createElement('div');
    f.className = 'fallback';
    f.textContent = '💗';
    slot.appendChild(f);
    return;
  }
  shown[index] = initial;
  lastShownAt.set(initial, performance.now());
  a.onload = () => a.classList.add('on');
  a.src = initial;
}

function choosePhoto(slotIdx) {
  // prefer photos not on screen; among those, the one shown longest ago
  let pool = PHOTOS.filter((p) => !shown.includes(p));
  if (!pool.length) pool = PHOTOS.filter((p) => p !== shown[slotIdx]);
  if (!pool.length) return null;
  pool.sort((x, y) => (lastShownAt.get(x) || 0) - (lastShownAt.get(y) || 0));
  const top = pool.slice(0, Math.min(3, pool.length)); // a little randomness
  return top[Math.floor(Math.random() * top.length)];
}

function swapSlot(slotIdx) {
  const slot = els.slots[slotIdx];
  const src = choosePhoto(slotIdx);
  if (!slot || !src) return;
  const next = slot._imgs[1 - slot._front];
  const prev = slot._imgs[slot._front];
  next.onload = () => {
    next.onload = null;
    next.classList.remove('on');
    void next.offsetWidth;
    next.classList.add('on');   // new photo blurs in
    prev.classList.remove('on'); // old photo blurs out
    slot._front = 1 - slot._front;
    shown[slotIdx] = src;
    lastShownAt.set(src, performance.now());
  };
  next.onerror = () => { /* keep current photo if this one fails */ };
  next.src = src;
}

function tickGallery() {
  if (!slotOrder.length) {
    slotOrder = shuffle(els.slots.map((_, i) => i));
    if (slotOrder[slotOrder.length - 1] === lastSlot) slotOrder.reverse();
  }
  lastSlot = slotOrder.pop();
  swapSlot(lastSlot);
}

function startGalleryTimer() {
  clearInterval(timers.slide);
  if (PHOTOS.length > 1) timers.slide = setInterval(tickGallery, SLIDE_TICK_MS);
}

function startSlideshow() {
  const mixed = shuffle(PHOTOS);
  els.slots.forEach((slot, i) => {
    buildSlot(slot, i, mixed.length ? mixed[i % mixed.length] : null);
  });
  startGalleryTimer();
}

/* ------------------------------------------------------------------ *
 *  Start the experience (one click)
 * ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ *
 *  Heading hidden behind balloons, then they float away
 * ------------------------------------------------------------------ */
function coverHeading() {
  const hero = $('.hero');
  if (!hero) return;

  const cover = document.createElement('div');
  cover.className = 'cover';
  cover.setAttribute('aria-hidden', 'true');
  hero.appendChild(cover);

  const w = hero.offsetWidth;
  const h = hero.offsetHeight;
  const size = isSmall ? 66 : 86;
  const step = Math.max(size * 0.78, Math.sqrt((w * h) / 40));
  const cols = Math.ceil(w / step) + 1;
  const rows = Math.ceil(h / step) + 1;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * step - step / 2 + rand(-8, 8) - size / 2 + step / 2;
      const y = r * step - step / 2 + rand(-8, 8) - size / 2 + step / 2;

      const cb = document.createElement('div');
      cb.className = 'cb';
      cb.style.setProperty('--x', `${x}px`);
      cb.style.setProperty('--y', `${y}px`);
      cb.style.setProperty('--pd', `${rand(0, 0.9)}s`);

      const sway = document.createElement('div');
      sway.className = 'b-sway';
      const color = pick(BALLOON_COLORS);
      sway.style.setProperty('--s', `${size * rand(0.85, 1.1)}px`);
      sway.style.setProperty('--c', color);
      sway.style.setProperty('--rot', `${rand(-12, 12)}deg`);
      sway.style.setProperty('--sway-dur', `${rand(2.4, 4)}s`);

      const body = document.createElement('div');
      body.className = 'b-body';
      const knot = document.createElement('div');
      knot.className = 'b-knot';
      sway.append(body, knot, makeString('#e6c9b8'));
      cb.appendChild(sway);
      cover.appendChild(cb);
    }
  }

  // hold for a moment, then let them fly away and reveal the heading
  setTimeout(() => {
    hero.classList.remove('covered');
    cover.querySelectorAll('.cb').forEach((el) => {
      el.style.setProperty('--dur', `${rand(3.4, 5.2)}s`);
      el.style.setProperty('--delay', `${rand(0, 0.9)}s`);
      el.style.setProperty('--dx', `${rand(-70, 70)}px`);
      el.classList.add('go');
    });
    setTimeout(() => cover.remove(), 7000);
  }, 3400);
}
function startExperience() {
  // Audio must be kicked off synchronously inside the click.
  
  startBackgroundMusic();
  unlockVoice();

  clearInterval(timers.hearts);
  els.invite.classList.add('leaving');

  setTimeout(() => {
    els.invite.hidden = true;
    els.invite.style.display = 'none';
    els.hearts.replaceChildren();
    document.body.classList.add('revealed');
    els.reveal.classList.add('show');
    window.scrollTo(0, 0);
    coverHeading();
    startFx();
    startSlideshow();
    els.voiceStatus.textContent = 'Starting in a moment…';
    setTimeout(startVoice, VOICE_DELAY_MS);
  }, 650);
}

els.startBtn.addEventListener('click', startExperience, { once: true });

/* Pause timers when tab is hidden (saves battery, avoids pile-ups) */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearInterval(timers.balloons);
    clearInterval(timers.confetti);
    clearInterval(timers.slide);
    timers.balloons = timers.confetti = timers.slide = null;
  } else if (document.body.classList.contains('revealed')) {
    timers.balloons = setInterval(spawnBalloon, reduceMotion ? 2600 : isSmall ? 1900 : 1400);
    timers.confetti = setInterval(() => spawnFaller(0), reduceMotion ? 900 : isSmall ? 420 : 280);
    startGalleryTimer();
  }
});
