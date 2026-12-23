// ascii3d.js — текстовый 3D-движок для секции lab.
// z-буфер по ячейкам (1/z, как в donut.c), затенение по нормали,
// каркасные модели со скрытием невидимых рёбер. Без DOM — тестируется в node.

export const RAMP = '.,-~:;=!*#$@';

const TAU = Math.PI * 2;
const CAM_Z = 6;
const NEAR = 0.35;

// ── геометрия ─────────────────────────────────────────────

function genTorus(R, r, nu, nv) {
  const pts = new Float32Array(nu * nv * 6);
  let i = 0;
  for (let iu = 0; iu < nu; iu++) {
    const th = (iu / nu) * TAU;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    for (let iv = 0; iv < nv; iv++) {
      const ph = (iv / nv) * TAU;
      const cp = Math.cos(ph);
      const sp = Math.sin(ph);
      pts[i++] = (R + r * cp) * ct;
      pts[i++] = (R + r * cp) * st;
      pts[i++] = r * sp;
      pts[i++] = cp * ct; // нормаль
      pts[i++] = cp * st;
      pts[i++] = sp;
    }
  }
  return pts;
}

function genKnot(scale, tube, nt, nv) {
  // тревоил: C(t) = (sin t + 2 sin 2t, cos t − 2 cos 2t, −sin 3t)
  const C = (t) => [
    (Math.sin(t) + 2 * Math.sin(2 * t)) * scale,
    (Math.cos(t) - 2 * Math.cos(2 * t)) * scale,
    -Math.sin(3 * t) * scale,
  ];
  const pts = new Float32Array(nt * nv * 6);
  const e = 0.01;
  let i = 0;
  for (let it = 0; it < nt; it++) {
    const t = (it / nt) * TAU;
    const c = C(t);
    const a = C(t - e);
    const b = C(t + e);
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    let tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    // бинормаль = T × up, с запасом на вырождение
    let bx = ty * 1 - tz * 0;
    let by = tz * 0 - tx * 1;
    let bz = tx * 0 - ty * 0;
    let bl = Math.hypot(bx, by, bz);
    if (bl < 1e-4) {
      bx = 1; by = 0; bz = 0;
      bl = 1;
    }
    bx /= bl; by /= bl; bz /= bl;
    // нормаль = B × T
    const nx0 = by * tz - bz * ty;
    const ny0 = bz * tx - bx * tz;
    const nz0 = bx * ty - by * tx;
    for (let iv = 0; iv < nv; iv++) {
      const ph = (iv / nv) * TAU;
      const cp = Math.cos(ph);
      const sp = Math.sin(ph);
      const dx = nx0 * cp + bx * sp;
      const dy = ny0 * cp + by * sp;
      const dz = nz0 * cp + bz * sp;
      pts[i++] = c[0] + dx * tube;
      pts[i++] = c[1] + dy * tube;
      pts[i++] = c[2] + dz * tube;
      pts[i++] = dx;
      pts[i++] = dy;
      pts[i++] = dz;
    }
  }
  return pts;
}

