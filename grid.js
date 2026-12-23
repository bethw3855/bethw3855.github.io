// grid.js — интерактивная сетка в about: «змейка».
// Хвост держится полторы секунды, затем рассыпается на пиксели.
// Касание закрашенной клетки уничтожает всю змейку.
// Случайные яблочки запускают волну, бегущую по хвосту.

const canvas = document.getElementById('about-grid');

if (canvas) {
  const ctx = canvas.getContext('2d');
  const FADE_MS = 1500;
  const WAVE_STEP_MAX = 60;
  const WAVE_LENGTH = 280;
  const CURSOR_EASE_MS = 180;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let cell = 20;
  let hover = null;
  let pointerCell = null;
  let apple = null;
  let appleTimer = 0;
  let wave = null;
  const tail = new Map();
  let particles = [];
  let frame = 0;
  let inView = true;

  const keyOf = (col, row) => `${col},${row}`;
  const random = (min, max) => min + Math.random() * (max - min);

  function paintCell(col, row, level = 0) {
    const x = col * cell + 1;
    const y = row * cell + 1;
    const size = cell - 1;

    ctx.fillStyle = 'rgba(237, 237, 237, 0.30)';
    ctx.fillRect(x, y, size, size);

    if (level > 0) {
      const grow = level * 1.5;
      ctx.fillStyle = `rgba(255, 255, 255, ${level * 0.48})`;
      ctx.fillRect(x - grow, y - grow, size + grow * 2, size + grow * 2);
    }
  }

  function dissolve(col, row, color = '237, 237, 237') {
    const now = performance.now();
    const pieces = 4;
    const size = (cell - 1) / pieces;

    for (let y = 0; y < pieces; y += 1) {
      for (let x = 0; x < pieces; x += 1) {
        particles.push({
          x: col * cell + 1 + x * size,
          y: row * cell + 1 + y * size,
          size: Math.ceil(size),
          born: now + Math.random() * 130,
          life: 320 + Math.random() * 300,
          dx: (Math.random() - 0.5) * 16,
          dy: 5 + Math.random() * 16,
          color,
        });
      }
    }
  }

  function burst(col, row) {
    const now = performance.now();
    for (let i = 0; i < 14; i += 1) {
      particles.push({
        x: col * cell + cell / 2,
        y: row * cell + cell / 2,
        size: random(1.5, 3.5),
        born: now + Math.random() * 70,
        life: random(280, 520),
        dx: random(-15, 15),
        dy: random(-13, 13),
        color: Math.random() > 0.25 ? '255, 112, 92' : '156, 214, 132',
      });
    }
  }

  function paintParticles(now) {
    const remaining = [];

    for (const p of particles) {
      const age = now - p.born;
      if (age >= p.life) continue;

      // До своей задержки пиксель остаётся на месте: клетка
      // сначала распадается на квадратики, потом они разлетаются.
      const t = Math.max(0, age) / p.life;
      const alpha = 0.30 * (1 - t);
      const size = p.size * (1 - t * 0.35);
      const x = p.x + p.dx * t;
      const y = p.y + p.dy * t * t;

      ctx.fillStyle = `rgba(${p.color}, ${alpha})`;
      ctx.fillRect(x, y, size, size);
      remaining.push(p);
    }

    particles = remaining;
  }

  function waveLevel(key, now) {
    if (!wave) return 0;
    const index = wave.index.get(key);
    if (index === undefined) return 0;

    const t = (now - wave.start - index * wave.step) / WAVE_LENGTH;
    if (t <= 0 || t >= 1) return 0;
    return Math.sin(t * Math.PI);
  }

  function paintApple(now) {
    if (!apple) return;

    const appear = Math.min(1, (now - apple.born) / 240);
    const eased = 1 - Math.pow(1 - appear, 3);
    const pulse = appear < 1 ? eased : 1 + Math.sin(now / 220) * 0.06;
    const cx = apple.col * cell + cell / 2;
    const cy = apple.row * cell + cell / 2 + 0.5;
    const r = cell * 0.28;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);

    ctx.strokeStyle = 'rgba(215, 184, 142, 0.95)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.35);
    ctx.lineTo(r * 0.14, -r * 0.95);
    ctx.stroke();

    ctx.fillStyle = 'rgba(156, 214, 132, 0.95)';
    ctx.beginPath();
    ctx.ellipse(r * 0.43, -r * 0.72, r * 0.38, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 112, 92, 0.96)';
    ctx.beginPath();
    ctx.arc(-r * 0.32, 0, r * 0.60, 0, Math.PI * 2);
    ctx.arc(r * 0.32, 0, r * 0.60, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.beginPath();
    ctx.arc(-r * 0.48, -r * 0.24, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    const now = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const key of tail.keys()) {
      const [col, row] = key.split(',').map(Number);
      paintCell(col, row, waveLevel(key, now));
    }
    if (hover) {
      paintCell(hover.col, hover.row, waveLevel(keyOf(hover.col, hover.row), now));
    }

    paintParticles(now);

    ctx.strokeStyle = 'rgba(237, 237, 237, 0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += cell) {
      const px = Math.round(x) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }
    for (let y = 0; y <= height; y += cell) {
      const py = Math.round(y) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }
    ctx.stroke();

    paintApple(now);
  }

  function runAnimation() {
    if (frame) return;

    const tick = () => {
      frame = 0;
      if (!inView) return;

      const now = performance.now();
      let changed = false;

      for (const [key, expires] of tail) {
        if (expires <= now) {
          tail.delete(key);
          const [col, row] = key.split(',').map(Number);
          dissolve(col, row);
          changed = true;
        }
      }

      if (wave && now > wave.end) {
        wave = null;
        changed = true;
      }
      if (particles.length || apple) changed = true;
      if (changed) draw();

      frame = (tail.size || particles.length || apple || wave)
        ? requestAnimationFrame(tick)
        : 0;
    };

    frame = requestAnimationFrame(tick);
  }

  function remember(part) {
    if (!part) return;
    tail.set(keyOf(part.col, part.row), performance.now() + FADE_MS);
    runAnimation();
  }

  function startWave() {
    const keys = [];
    if (hover) keys.push(keyOf(hover.col, hover.row));
    for (const key of [...tail.keys()].reverse()) keys.push(key);

    const unique = [...new Set(keys)];
    const index = new Map(unique.map((key, i) => [key, i]));
    const step = Math.min(WAVE_STEP_MAX, 850 / Math.max(1, unique.length - 1));
    const now = performance.now();
    const freshUntil = now + FADE_MS;

    // Освежаем хвост, чтобы волна успела пройти его целиком.
    for (const [key, expires] of tail) {
      if (expires < freshUntil) tail.set(key, freshUntil);
    }

    wave = {
      start: now,
      index,
      step,
      end: now + Math.max(0, unique.length - 1) * step + WAVE_LENGTH,
    };
    runAnimation();
  }

  function queueApple(delay = random(1400, 3400)) {
    clearTimeout(appleTimer);
    appleTimer = setTimeout(() => {
      appleTimer = 0;
      spawnApple();
      runAnimation();
    }, delay);
  }

  function spawnApple() {
    if (apple) return;

    const cols = Math.floor(width / cell);
    const rows = Math.floor(height / cell);
    if (cols < 3 || rows < 3) {
      queueApple();
      return;
    }

    const used = new Set(tail.keys());
    if (hover) used.add(keyOf(hover.col, hover.row));
    if (pointerCell) used.add(keyOf(pointerCell.col, pointerCell.row));

    // Держим яблочки в видимой, менее размытой части сетки.
    const minCol = Math.floor(cols * 0.2);
    const minRow = Math.floor(rows * 0.15);

    for (let attempt = 0; attempt < 60; attempt += 1) {
      const col = minCol + Math.floor(Math.random() * (cols - minCol));
      const row = minRow + Math.floor(Math.random() * (rows - minRow));
      if (used.has(keyOf(col, row))) continue;

      apple = { col, row, born: performance.now() };
      return;
    }

    queueApple(700);
  }

  function collectApple() {
    if (!apple) return;
    burst(apple.col, apple.row);
    apple = null;
    startWave();
    queueApple();
  }

  function eraseTail() {
    for (const key of tail.keys()) {
      const [col, row] = key.split(',').map(Number);
      dissolve(col, row);
    }
    if (hover) dissolve(hover.col, hover.row);

    tail.clear();
    hover = null;
    wave = null;
    draw();
    runAnimation();
  }

  function releaseHover() {
    if (!hover) return;
    remember(hover);
    hover = null;
    draw();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    cell = matchMedia('(max-width: 760px)').matches ? 18 : 20;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    if (apple && (apple.col >= Math.floor(width / cell) || apple.row >= Math.floor(height / cell))) {
      apple = null;
      queueApple();
    }

    canvas.classList.add('is-live');
    draw();
  }

  const host = canvas.closest('.about-inner') || canvas.parentElement;

  // Внутри сетки обычный курсор сменяется мягко следующим за ним
  // кружком: движение во все стороны ощущается чуть медленнее.
  const smoothCursor = matchMedia('(pointer: fine)').matches
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cursorEl = smoothCursor ? document.createElement('div') : null;
  const cursorState = {
    active: false,
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    frame: 0,
    last: 0,
  };

  if (cursorEl) {
    cursorEl.className = 'grid-cursor';
    cursorEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cursorEl);
  }

  function moveSnake(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) {
      pointerCell = null;
      releaseHover();
      return;
    }

    const col = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    if (pointerCell && pointerCell.col === col && pointerCell.row === row) return;

    pointerCell = { col, row };

    // Столкновение с собственным хвостом: змейка распадается на пиксели.
    if (tail.has(keyOf(col, row))) {
      eraseTail();
      return;
    }

    remember(hover);
    hover = { col, row };

    if (apple && apple.col === col && apple.row === row) {
      collectApple();
    }

    draw();
    runAnimation();
  }

  function renderCursor() {
    if (cursorEl) {
      cursorEl.style.transform = `translate3d(${cursorState.x}px, ${cursorState.y}px, 0)`;
    }
  }

  function stopCursor() {
    cursorState.active = false;
    document.body.classList.remove('grid-cursor-active');
    if (cursorEl) cursorEl.classList.remove('is-active');
    if (cursorState.frame) {
      cancelAnimationFrame(cursorState.frame);
      cursorState.frame = 0;
    }
  }

  function startCursor() {
    if (cursorState.frame || !cursorState.active) return;
    cursorState.last = performance.now();

    const tick = (now) => {
      cursorState.frame = 0;
      const dt = Math.min(50, now - cursorState.last || 16.7);
      const ease = 1 - Math.exp(-dt / CURSOR_EASE_MS);
      cursorState.last = now;
      cursorState.x += (cursorState.targetX - cursorState.x) * ease;
      cursorState.y += (cursorState.targetY - cursorState.y) * ease;

      const distance = Math.hypot(
        cursorState.targetX - cursorState.x,
        cursorState.targetY - cursorState.y,
      );
      if (distance < 0.08) {
        cursorState.x = cursorState.targetX;
        cursorState.y = cursorState.targetY;
      }

      renderCursor();
      moveSnake(cursorState.x, cursorState.y);

      if (cursorState.active && distance >= 0.08) {
        cursorState.frame = requestAnimationFrame(tick);
      }
    };

    cursorState.frame = requestAnimationFrame(tick);
  }

  host.addEventListener('pointermove', (e) => {
    if (!smoothCursor) {
      moveSnake(e.clientX, e.clientY);
      return;
    }

    if (e.pointerType === 'touch') {
      stopCursor();
      moveSnake(e.clientX, e.clientY);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const inside = e.clientX >= rect.left && e.clientX < rect.right
      && e.clientY >= rect.top && e.clientY < rect.bottom;

    if (!inside) {
      stopCursor();
      moveSnake(e.clientX, e.clientY);
      return;
    }

    if (!cursorState.active) {
      cursorState.active = true;
      cursorState.x = e.clientX;
      cursorState.y = e.clientY;
      document.body.classList.add('grid-cursor-active');
      if (cursorEl) cursorEl.classList.add('is-active');
      renderCursor();
    }

    cursorState.targetX = e.clientX;
    cursorState.targetY = e.clientY;
    startCursor();
  });

  function releasePointer() {
    stopCursor();
    pointerCell = null;
    releaseHover();
  }

  host.addEventListener('pointerleave', releasePointer);
  window.addEventListener('blur', releasePointer);

  if (typeof IntersectionObserver !== 'undefined') {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) {
        draw();
        runAnimation();
      }
    }, { threshold: 0.01 }).observe(canvas);
  }

  resize();
  queueApple(random(700, 1600));
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resize).observe(canvas);
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(resize);
  }
}