// qhaton — work and style
// Чёрно-белый минималистичное портфолио с ASCII-анимацией на hero-экране.

const CANOPY = ['#', '@', '%', '&', '8', 'W'];
const FILL = ['.', ',', "'", '`'];
const LEAF_CHARS = ['.', '*', '`', "'"];
const MOON = [
  '   .-"""-.   ',
  '  /       \\  ',
  ' |         | ',
  ' |         | ',
  '  \\       /  ',
  "   '-...-'   ",
];

const HOUSE_FULL = [
  '         /\\         ',
  '        /  \\        ',
  '       /____\\       ',
  '      /______\\      ',
  '     /________\\     ',
  '     |  [] []  |    ',
  '     |  [] []  |    ',
  '     |________|     ',
  '     |________|     ',
];
const HOUSE_SMALL = ['  /\\  ', ' /__\\ ', ' |[]| '];

function hash(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function ridge(x, freq, seed) {
  const a =
    Math.sin(x * freq + seed) +
    0.55 * Math.sin(x * freq * 2.17 + seed * 1.7) +
    0.28 * Math.sin(x * freq * 4.7 + seed * 2.9);
  return (a / 1.83 + 1) / 2;
}

function qp(a, b, c, s) {
  const u = 1 - s;
  return u * u * a + 2 * u * s * b + s * s * c;
}

export function createScene(cols, rows) {
  const chars = new Array(cols * rows).fill(' ');
  const keys = new Int8Array(cols * rows).fill(-1);

  const set = (x, y, ch, k) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= cols || y < 0 || y >= rows) return;
    const i = y * cols + x;
    chars[i] = ch;
    keys[i] = k;
  };

  // ── layout ──────────────────────────────────────────────
  const horizon = Math.round(rows * 0.56);

  const layers = [
    { base: horizon - 4, amp: Math.max(5, Math.round(rows * 0.17)), freq: 0.030, seed: 17, o: 4, f: 4, d: 0.07 },
    { base: horizon - 2, amp: Math.max(6, Math.round(rows * 0.21)), freq: 0.047, seed: 73, o: 3, f: 4, d: 0.11 },
    { base: horizon, amp: Math.max(5, Math.round(rows * 0.16)), freq: 0.072, seed: 131, o: 2, f: 3, d: 0.14 },
    { base: horizon + 1, amp: Math.max(4, Math.round(rows * 0.12)), freq: 0.108, seed: 294, o: 2, f: 3, d: 0.17 },
  ];

  let minPeak = horizon;
  for (const L of layers) {
    for (let x = 0; x < cols; x++) {
      minPeak = Math.min(minPeak, Math.round(L.base - L.amp * ridge(x, L.freq, L.seed)));
    }
  }

  const moon = { x: cols - 17, y: 4 };

  const stars = [];
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(hash(i, 1, 42) * cols);
    const y = 1 + Math.floor(hash(i, 2, 43) * Math.max(2, minPeak - 3));
    const inMoon = x >= moon.x - 1 && x <= moon.x + 14 && y >= moon.y - 1 && y <= moon.y + 7;
    if (!inMoon) stars.push({ x, y, seed: i });
  }

  const clouds = [
    { x: cols * 0.08, y: Math.max(2, horizon - 15), w: 14, speed: 1.1 },
    { x: cols * 0.42, y: Math.max(2, horizon - 11), w: 10, speed: 0.7 },
    { x: cols * 0.74, y: Math.max(2, horizon - 17), w: 16, speed: 1.4 },
  ];

  const bigHouse = cols >= 100;
  const house = { x: Math.round(cols * (bigHouse ? 0.80 : 0.86)), base: horizon + 1 };
  const smokeSpawn = { x: house.x + (bigHouse ? 4 : 1), y: house.base - (bigHouse ? 7 : 4) };

  const tree = {
    tx: Math.round(cols * 0.72),
    tb: Math.round(rows * 0.74),
    trunkH: Math.max(4, Math.round(rows * 0.13)),
    canopyH: Math.max(7, Math.round(rows * 0.24)),
    canopyHalf: Math.max(7, Math.round(cols * 0.085)),
  };
  tree.canopyBottom = tree.tb - tree.trunkH;

  const lake = {
    x0: Math.round(cols * 0.63),
    x1: Math.round(cols * 0.95),
    y0: tree.tb + 1,
    y1: Math.min(rows - 2, tree.tb + 11),
  };

  const path = {
    sx: Math.round(cols * 0.44),
    sy: rows - 1,
    cx: Math.round(cols * 0.54),
    cy: horizon + Math.round(rows * 0.14),
    ex: Math.round(cols * 0.50),
    ey: horizon + 1,
  };



  // точки, из которых падают листья (бока кроны)
  const edgePts = [];
  for (let r = 0; r <= tree.canopyH; r++) {
    const v = (r - tree.canopyH / 2) / (tree.canopyH / 2);
    const hw = Math.round(tree.canopyHalf * Math.sqrt(Math.max(0, 1 - v * v)));
    const y = tree.canopyBottom - tree.canopyH + r;
    if (hw > 0) {
      edgePts.push({ x: tree.tx - hw, y }, { x: tree.tx + hw, y });
    }
  }

  // ── state ───────────────────────────────────────────────
  const leaves = [];
  const smoke = [];
  const splashes = [];
  let leafTimer = 0;
  let smokeTimer = 0;
  let prevT = null;
  let manualMeteor = null; // метеор по клику

  // ── draw pieces ─────────────────────────────────────────
  function drawSky(t) {
    for (const st of stars) {
      const b = (Math.sin(t * 0.5 + st.seed * 1.7) + 1) / 2;
      if (b < 0.35) continue;
      const bright = b > 0.82;
      set(st.x, st.y, bright ? '+' : '.', bright ? 1 : 2);
    }

    for (let r = 0; r < MOON.length; r++) {
      const row = MOON[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        const tw = hash(moon.x + c, moon.y + r, Math.floor(t * 1.5)) < 0.05;
        set(moon.x + c, moon.y + r, ch, tw ? 1 : 2);
      }
    }

    for (const c of clouds) {
      const x0 = Math.round(c.x);
      for (let i = 0; i < c.w; i++) {
        const inner = i > c.w * 0.18 && i < c.w * 0.82;
        set(x0 + i, c.y, inner ? '=' : '-', 2);
        if (i > 2 && i < c.w - 3 && hash(i, c.y, 5) < 0.65) set(x0 + i, c.y + 1, '_', 3);
      }
    }

    // падающая звезда: редкая черта, раз в 9 секунд
    const mb = t % 9;
    if (mb > 0.5 && mb < 1.7) {
      const p = (mb - 0.5) / 1.2;
      const b = Math.floor(t / 9);
      const sx = Math.round(cols * (0.05 + 0.3 * hash(b, 7, 55)) + p * cols * 0.22);
      const sy = 1 + Math.round(hash(b, 8, 56) * Math.max(2, horizon * 0.3) + p * horizon * 0.5);
      for (let i = 0; i < 9; i++) {
        const mx = sx - i;
        const my = sy - Math.round(i * 0.55);
        if (mx < 0 || my < 0 || my >= horizon) break;
        set(mx, my, i === 0 ? '*' : i < 3 ? '+' : i < 6 ? '.' : "'", i === 0 ? 0 : i < 3 ? 1 : 2);
      }
    }

    // метеор по клику — падает через точку клика, живёт 1.1 с
    if (manualMeteor) {
      const p = (t - manualMeteor.born) / 1.1;
      if (p >= 1) {
        manualMeteor = null;
      } else {
        const hx = manualMeteor.x + Math.round(16 - p * 26);
        const hy = manualMeteor.y + Math.round(-9 + p * 17);
        for (let i = 0; i < 10; i++) {
          const cx2 = hx - i;
          const cy2 = hy - Math.round(i * 0.6);
          if (cx2 < 0 || cy2 < 0 || cy2 >= horizon) break;
          set(cx2, cy2, i === 0 ? '*' : i < 3 ? '+' : i < 6 ? '.' : "'", i === 0 ? 0 : i < 3 ? 1 : 2);
        }
      }
    }
  }

  function drawMountains() {
    const ys = new Int16Array(cols);
    for (const L of layers) {
      for (let x = 0; x < cols; x++) {
        ys[x] = Math.round(L.base - L.amp * ridge(x, L.freq, L.seed));
      }
      for (let x = 0; x < cols; x++) {
        const y = ys[x];
        const left = x > 0 ? ys[x - 1] : y;
        const right = x < cols - 1 ? ys[x + 1] : y;
        let ch;
        if (y < left && y <= right) ch = '^';
        else if (y > left && y >= right) ch = '_';
        else if (y < left) ch = '/';
        else if (y > left) ch = '\\';
        else ch = y < right ? '/' : y > right ? '\\' : '-';
        set(x, y, ch, L.o);
        const depth = L.base - y;
        for (let yy = y + 1; yy <= L.base; yy++) {
          const f = 1 - (yy - y) / (depth + 1);
          if (hash(x, yy, L.seed) < L.d * f) {
            set(x, yy, FILL[(hash(x, yy, L.seed + 7) * 4) | 0], L.f);
          }
        }
      }
    }
  }

  function drawGround() {
    for (let y = horizon + 1; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (hash(x, y, 9001) < 0.010) set(x, y, '.', 4);
      }
    }
  }

  function drawHouse(t) {
    const art = bigHouse ? HOUSE_FULL : HOUSE_SMALL;
    const ox = bigHouse ? house.x - 10 : house.x - 3;
    const b = house.base;
    // редкое мигание одного стекла — в доме кто-то есть
    const flickBucket = Math.floor(t / 2.6);
    const flickWin = Math.floor(hash(flickBucket, 3, 67) * 4);
    const flickOff = t % 2.6 > 2.0;
    for (let r = 0; r < art.length; r++) {
      const row = art[r];
      const y = b - art.length + 1 + r;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        let k = 1;
        if (ch === '[' || ch === ']') {
          k = 0; // светящиеся окна
          if (bigHouse && flickOff) {
            const win = (r === 6 ? 2 : 0) + (c >= 12 ? 1 : 0);
            if (win === flickWin) k = 2;
          }
        }
        if (ch === '_') k = 2;
        set(ox + c, y, ch, k);
      }
    }
    if (bigHouse) {
      set(ox + 14, b - 5, '|', 1);
      set(ox + 14, b - 6, '|', 1);
    } else {
      set(ox + 4, b - 2, '|', 1);
      set(ox + 4, b - 3, '|', 1);
    }
  }

  function drawTree(t) {
    const { tx, tb, trunkH, canopyH, canopyHalf, canopyBottom } = tree;
    for (let r = 1; r <= trunkH; r++) {
      const y = tb - r;
      set(tx - 1, y, '|', 2);
      set(tx, y, '#', 2);
      set(tx + 1, y, '|', 2);
    }
    set(tx - 2, tb, '/', 2);
    set(tx + 2, tb, '\\', 2);

    const rustle = Math.floor(t * 2.5);
    const h = canopyH;
    const half = canopyHalf;
    for (let r = 0; r <= h; r++) {
      const v = (r - h / 2) / (h / 2);
      const hw = Math.round(half * Math.sqrt(Math.max(0, 1 - v * v)));
      const y = canopyBottom - h + r;
      for (let dx = -hw; dx <= hw; dx++) {
        const x = tx + dx;
        const edge = Math.abs(dx) > hw - 1 || r < 2 || r > h - 2;
        if (edge) {
          if (hash(x, y, rustle) < 0.3) continue;
          set(x, y, CANOPY[(hash(x, y, 3) * CANOPY.length) | 0], 2);
        } else {
          if (hash(x, y, 77) < 0.07) continue;
          set(x, y, CANOPY[(hash(x, y, 5) * CANOPY.length) | 0], 1);
        }
      }
    }

    // сова: пара глаз мелькает в кроне, иногда моргает
    const owl = t % 12;
    if (owl > 7 && owl < 10.5 && Math.floor(owl * 6) % 7 !== 0) {
      const oy = tree.canopyBottom - Math.round(tree.canopyH * 0.55);
      set(tree.tx - 3, oy, 'o', 0);
      set(tree.tx - 1, oy, 'o', 0);
    }
  }

  function drawSmoke(t, dt) {
    smokeTimer -= dt;
    if (smokeTimer <= 0 && smoke.length < 10) {
      smokeTimer = 0.55;
      smoke.push({ y: smokeSpawn.y, x0: smokeSpawn.x, life: 2.8, phase: Math.random() * 6.28 });
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i];
      s.life -= dt;
      s.y -= 1.5 * dt;
      if (s.life <= 0 || s.y < 1) {
        smoke.splice(i, 1);
        continue;
      }
      const x = Math.round(s.x0 + Math.sin(t * 1.3 + s.phase) * 1.4 + (2.8 - s.life) * 0.35);
      if (s.life > 1.8) set(x, Math.round(s.y), '~', 2);
      else if (s.life > 0.9) set(x, Math.round(s.y), '`', 3);
    }
  }

  function drawLake(t) {
    const { x0, x1, y0, y1 } = lake;
    if (y1 < y0 || x1 <= x0) return;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = Math.max(1, (x1 - x0) / 2);
    const ry = Math.max(1, (y1 - y0) / 2);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1) continue; // строгий овал
        const p = 1 - d;
        if (hash(x, y, 31) > 0.3 + 0.7 * p) continue;
        // пунктирные ряды ряби, плывут по течению — не «червяки»
        const cell = (x + y * 2 + Math.floor(t * 2)) % 7;
        if (cell < 3) {
          set(x, y, '-', 2);
        } else if (cell === 5 && hash(x, y, 90) < 0.35) {
          set(x, y, '~', 1);
        } else if (hash(x, y, 44) < 0.025) {
          set(x, y, '"', 1);
        }
      }
    }

    // отражение луны — дрожащая колонка от дальнего берега к зрителю,
    // вторым проходом поверх ряби, чтобы не съедалась gate-плотностью
    for (let y = y0; y <= y1; y++) {
      const wob = Math.sin(t * 1.9 + y * 0.8) * 1.7;
      const reflC = moon.x + 6 + wob;
      for (let x = Math.round(reflC) - 2; x <= Math.round(reflC) + 2; x++) {
        if (x < x0 || x > x1) continue;
        const rdx = (x - cx) / rx;
        const rdy = (y - cy) / ry;
        if (rdx * rdx + rdy * rdy > 1) continue;
        if (hash(x, y, Math.floor(t * 4) + 5) > 0.8) continue;
        set(x, y, (x + y) % 2 ? ':' : '\'', hash(x, y, 9) < 0.14 ? 1 : 2);
      }
    }
  }

  function drawPath() {
    for (let s = 0; s <= 1.0001; s += 0.005) {
      const x = qp(path.sx, path.cx, path.ex, s);
      const y = qp(path.sy, path.cy, path.ey, s);
      if (s < 0.55) set(x, y, '.', 2);
      else set(x, y, ',', 3);
    }
  }

  function drawLeaves(t, dt) {
    const gust = t % 14 < 2.4; // периодический порыв ветра
    leafTimer -= dt;
    if (leafTimer <= 0) {
      leafTimer = gust ? 0.09 + Math.random() * 0.07 : 0.3 + Math.random() * 0.45;
      if (leaves.length < (gust ? 46 : 30) && edgePts.length) {
        const p = edgePts[(Math.random() * edgePts.length) | 0];
        leaves.push({
          x: p.x,
          y: p.y,
          fall: 0,
          vy: 0.9 + Math.random() * 1.1,
          phase: Math.random() * 6.28,
          seed: (Math.random() * 4) | 0,
        });
      }
    }
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i];
      l.y += l.vy * dt;
      l.fall += l.vy * dt;
      l.x += (Math.sin(t * 1.7 + l.phase) * 0.55 + 0.4) * dt * 2;
      if (l.x >= lake.x0 && l.x <= lake.x1 && l.y >= lake.y0 && l.y <= lake.y1) {
        splashes.push({ x: Math.round(l.x), y: Math.round(l.y), age: 0 });
        leaves.splice(i, 1);
        continue;
      }
      if (l.y >= rows - 1 || l.x >= cols) {
        leaves.splice(i, 1);
        continue;
      }
      const k = 1 + Math.min(2, Math.floor(l.fall / 6));
      set(l.x, l.y, LEAF_CHARS[(l.seed + Math.floor(t * 2.5)) % LEAF_CHARS.length], k);
    }
  }

  function drawSplashes(dt) {
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s.age += dt;
      if (s.age > 0.8) {
        splashes.splice(i, 1);
        continue;
      }
      if (s.age < 0.4) set(s.x, s.y, '~', 1);
      else set(s.x, s.y, '`', 3);
    }
  }

  function drawFlora() {
    // трава — пучки по земле (мимо озера)
    const G = ["'", ',', '"', '`'];
    for (let i = 0; i < 36; i++) {
      const x = Math.floor(hash(i, 5, 77) * (cols - 2));
      const y = horizon + 2 + Math.floor(hash(i, 6, 78) * Math.max(2, rows - horizon - 4));
      if (y >= rows - 1) continue;
      if (x >= lake.x0 - 1 && x <= lake.x1 + 1 && y >= lake.y0 - 1) continue;
      set(x, y, G[(hash(x, y, 79) * 4) | 0], 3);
      set(x + 1, y, G[(hash(x, y, 80) * 4) | 0], 3);
    }

    // мини-деревья на горизонте (дальний план)
    for (let i = 0; i < 5; i++) {
      const x = 6 + Math.floor(hash(i, 11, 50) * Math.max(10, tree.tx - 34));
      const y = horizon + 1 + (i % 3);
      set(x, y - 2, '@', 3);
      set(x - 1, y - 1, '(', 3);
      set(x, y - 1, '&', 3);
      set(x + 1, y - 1, ')', 3);
      set(x, y, '|', 3);
    }

    // кусты
    const bushes = [
      [tree.tx - 7, tree.tb + 1],
      [tree.tx + 6, tree.tb + 1],
      [house.x + 8, house.base + 1],
      [Math.round(cols * 0.25), horizon + 4],
      [Math.round(cols * 0.38), horizon + 2],
    ];
    for (const [bx, by] of bushes) {
      set(bx, by - 2, '_', 3);
      set(bx - 1, by - 1, '(', 3);
      set(bx, by - 1, '_', 2);
      set(bx + 1, by - 1, ')', 3);
      set(bx - 2, by, '(', 2);
      set(bx - 1, by, '_', 2);
      set(bx, by, '_', 2);
      set(bx + 1, by, '_', 2);
      set(bx + 2, by, ')', 2);
    }

    // цветы — редкие
    for (let i = 0; i < 3; i++) {
      const x = 3 + Math.floor(hash(i, 19, 70) * Math.max(6, cols - 8));
      const y = horizon + 5 + Math.floor(hash(i, 20, 71) * Math.max(2, rows - horizon - 8));
      if (y >= rows - 2) continue;
      if (x >= lake.x0 && x <= lake.x1 && y >= lake.y0) continue;
      set(x, y - 1, 'o', 1);
      set(x, y, '|', 3);
    }
  }

  // ── main draw ───────────────────────────────────────────
  function draw(t) {
    const dt = prevT == null ? 0 : Math.min(0.1, Math.max(0, t - prevT));
    prevT = t;
    chars.fill(' ');
    keys.fill(-1);

    for (const c of clouds) {
      c.x += c.speed * dt;
      if (c.x > cols + 20) c.x = -c.w - 20;
    }

    drawSky(t);
    drawMountains();
    drawGround();
    drawHouse(t);
    drawTree(t);
    drawSmoke(t, dt);
    drawFlora();
    drawLake(t);
    drawPath();
    drawLeaves(t, dt);
    drawSplashes(dt);

    return { chars, keys };
  }

  // запуск метеора из точки клика (nx, ny — доли размера сцены)
  function fire(nx, ny) {
    manualMeteor = {
      x: Math.round(Math.max(0, Math.min(1, nx)) * cols),
      y: Math.round(Math.max(0, Math.min(1, ny)) * rows),
      born: prevT ?? 0,
    };
  }

  return { draw, fire };
}