function buildHouse() {
  const V = [];
  const E = [];
  const F = [];
  const v = (x, y, z) => V.push([x, y, z]) - 1;
  const e = (a, b) => E.push([a, b]);
  const face = (a, b, c, d) => F.push([a, b, c, d]);

  // ── стены: основание, верх, свесы крыши и конёк ────────
  const b0 = v(-1, 0, -0.8);
  const b1 = v(1, 0, -0.8);
  const b2 = v(1, 0, 0.8);
  const b3 = v(-1, 0, 0.8);
  const w0 = v(-1, 1.1, -0.8);
  const w1 = v(1, 1.1, -0.8);
  const w2 = v(1, 1.1, 0.8);
  const w3 = v(-1, 1.1, 0.8);
  const r0 = v(-1.25, 1.1, -1.0);
  const r1 = v(1.25, 1.1, -1.0);
  const r2 = v(1.25, 1.1, 1.0);
  const r3 = v(-1.25, 1.1, 1.0);
  const ridgeBack = v(0, 2.05, -0.8);
  const ridgeFront = v(0, 2.05, 0.8);

  [
    [b0, b1], [b1, b2], [b2, b3], [b3, b0],
    [b0, w0], [b1, w1], [b2, w2], [b3, w3],
    [w0, w1], [w2, w3],
    [r0, r1], [r1, r2], [r2, r3], [r3, r0],
    [ridgeBack, ridgeFront],
    [r0, ridgeBack], [r1, ridgeBack], [r2, ridgeFront], [r3, ridgeFront],
    [w0, ridgeBack], [w1, ridgeBack], [w2, ridgeFront], [w3, ridgeFront],
  ].forEach(([a, b]) => e(a, b));

  face(b0, b1, b2, b3); // пол
  face(b0, b1, w1, w0);
  face(b1, b2, w2, w1);
  face(b2, b3, w3, w2);
  face(b3, b0, w0, w3);
  face(w0, w1, ridgeBack, ridgeBack); // задний фронтон
  face(w3, ridgeFront, w2, w2); // передний фронтон
  face(r0, r1, ridgeBack, ridgeBack); // задний скат
  face(r3, ridgeFront, r2, r2); // передний скат
  face(r0, ridgeBack, ridgeFront, r3); // левый скат
  face(r1, r2, ridgeFront, ridgeBack); // правый скат

  // ── дверь и ручка на передней стене ─────────────────────
  const d0 = v(-0.55, 0.03, 0.812);
  const d1 = v(-0.05, 0.03, 0.812);
  const d2 = v(-0.05, 0.78, 0.812);
  const d3 = v(-0.55, 0.78, 0.812);
  [
    [d0, d1], [d1, d2], [d2, d3], [d3, d0],
    [v(-0.14, 0.40, 0.83), v(-0.14, 0.47, 0.83)],
  ].forEach(([a, b]) => e(a, b));

  // ── окна: перед, торец и зад ────────────────────────────
  const windowFront = [
    v(0.25, 0.35, 0.815), v(0.75, 0.35, 0.815),
    v(0.75, 0.85, 0.815), v(0.25, 0.85, 0.815),
  ];
  [
    [windowFront[0], windowFront[1]], [windowFront[1], windowFront[2]],
    [windowFront[2], windowFront[3]], [windowFront[3], windowFront[0]],
    [v(0.50, 0.35, 0.816), v(0.50, 0.85, 0.816)],
    [v(0.25, 0.60, 0.816), v(0.75, 0.60, 0.816)],
  ].forEach(([a, b]) => e(a, b));

  const sideWindow = [
    v(1.015, 0.35, -0.35), v(1.015, 0.35, 0.35),
    v(1.015, 0.85, 0.35), v(1.015, 0.85, -0.35),
  ];
  [
    [sideWindow[0], sideWindow[1]], [sideWindow[1], sideWindow[2]],
    [sideWindow[2], sideWindow[3]], [sideWindow[3], sideWindow[0]],
    [v(1.016, 0.35, 0), v(1.016, 0.85, 0)],
    [v(1.016, 0.60, -0.35), v(1.016, 0.60, 0.35)],
  ].forEach(([a, b]) => e(a, b));

  const backWindow = [
    v(-0.30, 0.35, -0.815), v(0.30, 0.35, -0.815),
    v(0.30, 0.85, -0.815), v(-0.30, 0.85, -0.815),
  ];
  [
    [backWindow[0], backWindow[1]], [backWindow[1], backWindow[2]],
    [backWindow[2], backWindow[3]], [backWindow[3], backWindow[0]],
    [v(0, 0.35, -0.816), v(0, 0.85, -0.816)],
    [v(-0.30, 0.60, -0.816), v(0.30, 0.60, -0.816)],
  ].forEach(([a, b]) => e(a, b));

  // ── труба: основание следует скату, сверху — капельник ──
  const cx0 = 0.42;
  const cx1 = 0.72;
  const cz0 = -0.35;
  const cz1 = 0.05;
  const roofY = (x) => 1.1 + ((1.25 - x) / 1.25) * 0.95;
  const cb0 = v(cx0, roofY(cx0), cz0);
  const cb1 = v(cx1, roofY(cx1), cz0);
  const cb2 = v(cx1, roofY(cx1), cz1);
  const cb3 = v(cx0, roofY(cx0), cz1);
  const ct0 = v(cx0, 2.25, cz0);
  const ct1 = v(cx1, 2.25, cz0);
  const ct2 = v(cx1, 2.25, cz1);
  const ct3 = v(cx0, 2.25, cz1);
  const cap0 = v(cx0 - 0.06, 2.25, cz0 - 0.06);
  const cap1 = v(cx1 + 0.06, 2.25, cz0 - 0.06);
  const cap2 = v(cx1 + 0.06, 2.25, cz1 + 0.06);
  const cap3 = v(cx0 - 0.06, 2.25, cz1 + 0.06);
  const top0 = v(cx0 - 0.06, 2.38, cz0 - 0.06);
  const top1 = v(cx1 + 0.06, 2.38, cz0 - 0.06);
  const top2 = v(cx1 + 0.06, 2.38, cz1 + 0.06);
  const top3 = v(cx0 - 0.06, 2.38, cz1 + 0.06);

  [
    [cb0, ct0], [cb1, ct1], [cb2, ct2], [cb3, ct3],
    [ct0, ct1], [ct1, ct2], [ct2, ct3], [ct3, ct0],
    [ct0, cap0], [ct1, cap1], [ct2, cap2], [ct3, cap3],
    [cap0, cap1], [cap1, cap2], [cap2, cap3], [cap3, cap0],
    [top0, top1], [top1, top2], [top2, top3], [top3, top0],
    [cap0, top0], [cap1, top1], [cap2, top2], [cap3, top3],
  ].forEach(([a, b]) => e(a, b));

  face(cb0, cb1, ct1, ct0);
  face(cb1, cb2, ct2, ct1);
  face(cb2, cb3, ct3, ct2);
  face(cb3, cb0, ct0, ct3);
  face(cap0, cap1, cap2, cap3);
  face(cap0, cap1, top1, top0);
  face(cap1, cap2, top2, top1);
  face(cap2, cap3, top3, top2);
  face(cap3, cap0, top0, top3);

  // вращаем модель вокруг её центра, а не вокруг основания
  for (const point of V) point[1] -= 1.05;

  return { V, E, F };
}

