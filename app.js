import { createScene } from './scene.js?v=5';

const COLORS = ['#ededed', '#a1a1a1', '#666666', '#3a3a3a', '#222222'];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SYMBOL_SLOWDOWN = 1.15; // все ASCII-анимации на 15% медленнее
const SYMBOL_TIME_SCALE = 1 / SYMBOL_SLOWDOWN;
const symbolTime = (ms) => (ms / 1000) * SYMBOL_TIME_SCALE;

// ── появление блоков при скролле ──────────────────────────
const revealEls = document.querySelectorAll('.reveal');
if (typeof IntersectionObserver === 'undefined') {
  revealEls.forEach((el) => el.classList.add('in'));
} else {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }
    },
    { threshold: 0.12 }
  );
  revealEls.forEach((el) => io.observe(el));
}

// ── глубина sticky-стека: нижняя страница чуть уменьшается
// и гаснет, пока следующая наплывает на неё ────────────────
const stackPanels = [...document.querySelectorAll('.panel')];
if (stackPanels.length > 1 && !reduce) {
  const updateStack = () => {
    const vh = Math.max(1, globalThis.innerHeight || 1);
    for (let i = 0; i < stackPanels.length - 1; i++) {
      const nextTop = stackPanels[i + 1].getBoundingClientRect().top;
      const cover = Math.max(0, Math.min(1, 1 - nextTop / vh));
      stackPanels[i].style.setProperty('--stack-opacity', String(1 - cover * 0.45));
      stackPanels[i].style.setProperty('--stack-scale', String(1 - cover * 0.045));
    }
  };

  let stackQueued = false;
  const queueStack = () => {
    if (stackQueued) return;
    stackQueued = true;
    requestAnimationFrame(() => {
      stackQueued = false;
      updateStack();
    });
  };
  globalThis.addEventListener?.('scroll', queueStack, { passive: true });
  globalThis.addEventListener?.('resize', queueStack);
  updateStack();
}

// ── подсветка активного раздела при скролле ──────────────
const spyLinks = [...document.querySelectorAll('.pill a[href^="#"]')];
const spySections = spyLinks
  .map((a) => document.getElementById(a.getAttribute('href').slice(1)))
  .filter(Boolean);

if (spySections.length) {
  const updateSpy = () => {
    const marker = globalThis.innerHeight * 0.5;
    let current = '';
    for (const section of spySections) {
      if (section.getBoundingClientRect().top <= marker) current = section.id;
    }
    spyLinks.forEach((a) => {
      const active = a.getAttribute('href') === '#' + current;
      a.classList.toggle('active', active);
      if (active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  };

  let spyQueued = false;
  const queueSpy = () => {
    if (spyQueued) return;
    spyQueued = true;
    requestAnimationFrame(() => {
      spyQueued = false;
      updateSpy();
    });
  };
  globalThis.addEventListener?.('scroll', queueSpy, { passive: true });
  globalThis.addEventListener?.('resize', queueSpy);
  updateSpy();
}

// ── локальное время (Amsterdam) ───────────────────────────
const clock = document.getElementById('clock');
if (clock) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Europe/Amsterdam',
  });
  const tickClock = () => {
    clock.textContent = `ams ${fmt.format(new Date())}`;
  };
  tickClock();
  setInterval(tickClock, 1000);
}

// ── hero-сцена: живёт только на главной ───────────────────
const canvas = document.getElementById('scene');
const hero = canvas?.parentElement;

if (canvas && hero) {
  const ctx = canvas.getContext('2d');
  let scene = null;
  let cols = 0;
  let rows = 0;
  let cw = 8;
  let ch = 16;
  let W = 0;
  let H = 0;
  let lastFrame = 0;
  let inView = true;

  function resize() {
    const rect = hero.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const fs = W < 700 ? 11 : W < 1100 ? 12 : 14;
    ctx.font = `${fs}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
    cw = ctx.measureText('M').width;
    ch = Math.round(fs * 1.3);
    cols = Math.max(48, Math.floor(W / cw));
    rows = Math.max(30, Math.floor(H / ch));

    scene = createScene(cols, rows);
    render(0); // первый кадр сразу, не ждём rAF
  }

  function render(t) {
    const { chars, keys } = scene.draw(t);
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
  }

  function tick(now) {
    if (!inView) return;
    if (now - lastFrame < 33) return; // ~30 fps
    lastFrame = now;
    render(symbolTime(now));
  }

  function loop(now) {
    requestAnimationFrame(loop);
    tick(now);
  }

  // ── печать заголовка (стартует после лоадера) ───────────
  const typed = document.getElementById('typed');
  const TITLE = 'work and style';
  let typingStarted = false;
  function startTyping() {
    if (typingStarted) return;
    typingStarted = true;
    if (reduce) {
      typed.textContent = TITLE;
      return;
    }
    let i = 0;
    const tick = () => {
      typed.textContent = TITLE.slice(0, ++i);
      if (i < TITLE.length) setTimeout(tick, (70 + Math.random() * 90) * SYMBOL_SLOWDOWN);
    };
    setTimeout(tick, 450 * SYMBOL_SLOWDOWN);
  }
  if (document.getElementById('loader')) {
    document.addEventListener('qhaton:ready', startTyping, { once: true });
    setTimeout(startTyping, 6000); // страховка: лоадер завис — всё равно печатаем
  } else {
    startTyping();
  }

  // ── пауза анимации, когда hero не виден ──────────────────
  if (typeof IntersectionObserver !== 'undefined') {
    new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
    }).observe(hero);
  }

  // клик по сцене — метеор через точку клика
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    scene.fire((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (reduce) render(symbolTime(performance.now())); // без цикла анимации — кадр сразу
  });

  resize();
  new ResizeObserver(resize).observe(hero);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
  if (!reduce) {
    requestAnimationFrame(loop);
    // страховка: если rAF не приходит (скрытый iframe и т.п.) — рисуем по таймеру
    setInterval(() => tick(performance.now()), 50);
  }
}

// ── easter egg: три клика по логотипу — инверсия ─────────
const brand = document.querySelectorAll('.brand')[0];
let brandClicks = 0;
let brandTimer = 0;
if (brand) {
  brand.addEventListener('click', (e) => {
    brandClicks++;
    clearTimeout(brandTimer);
    brandTimer = setTimeout(() => (brandClicks = 0), 700);
    if (brandClicks >= 3) {
      brandClicks = 0;
      e.preventDefault();
      document.documentElement.classList.toggle('invert');
    }
  });
}

// ── boot ──────────────────────────────────────────────────
console.info(
  '%c qhaton %c work and style ',
  'background:#ededed;color:#000;font:bold 14px monospace;padding:2px 8px',
  'color:#a1a1a1;font:14px monospace;padding:2px 8px'
);
