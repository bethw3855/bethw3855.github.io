// lab.js — контроллер секции lab: canvas, инерция вращения, переключатель форм.
import { createLab } from './ascii3d.js?v=4';

const COLORS = ['#ededed', '#a1a1a1', '#666666', '#3a3a3a', '#222222'];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SYMBOL_SLOWDOWN = 1.15; // все ASCII-анимации на 15% медленнее
const SYMBOL_TIME_SCALE = 1 / SYMBOL_SLOWDOWN;
const symbolTime = (ms) => (ms / 1000) * SYMBOL_TIME_SCALE;

const stage = document.querySelector('.lab-stage');
const canvas = document.getElementById('lab-canvas');
const ctx = canvas.getContext('2d');

let lab = null;
let cols = 0;
let rows = 0;
let cw = 8;
let ch = 16;
let W = 0;
let H = 0;

let shape = 'torus';
let yaw = 0.6;
let pitch = -0.35;
let velYaw = 0;
let velPitch = 0;
let dragging = false;
let lastX = 0;
let lastY = 0;
let lastInteract = 0;
let lastFrame = 0;
let inView = false;
let needsPaint = true;

function resize() {
  W = Math.max(1, canvas.clientWidth);
  H = Math.max(1, canvas.clientHeight);
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const fs = W < 700 ? 11 : 13;
  ctx.font = `${fs}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
  cw = ctx.measureText('M').width;
  ch = Math.round(fs * 1.3);
  cols = Math.max(30, Math.floor(W / cw));
  rows = Math.max(18, Math.floor(H / ch));

  lab = createLab(cols, rows, cw, ch);
  needsPaint = true;
  paint();
}

function paint() {
  if (!lab) return;
  const { chars, keys } = lab.draw(shape, symbolTime(performance.now()), yaw, pitch);
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'top';
  for (let y = 0; y < rows; y++) {
    let start = -1;
    let startKey = -1;
    const base = y * cols;
    for (let x = 0; x <= cols; x++) {
      const k = x < cols ? keys[base + x] : -1;
      if (k !== startKey) {
        if (startKey >= 0 && x > start) {
          ctx.fillStyle = COLORS[startKey];
          ctx.fillText(chars.slice(base + start, base + x).join(''), start * cw, y * ch);
        }
        start = x;
        startKey = k;
      }
    }
  }
  needsPaint = false;
}

function tick(now) {
  if (!inView) return;
  if (now - lastFrame < 33) return; // ~30 fps
  lastFrame = now;

  if (!dragging) {
    yaw += velYaw;
    pitch += velPitch;
    velYaw *= 0.93;
    velPitch *= 0.93;
    if (Math.abs(velYaw) < 0.0015) velYaw = 0;
    if (Math.abs(velPitch) < 0.0015) velPitch = 0;
    // медленное авто-вращение, когда никто не трогает
    if (!velYaw && now - lastInteract > 2200) yaw += 0.0055 * SYMBOL_TIME_SCALE;
  }
  pitch = Math.max(-1.2, Math.min(1.2, pitch));
  if (needsPaint || !reduce) paint();
}

function loop(now) {
  requestAnimationFrame(loop);
  tick(now);
}

// ── вращение мышью/пальцем ────────────────────────────────
canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  velYaw = 0;
  velPitch = 0;
  lastX = e.clientX;
  lastY = e.clientY;
  lastInteract = performance.now();
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  yaw -= dx * 0.012; // без инверсии: тянешь вправо — модель поворачивается вправо
  pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * 0.008));
  velYaw = -dx * 0.012;
  velPitch = -dy * 0.008;
  lastInteract = performance.now();
  if (reduce) paint(); // без цикла — рисуем по движению
});

const endDrag = () => {
  dragging = false;
  lastInteract = performance.now();
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// ── переключатель форм ────────────────────────────────────
const chips = document.querySelectorAll('.lab-chip');
chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    shape = chip.dataset.shape;
    chips.forEach((c) => {
      const on = c === chip;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    lastInteract = performance.now();
    needsPaint = true;
    paint();
  });
});

// ── видимость секции ──────────────────────────────────────
new IntersectionObserver(
  ([e]) => {
    inView = e.isIntersecting;
    if (inView) {
      needsPaint = true;
      paint();
    }
  },
  { threshold: 0.05 }
).observe(stage);

// ── boot ──────────────────────────────────────────────────
resize();
new ResizeObserver(() => resize()).observe(stage);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
if (!reduce) {
  requestAnimationFrame(loop);
  setInterval(() => tick(performance.now()), 50); // страховка, если rAF молчит
}
