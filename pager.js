// pager.js — полноэкранная навигация: один осмысленный скролл = один блок.
// Слабые случайные прокрутки не сдвигают страницу; блоки фиксируются,
// а переход между ними идёт плавной анимацией.

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hero = document.querySelector('.hero');
const panels = [...document.querySelectorAll('.panel')];

if (hero && panels.length) {
  const ids = ['top', ...panels.map((panel) => panel.id)];
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const root = document.documentElement;

  let stops = [];
  let animating = false;
  let animToken = 0;
  let wheelAccum = 0;
  let wheelLast = 0;
  let wheelConsumed = false;
  let touchState = null;
  let snapTimer = 0;

  const WHEEL_THRESHOLD = 90;
  const WHEEL_GESTURE_GAP = 220;
  const TOUCH_THRESHOLD = 48;

  function computeStops() {
    const next = [0];
    let y = hero.offsetHeight;
    for (const panel of panels) {
      next.push(y);
      y += panel.offsetHeight;
    }
    stops = next;
  }

  function nearestIndex() {
    let best = 0;
    let distance = Infinity;
    for (let i = 0; i < stops.length; i++) {
      const d = Math.abs(globalThis.scrollY - stops[i]);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    return best;
  }

  // scrollTo без CSS smooth: анимацией управляем сами.
  function jump(y) {
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    globalThis.scrollTo(0, y);
    root.style.scrollBehavior = previous;
  }

  function goTo(index, instant = false) {
    const targetIndex = clamp(index, 0, stops.length - 1);
    const target = stops[targetIndex];
    const start = globalThis.scrollY;
    const token = ++animToken;
    const pages = [hero, ...panels];

    const resetGrow = () => {
      for (const page of pages) page.style.removeProperty('--page-grow');
    };
    const grow = (value) => {
      const page = pages[targetIndex];
      if (page) page.style.setProperty('--page-grow', String(value));
    };

    resetGrow();

    if (instant || reduce || Math.abs(target - start) < 2) {
      animating = false;
      jump(target);
      return;
    }

    animating = true;
    grow(0.88);
    const duration = Math.min(820, Math.max(460, Math.abs(target - start) * 0.6));
    const started = performance.now();

    const frame = (now) => {
      if (token !== animToken) return;
      const t = Math.min(1, (now - started) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      jump(start + (target - start) * eased);
      grow(0.88 + 0.12 * eased);
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        animating = false;
        resetGrow();
      }
    };
    requestAnimationFrame(frame);
  }

  function indexForHash(hash) {
    let id = '';
    try {
      id = decodeURIComponent(hash.replace(/^#/, ''));
    } catch {
      id = hash.replace(/^#/, '');
    }
    if (!id || id === 'top') return 0;
    return ids.indexOf(id);
  }

  // ── колесо/трекпад: порог отсекает случайные микродвижения ──
  function onWheel(e) {
    if (e.ctrlKey) return; // не мешаем zoom
    e.preventDefault();
    if (animating) return;

    const now = performance.now();
    if (now - wheelLast > WHEEL_GESTURE_GAP) {
      wheelAccum = 0;
      wheelConsumed = false;
    }
    wheelLast = now;
    if (wheelConsumed) return;

    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 20; // строки -> пиксели
    if (e.deltaMode === 2) delta *= globalThis.innerHeight; // страницы -> пиксели
    wheelAccum += delta;
    if (Math.abs(wheelAccum) < WHEEL_THRESHOLD) return;

    const from = nearestIndex();
    const direction = wheelAccum > 0 ? 1 : -1;
    const target = clamp(from + direction, 0, stops.length - 1);
    wheelConsumed = true; // один жест — максимум один блок
    if (target !== from) goTo(target);
  }

  // ── тач: короткий свайп листает, микродвижение остаётся на месте ──
  function touchInLab(target) {
    return Boolean(target && target.closest && target.closest('#lab-canvas'));
  }

  function onTouchStart(e) {
    if (e.touches.length !== 1) {
      touchState = null;
      return;
    }
    const touch = e.touches[0];
    touchState = {
      x: touch.clientX,
      y: touch.clientY,
      lab: touchInLab(e.target),
    };
  }

  function onTouchMove(e) {
    if (!touchState) return;
    if (e.cancelable) e.preventDefault();
  }

  function onTouchEnd(e) {
    if (!touchState) return;
    const state = touchState;
    touchState = null;
    if (state.lab || animating) return;

    const touch = e.changedTouches[0];
    const dx = state.x - touch.clientX;
    const dy = state.y - touch.clientY;
    if (Math.abs(dy) < TOUCH_THRESHOLD || Math.abs(dy) < Math.abs(dx) * 1.15) return;

    const from = nearestIndex();
    const target = clamp(from + (dy > 0 ? 1 : -1), 0, stops.length - 1);
    if (target !== from) goTo(target);
  }

  // ── клавиатура: те же фиксированные шаги ───────────────────
  function onKeydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target;
    const tag = target && target.tagName;
    if (
      (target && target.isContentEditable) ||
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'BUTTON' ||
      tag === 'A'
    ) {
      return;
    }

    let direction = 0;
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') direction = 1;
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') direction = -1;
    else if (e.key === 'Home') {
      e.preventDefault();
      goTo(0);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      goTo(stops.length - 1);
      return;
    } else {
      return;
    }

    e.preventDefault();
    if (animating) return;
    const from = nearestIndex();
    const next = clamp(from + direction, 0, stops.length - 1);
    if (next !== from) goTo(next);
  }

  // ── якоря меню: не даём браузеру ехать попиксельно ────────
  function onAnchorClick(e) {
    const link = e.currentTarget;
    const index = indexForHash(link.getAttribute('href') || '');
    if (index < 0) return;
    e.preventDefault();
    goTo(index);
    if (globalThis.history && history.replaceState) {
      try {
        history.replaceState(null, '', link.getAttribute('href'));
      } catch {
        // file:// и ограниченные окружения могут запрещать replaceState
      }
    }
  }

  // ── если потянули скроллбар — мягко возвращаем на блок ─────
  function onScroll() {
    if (animating || touchState) return;
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      if (animating || touchState) return;
      const index = nearestIndex();
      if (Math.abs(stops[index] - globalThis.scrollY) > 2) goTo(index);
    }, 140);
  }

  function refreshStops() {
    const current = nearestIndex();
    computeStops();
    if (!animating) goTo(current, true);
  }

  computeStops();
  if (globalThis.location.hash) {
    const initial = indexForHash(globalThis.location.hash);
    if (initial >= 0) goTo(initial, true);
  }

  globalThis.addEventListener('wheel', onWheel, { passive: false });
  globalThis.addEventListener('touchstart', onTouchStart, { passive: true });
  globalThis.addEventListener('touchmove', onTouchMove, { passive: false });
  globalThis.addEventListener('touchend', onTouchEnd, { passive: true });
  globalThis.addEventListener('touchcancel', () => (touchState = null), { passive: true });
  globalThis.addEventListener('keydown', onKeydown);
  globalThis.addEventListener('scroll', onScroll, { passive: true });
  globalThis.addEventListener('resize', refreshStops);
  globalThis.addEventListener('hashchange', () => {
    const index = indexForHash(globalThis.location.hash);
    if (index >= 0) goTo(index);
  });

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', onAnchorClick);
  });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(refreshStops);
    ro.observe(hero);
    panels.forEach((panel) => ro.observe(panel));
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(refreshStops);
  }
}