// ── движок ────────────────────────────────────────────────

export function createLab(cols, rows, cw, ch) {
  const n = cols * rows;
  const chars = new Array(n).fill(' ');
  const keys = new Int8Array(n).fill(-1);
  const zbuf = new Float32Array(n);
  const W = cols * cw;
  const H = rows * ch;

  const shapes = {
    torus: { kind: 'points', pts: genTorus(1.55, 0.62, 96, 36), bound: 2.17 },
    knot: { kind: 'points', pts: genKnot(0.62, 0.34, 176, 18), bound: 2.35 },
    house: { kind: 'wire', ...buildHouse(), bound: 2.0 },
    wave: { kind: 'wave', bound: 3.4 },
  };

  // волновая сетка: базовые XZ хранятся, Y пересчитывается каждый кадр
  const GW = 26;
  const GD = 26;
  const waveXZ = new Float32Array(GW * GD * 2);
  {
    let i = 0;
    for (let iz = 0; iz < GD; iz++) {
      for (let ix = 0; ix < GW; ix++) {
        waveXZ[i++] = (ix / (GW - 1) - 0.5) * 4.6;
        waveXZ[i++] = (iz / (GD - 1) - 0.5) * 4.6;
      }
    }
  }
  const waveY = new Float32Array(GW * GD);

  const fog = (zc) => Math.max(0.18, Math.min(1, 1 - (zc - (CAM_Z - 2.4)) / 4.5));

  const keyOf = (I) => Math.max(0, Math.min(4, Math.floor((1 - I) * 5)));
  const charOf = (I) => RAMP[Math.max(0, Math.min(11, Math.floor(I * 12)))];

  function clear() {
    chars.fill(' ');
    keys.fill(-1);
    zbuf.fill(0);
  }

  // поворот: yaw вокруг Y, затем pitch вокруг X
  function makeRot(yaw, pitch) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cx = Math.cos(pitch);
    const sx = Math.sin(pitch);
    return (x, y, z) => {
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      const y2 = y * cx - z1 * sx;
      const z2 = y * sx + z1 * cx;
      return [x1, y2, z2];
    };
  }

  function fitF(bound, shapeKey) {
    const pxR = shapeKey === 'wave' ? 0.44 * W : 0.36 * Math.min(W, H * 1.1);
    return (pxR * CAM_Z) / bound;
  }

  function writeCell(cx2, cy2, izz, I) {
    if (cx2 < 0 || cx2 >= cols || cy2 < 0 || cy2 >= rows) return;
    const i = cy2 * cols + cx2;
    if (izz <= zbuf[i]) return;
    zbuf[i] = izz;
    chars[i] = charOf(I);
    keys[i] = keyOf(I);
  }

  function renderPoints(pts, rot, f) {
    for (let i = 0; i < pts.length; i += 6) {
      const [x, y, z] = rot(pts[i], pts[i + 1], pts[i + 2]);
      const zc = z + CAM_Z;
      if (zc < NEAR) continue;
      const [nx, ny, nz] = rot(pts[i + 3], pts[i + 4], pts[i + 5]);
      const L = ny - nz; // свет (0, 1, −1) в системе камеры
      if (L <= 0.03) continue;
      const izz = 1 / zc;
      const cx2 = Math.round(cols / 2 + f * izz * x / cw);
      const cy2 = Math.round(rows / 2 - f * izz * y / ch);
      let I = Math.min(1, L / 1.35) * (0.45 + 0.55 * fog(zc));
      writeCell(cx2, cy2, izz, I);
    }
  }

  function drawSeg(x0, y0, zc0, x1, y1, zc1, I0, I1, f) {
    // отсечение ближней плоскости
    if (zc0 < NEAR && zc1 < NEAR) return;
    if (zc0 < NEAR || zc1 < NEAR) {
      const u = (NEAR - zc0) / (zc1 - zc0);
      if (zc0 < NEAR) {
        x0 += (x1 - x0) * u; y0 += (y1 - y0) * u; I0 += (I1 - I0) * u; zc0 = NEAR;
      } else {
        x1 += (x0 - x1) * (1 - u); y1 += (y0 - y1) * (1 - u); I1 += (I0 - I1) * (1 - u); zc1 = NEAR;
      }
    }
    const iz0 = 1 / zc0;
    const iz1 = 1 / zc1;
    const px0 = cols / 2 + (f * iz0 * x0) / cw;
    const py0 = rows / 2 - (f * iz0 * y0) / ch;
    const px1 = cols / 2 + (f * iz1 * x1) / cw;
    const py1 = rows / 2 - (f * iz1 * y1) / ch;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(px1 - px0), Math.abs(py1 - py0))));
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const ix = Math.round(px0 + (px1 - px0) * u);
      const iy = Math.round(py0 + (py1 - py0) * u);
      if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;
      const i = iy * cols + ix;
      const izz = iz0 + (iz1 - iz0) * u;
      if (izz <= zbuf[i]) continue;
      zbuf[i] = izz;
      const I = I0 + (I1 - I0) * u;
      chars[i] = charOf(I);
      keys[i] = keyOf(I);
    }
  }

  function renderWire(shape, rot, f) {
    const { V, E, F } = shape;
    const rv = V.map((v) => rot(v[0], v[1], v[2]));
    // 1) грани → только глубина (чтобы рёбра прятали заднюю сторону).
    //    Плотно: по bbox проекции в ячейках, иначе задние рёбра «просачиваются».
    for (const face of F) {
      const p0 = rv[face[0]];
      const p1 = rv[face[1]];
      const p2 = rv[face[2]];
      const p3 = rv[face[3]];
      const proj = (p) => {
        const zc = p[2] + CAM_Z;
        const izz = zc >= NEAR ? 1 / zc : 0;
        return [
          cols / 2 + (f * izz * p[0]) / cw,
          rows / 2 - (f * izz * p[1]) / ch,
          izz,
        ];
      };
      const s0 = proj(p0);
      const s1 = proj(p1);
      const s2 = proj(p2);
      const s3 = proj(p3);
      if (!s0[2] && !s1[2] && !s2[2] && !s3[2]) continue;
      const minX = Math.min(s0[0], s1[0], s2[0], s3[0]);
      const maxX = Math.max(s0[0], s1[0], s2[0], s3[0]);
      const minY = Math.min(s0[1], s1[1], s2[1], s3[1]);
      const maxY = Math.max(s0[1], s1[1], s2[1], s3[1]);
      const steps = Math.max(2, Math.min(64, Math.ceil(Math.max(maxX - minX, maxY - minY))));
      for (let a = 0; a <= steps; a++) {
        const u = a / steps;
        for (let b = 0; b <= steps; b++) {
          const v = b / steps;
          const ax = s0[0] + (s1[0] - s0[0]) * u;
          const ay = s0[1] + (s1[1] - s0[1]) * u;
          const az = s0[2] + (s1[2] - s0[2]) * u;
          const bx = s3[0] + (s2[0] - s3[0]) * u;
          const by = s3[1] + (s2[1] - s3[1]) * u;
          const bz = s3[2] + (s2[2] - s3[2]) * u;
          const izz = (az + (bz - az) * v) * 0.97; // грани «глубже» рёбер
          if (izz <= 0) continue;
          const cx2 = Math.round(ax + (bx - ax) * v);
          const cy2 = Math.round(ay + (by - ay) * v);
          if (cx2 < 0 || cx2 >= cols || cy2 < 0 || cy2 >= rows) continue;
          const i = cy2 * cols + cx2;
          if (izz > zbuf[i]) zbuf[i] = izz;
        }
      }
    }
    // 2) рёбра с z-тестом
    for (const [a, b] of E) {
      const p0 = rv[a];
      const p1 = rv[b];
      const zc0 = p0[2] + CAM_Z;
      const zc1 = p1[2] + CAM_Z;
      const I0 = 0.42 + 0.5 * fog(Math.max(zc0, zc1));
      const I1 = 0.42 + 0.5 * fog(Math.min(zc0, zc1));
      drawSeg(p0[0], p0[1], zc0, p1[0], p1[1], zc1, I0, I1, f);
    }
  }

  function renderWave(t, rot, f) {
    // высоты: две волны, перекрёстно
    for (let i = 0; i < GW * GD; i++) {
      const x = waveXZ[i * 2];
      const z = waveXZ[i * 2 + 1];
      waveY[i] =
        0.5 * Math.sin(x * 1.45 + t * 1.15) * Math.cos(z * 1.2 - t * 0.9) +
        0.16 * Math.sin((x + z) * 2.3 - t * 1.7);
    }
    let min = Infinity;
    let max = -Infinity;
    for (const y of waveY) {
      if (y < min) min = y;
      if (y > max) max = y;
    }
    const span = max - min || 1;
    const pt = (i) => {
      const x = waveXZ[i * 2];
      const z = waveXZ[i * 2 + 1];
      const y = waveY[i];
      const I = 0.24 + 0.66 * ((y - min) / span);
      return [x, y, z, I];
    };
    for (let iz = 0; iz < GD; iz++) {
      for (let ix = 0; ix < GW - 1; ix++) {
        const a = pt(iz * GW + ix);
        const b = pt(iz * GW + ix + 1);
        const ra = rot(a[0], a[1], a[2]);
        const rb = rot(b[0], b[1], b[2]);
        drawSeg(ra[0], ra[1], ra[2] + CAM_Z, rb[0], rb[1], rb[2] + CAM_Z, a[3], b[3], f);
      }
    }
    for (let ix = 0; ix < GW; ix++) {
      for (let iz = 0; iz < GD - 1; iz++) {
        const a = pt(iz * GW + ix);
        const b = pt((iz + 1) * GW + ix);
        const ra = rot(a[0], a[1], a[2]);
        const rb = rot(b[0], b[1], b[2]);
        drawSeg(ra[0], ra[1], ra[2] + CAM_Z, rb[0], rb[1], rb[2] + CAM_Z, a[3], b[3], f);
      }
    }
  }

  // ── контур: сглаживаем глубину, ловим структурные ступени ─
  // Ячейка заметно ближе соседа (22%+) — обводим яркой '@':
  // передняя и задняя стороны объекта не сливаются в кашу
  let zsmCache = null;
  function outlineDepth() {
    if (!zsmCache || zsmCache.length !== n) zsmCache = new Float32Array(n);
    const zsm = zsmCache;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (keys[i] < 0) {
          zsm[i] = 0;
          continue;
        }
        let sum = zbuf[i];
        let cnt = 1;
        if (x > 0 && keys[i - 1] >= 0) { sum += zbuf[i - 1]; cnt++; }
        if (x + 1 < cols && keys[i + 1] >= 0) { sum += zbuf[i + 1]; cnt++; }
        if (y > 0 && keys[i - cols] >= 0) { sum += zbuf[i - cols]; cnt++; }
        if (y + 1 < rows && keys[i + cols] >= 0) { sum += zbuf[i + cols]; cnt++; }
        zsm[i] = sum / cnt;
      }
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (keys[i] < 0 || zsm[i] <= 0) continue;
        let edge = false;
        // сглаженная глубина своей ячейки против «сырого» соседа:
        // шум гасится, структурные ступени (пересечения) остаются
        if (x + 1 < cols && keys[i + 1] >= 0 && zsm[i] > zbuf[i + 1] * 1.22) edge = true;
        if (!edge && y + 1 < rows && keys[i + cols] >= 0 && zsm[i] > zbuf[i + cols] * 1.22) edge = true;
        if (edge) {
          chars[i] = '@';
          keys[i] = 0;
        }
      }
    }
  }

  // ── публичный API ───────────────────────────────────────
  function draw(shapeKey, t, yaw, pitch) {
    const shape = shapes[shapeKey] || shapes.torus;
    clear();
    const rot = makeRot(yaw, pitch);
    const f = fitF(shape.bound, shapeKey);
    if (shape.kind === 'points') {
      renderPoints(shape.pts, rot, f);
      outlineDepth();
    } else if (shape.kind === 'wire') renderWire(shape, rot, f);
    else renderWave(t, rot, f);
    return { chars, keys };
  }

  return { shapes: Object.keys(shapes), draw };
}
