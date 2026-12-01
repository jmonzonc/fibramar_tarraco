import * as THREE from 'three';

/**
 * Displacement megayacht hull, after QUATTROELLE (Lürssen 2013, Nuvolari Lenard):
 * LOA 86.11 m, LWL 73.8 m, beam 13.8 m, draught 3.9 m. Scale: 1 unit ≈ 9.57 m.
 * x: stern(-) → bow(+), y up (waterline 0), z beam.
 */
export const L = 9;
export const B = 0.72;
export const T = 0.41;
/** Hull runs from the transom to the forefoot; the raked stem adds the rest of the LOA. */
export const X0 = -4.34;
export const X1 = 3.7;
const RAKE = 0.8;
const BT = 0.035;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const xOf = (u: number) => X0 + u * (X1 - X0);
export const uOfX = (x: number) => clamp01((x - X0) / (X1 - X0));

/** Flat keel, run rising to an immersed transom, forefoot rising into the bulb. */
export const keelY = (u: number) => -T + (T + 0.03) * Math.pow(sstep(0.24, 0, u), 1.3) + (T - 0.13) * Math.pow(clamp01((u - 0.88) / 0.12), 1.8);

/** Bulwark line: high bow, long level run, stepped down aft to the beach-club deck. */
export const sheerY = (u: number) => {
  const base = 0.66 + 0.36 * Math.pow(clamp01((u - 0.4) / 0.6), 2.1);
  return base - (base - 0.27) * sstep(0.115, 0.035, u);
};
export const deckY = (u: number) => Math.min(sheerY(u) - 0.1, 0.565 + 0.04 * sstep(0.6, 0.78, u));

export const sheerZ = (u: number) => {
  if (u < 0.2) return B * (0.92 + 0.08 * sstep(0, 0.2, u));
  if (u < 0.58) return B;
  return B * Math.pow(Math.max(0, Math.cos(Math.min(1, (u - 0.58) / 0.42) * Math.PI * 0.5)), 0.7);
};
/** Half-breadth at the boot top (waterline): finer forward than the deck, so the bow flares. */
export const chineZ = (u: number) => {
  const aft = u < 0.2 ? 0.88 + 0.12 * sstep(0, 0.2, u) : 1;
  const fwd = u > 0.52 ? Math.pow(Math.max(0, Math.cos(((u - 0.52) / 0.48) * Math.PI * 0.5)), 1.1) : 1;
  return (B - 0.025) * aft * fwd;
};
export const chineY = (_u: number) => 0.04;
/** Section fullness: flat run aft, round bilge amidships, fine V forward. */
const fullness = (u: number) => (u < 0.5 ? 2.7 + 1.6 * ((0.5 - u) / 0.5) : 2.7 - 1.25 * clamp01((u - 0.58) / 0.42));

/** Raked stem: the top of the bow leans forward. */
function rake(u: number, y: number) {
  if (u < 0.8) return 0;
  const k = Math.pow((u - 0.8) / 0.2, 1.4);
  const h = clamp01((y - keelY(u)) / Math.max(0.001, sheerY(u) - keelY(u)));
  return k * RAKE * Math.pow(h, 0.95);
}

/** bottom = antifouling (keel → waterline), rail = boot top, topside = painted side up to the bulwark. */
export type Strip = 'bottom' | 'rail' | 'topside';

/** Point on the starboard half section; s in [0,1] across the strip. */
export function hullPoint(strip: Strip, u: number, s: number, out = new THREE.Vector3()) {
  const cz = chineZ(u);
  const cy = chineY(u);
  let y: number;
  let z: number;
  if (strip === 'bottom') {
    const phi = s * Math.PI * 0.5;
    const e = 2 / fullness(u);
    const ky = keelY(u);
    z = cz * Math.pow(Math.sin(phi), e);
    y = cy - (cy - ky) * Math.pow(Math.cos(phi), e);
  } else if (strip === 'rail') {
    z = cz;
    y = cy + BT * s;
  } else {
    const sz = sheerZ(u);
    y = cy + BT + (sheerY(u) - cy - BT) * s;
    z = cz + (sz - cz) * Math.pow(s, 1.45);
  }
  out.set(xOf(u) + rake(u, y), y, z);
  return out;
}

/** One strip, both sides, as an indexed grid with its own normals. */
export function stripGeometry(strip: Strip, nu: number, ns: number, offset = 0, uRange: [number, number] = [0, 1], sRange: [number, number] = [0, 1], mirror = true) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const sides = mirror ? [1, -1] : [1];
  const local = uRange[0] !== 0 || uRange[1] !== 1 || sRange[0] !== 0 || sRange[1] !== 1;
  let base = 0;
  for (const side of sides) {
    for (let i = 0; i <= nu; i++) {
      const fu = i / nu;
      const u = uRange[0] + (uRange[1] - uRange[0]) * fu;
      for (let j = 0; j <= ns; j++) {
        const fs = j / ns;
        const s = sRange[0] + (sRange[1] - sRange[0]) * fs;
        hullPoint(strip, u, s, p);
        pos.push(p.x, p.y, p.z * side);
        // windows want 0..1 across the patch (mirrored to port so shapes stay bow-forward)
        if (local) uv.push(fu, fs);
        else uv.push(u * L * 0.5, (strip === 'bottom' ? s : strip === 'rail' ? 1 + s * 0.1 : 1.1 + s) * 1.6);
      }
    }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < ns; j++) {
        const a = base + i * (ns + 1) + j;
        const b = a + ns + 1;
        if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    base += (nu + 1) * (ns + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (offset !== 0) {
    const pa = g.attributes.position as THREE.BufferAttribute;
    const na = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      pa.setXYZ(i, pa.getX(i) + na.getX(i) * offset, pa.getY(i) + na.getY(i) * offset, pa.getZ(i) + na.getZ(i) * offset);
    }
    pa.needsUpdate = true;
  }
  return g;
}

/** Bulbous bow, blended into the forefoot. */
export function bulbGeometry(offset = 0) {
  const g = new THREE.SphereGeometry(1, 48, 24);
  const pa = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i);
    // blunt nose, long tail aft into the hull
    const sx = x > 0 ? 0.36 : 0.62;
    pa.setXYZ(i, x * (sx + offset), pa.getY(i) * (0.12 + offset), pa.getZ(i) * (0.1 + offset));
  }
  g.computeVertexNormals();
  g.translate(X1 + 0.12, -0.27, 0);
  return g;
}

/** Transom: closed section at u=0, as a shape in the y/z plane. */
export function transomGeometry() {
  const pts: THREE.Vector2[] = [];
  const p = new THREE.Vector3();
  const sample = (strip: Strip, n: number, side: number, rev = false) => {
    for (let k = 0; k <= n; k++) {
      const s = rev ? 1 - k / n : k / n;
      hullPoint(strip, 0, s, p);
      pts.push(new THREE.Vector2(p.z * side, p.y));
    }
  };
  sample('bottom', 16, 1);
  sample('rail', 2, 1);
  sample('topside', 12, 1);
  sample('topside', 12, -1, true);
  sample('rail', 2, -1, true);
  sample('bottom', 16, -1, true);
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
  g.rotateY(-Math.PI / 2);
  g.translate(X0, 0, 0);
  return g;
}

/** Main deck inside the bulwarks. */
export function deckGeometry() {
  const n = 80;
  const pts: THREE.Vector2[] = [];
  const inset = 0.03;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 0.985;
    pts.push(new THREE.Vector2(xOf(u) + rake(u, deckY(u)), Math.max(0.01, sheerZ(u) - inset)));
  }
  for (let i = n; i >= 0; i--) {
    const u = (i / n) * 0.985;
    pts.push(new THREE.Vector2(xOf(u) + rake(u, deckY(u)), -Math.max(0.01, sheerZ(u) - inset)));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts), 60);
  g.rotateX(Math.PI / 2);
  const pa = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const u = uOfX(pa.getX(i));
    const z = pa.getZ(i);
    pa.setY(i, deckY(u) + 0.004);
    uv.setXY(i, pa.getX(i) * 1.6, z * 1.6);
  }
  g.computeVertexNormals();
  return g;
}

/** Curve along the bulwark top, raised by h, from u0 to u1 on one side. */
export function sheerCurve(h: number, side: number, u0 = 0.02, u1 = 0.97, inset = 0.04) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const u = u0 + ((u1 - u0) * i) / 60;
    const y = sheerY(u) + h;
    pts.push(new THREE.Vector3(xOf(u) + rake(u, sheerY(u)), y, (sheerZ(u) - inset) * side));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/** Waterline outline (starboard), sampled where the hull crosses y = wl. */
export function waterline(wl = 0, n = 90) {
  const out: THREE.Vector2[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 0.985;
    let best = 0;
    let bx = xOf(u);
    let found = false;
    let prevY = -Infinity;
    let prevZ = 0;
    let prevX = 0;
    for (const strip of ['bottom', 'rail', 'topside'] as Strip[]) {
      for (let k = 0; k <= 24; k++) {
        hullPoint(strip, u, k / 24, p);
        if (!found && prevY > -Infinity && prevY <= wl && p.y >= wl) {
          const f = (wl - prevY) / Math.max(1e-5, p.y - prevY);
          best = prevZ + (p.z - prevZ) * f;
          bx = prevX + (p.x - prevX) * f;
          found = true;
        }
        prevY = p.y;
        prevZ = p.z;
        prevX = p.x;
      }
    }
    if (found) out.push(new THREE.Vector2(bx, best));
  }
  return out;
}

/* ---------- procedural textures ---------- */

export function weaveCanvas(kind: 'carbon' | 'kevlar' | 'glass', size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const P = {
    carbon: { gap: '#050506', lo: '#0d0f11', mid: '#23272b', hi: '#5b6269', n: 24, tw: true },
    kevlar: { gap: '#5c4004', lo: '#9a720f', mid: '#d0a431', hi: '#f7dc85', n: 24, tw: true },
    glass: { gap: '#8fb0a6', lo: '#b7d2c9', mid: '#d3e6df', hi: '#f4faf7', n: 28, tw: false },
  }[kind];
  const s = size / P.n;
  g.fillStyle = P.gap;
  g.fillRect(0, 0, size, size);
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < P.n; i++)
    for (let j = 0; j < P.n; j++) {
      // 2x2 twill: the over/under pattern steps one tow per row
      const warp = P.tw ? ((i - j) % 4 + 4) % 4 < 2 : (i + j) % 2 === 0;
      const x = i * s;
      const y = j * s;
      const inset = s * 0.06;
      const gr = warp ? g.createLinearGradient(x, 0, x + s, 0) : g.createLinearGradient(0, y, 0, y + s);
      gr.addColorStop(0, P.lo);
      gr.addColorStop(0.3, P.mid);
      gr.addColorStop(0.5, P.hi);
      gr.addColorStop(0.7, P.mid);
      gr.addColorStop(1, P.lo);
      g.fillStyle = gr;
      g.fillRect(x + (warp ? inset : 0), y + (warp ? 0 : inset), s - (warp ? inset * 2 : 0), s - (warp ? 0 : inset * 2));
      // filaments along the tow
      g.globalAlpha = 0.22;
      g.lineWidth = 0.6;
      for (let k = 1; k < 9; k++) {
        g.strokeStyle = rnd() > 0.5 ? P.hi : P.lo;
        g.beginPath();
        if (warp) {
          g.moveTo(x + (k * s) / 9, y);
          g.lineTo(x + (k * s) / 9, y + s);
        } else {
          g.moveTo(x, y + (k * s) / 9);
          g.lineTo(x + s, y + (k * s) / 9);
        }
        g.stroke();
      }
      // tow ends dip under the crossing tow
      g.globalAlpha = 0.35;
      const sh = warp ? g.createLinearGradient(0, y, 0, y + s) : g.createLinearGradient(x, 0, x + s, 0);
      sh.addColorStop(0, P.gap);
      sh.addColorStop(0.12, 'rgba(0,0,0,0)');
      sh.addColorStop(0.88, 'rgba(0,0,0,0)');
      sh.addColorStop(1, P.gap);
      g.fillStyle = sh;
      g.fillRect(x, y, s, s);
      g.globalAlpha = 1;
    }
  return cv;
}

export function teakCanvas(size = 1024) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const planks = 16;
  const h = size / planks;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < planks; i++) {
    const tone = 150 + rnd() * 30;
    g.fillStyle = `rgb(${tone},${tone * 0.76},${tone * 0.52})`;
    g.fillRect(0, i * h, size, h);
    for (let k = 0; k < 40; k++) {
      g.strokeStyle = `rgba(80,50,25,${0.05 + rnd() * 0.08})`;
      g.lineWidth = 1 + rnd() * 2;
      g.beginPath();
      const yy = i * h + rnd() * h;
      g.moveTo(0, yy);
      g.bezierCurveTo(size * 0.3, yy + rnd() * 6 - 3, size * 0.6, yy + rnd() * 6 - 3, size, yy + rnd() * 4 - 2);
      g.stroke();
    }
    g.fillStyle = '#1b1612';
    g.fillRect(0, i * h + h - 4, size, 4);
    const butt = rnd() * size;
    g.fillRect(butt, i * h, 4, h);
  }
  return cv;
}


const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Shot-blasted steel plating with butt and seam welds (the bare hull under the paint system). */
export function steelCanvas(size = 1024) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const rnd = rng(19);
  g.fillStyle = '#8b9197';
  g.fillRect(0, 0, size, size);
  // blast profile: dense fine speckle
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 46;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n + 2;
  }
  g.putImageData(img, 0, 0);
  // plates: long strakes, staggered butts
  const rows = 4;
  const h = size / rows;
  for (let r = 0; r < rows; r++) {
    g.fillStyle = `rgba(${120 + rnd() * 30},${126 + rnd() * 30},${132 + rnd() * 30},0.18)`;
    g.fillRect(0, r * h, size, h);
  }
  const weld = (x0: number, y0: number, x1: number, y1: number) => {
    g.strokeStyle = 'rgba(70,72,74,0.9)';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = 'rgba(190,196,200,0.55)';
    g.lineWidth = 2;
    const n = Math.hypot(x1 - x0, y1 - y0) / 6;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      g.beginPath();
      if (x0 === x1) g.arc(x, y, 3.2, Math.PI * 0.1, Math.PI * 0.9);
      else g.arc(x, y, 3.2, Math.PI * 0.6, Math.PI * 1.4);
      g.stroke();
    }
  };
  for (let r = 1; r < rows; r++) weld(0, r * h, size, r * h);
  for (let r = 0; r < rows; r++) {
    const bx = ((r % 2) * 0.5 + 0.25) * size;
    weld(bx, r * h, bx, (r + 1) * h);
  }
  return cv;
}

/** Faired filler: warm compound with longboard sanding marks and guide-coat ghosts. */
export function fairingCanvas(size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const rnd = rng(23);
  g.fillStyle = '#d9ccb2';
  g.fillRect(0, 0, size, size);
  g.globalAlpha = 0.08;
  for (let k = 0; k < 900; k++) {
    g.strokeStyle = rnd() > 0.5 ? '#ffffff' : '#8f8168';
    g.lineWidth = 0.5 + rnd();
    const y = rnd() * size;
    const x = rnd() * size;
    g.beginPath();
    g.moveTo(x - 60, y - 18);
    g.lineTo(x + 60, y + 18);
    g.stroke();
  }
  g.globalAlpha = 0.16;
  for (let k = 0; k < 14; k++) {
    g.fillStyle = '#4b4c52';
    g.beginPath();
    g.ellipse(rnd() * size, rnd() * size, 10 + rnd() * 40, 3 + rnd() * 8, 0.3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return cv;
}

/** Foredeck touch-and-go helipad marking. */
export function helipadCanvas(size = 1024) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const c = size / 2;
  g.clearRect(0, 0, size, size);
  g.strokeStyle = 'rgba(246,247,245,0.95)';
  g.lineWidth = size * 0.022;
  g.beginPath();
  g.arc(c, c, size * 0.46, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = size * 0.012;
  g.setLineDash([size * 0.04, size * 0.03]);
  g.beginPath();
  g.arc(c, c, size * 0.4, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(246,247,245,0.95)';
  const w = size * 0.07;
  const hh = size * 0.3;
  // "H", read from the bow towards the bridge
  g.fillRect(c - hh / 2, c - size * 0.13, hh, w);
  g.fillRect(c - hh / 2, c + size * 0.13 - w, hh, w);
  g.fillRect(c - w * 0.9, c - size * 0.13, w * 1.8, size * 0.26);
  return cv;
}

/** Nuvolari Lenard "sugar-scoop" window: a long dark sweep that rises and tapers towards the bow. */
export function scoopMask(size = 1024) {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size / 4;
  const W = cv.width;
  const H = cv.height;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff';
  // canvas y is flipped against the strip's s (s=0 at the bottom)
  const Y = (s: number) => H * (1 - s);
  g.beginPath();
  g.moveTo(W * 0.02, Y(0.52));
  g.bezierCurveTo(W * 0.02, Y(0.12), W * 0.12, Y(0.06), W * 0.3, Y(0.1));
  g.bezierCurveTo(W * 0.6, Y(0.18), W * 0.86, Y(0.46), W * 0.985, Y(0.74));
  g.bezierCurveTo(W * 0.995, Y(0.8), W * 0.97, Y(0.84), W * 0.92, Y(0.82));
  g.bezierCurveTo(W * 0.7, Y(0.8), W * 0.3, Y(0.88), W * 0.1, Y(0.9));
  g.bezierCurveTo(W * 0.03, Y(0.9), W * 0.02, Y(0.8), W * 0.02, Y(0.52));
  g.fill();
  return cv;
}

/** Row of crew-area portholes. */
export function portholeMask(count = 9, size = 1024) {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size / 16;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#fff';
  const r = cv.height * 0.38;
  for (let k = 0; k < count; k++) {
    g.beginPath();
    g.arc(((k + 0.5) / count) * cv.width, cv.height / 2, r, 0, Math.PI * 2);
    g.fill();
  }
  return cv;
}

/** Repair decal frames on a painted steel hull. stage: 0 impact, 1 ground to metal, 2 epoxy + filler, 3 faired, 4 finished (transparent). */
export function repairFrame(stage: number, size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const c = size / 2;
  const rnd = rng(11 + stage);
  const soft = (r: number, col: string, feather: number, sx = 1) => {
    g.save();
    g.translate(c, c);
    g.scale(sx, 1);
    const gr = g.createRadialGradient(0, 0, Math.max(0, r - feather), 0, 0, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  if (stage === 0) {
    // dent shading, a long scrape and chipped paint down to the primer
    soft(170, 'rgba(0,0,0,0.42)', 140, 1.5);
    g.save();
    g.translate(c, c);
    g.rotate(-0.12);
    // black fender / quay rubber smeared along the scrape
    for (let k = 0; k < 18; k++) {
      g.strokeStyle = `rgba(16,18,20,${0.18 + rnd() * 0.3})`;
      g.lineWidth = 4 + rnd() * 14;
      g.lineCap = 'round';
      const y = (rnd() - 0.5) * 60;
      g.beginPath();
      g.moveTo(-230 + rnd() * 60, y);
      g.quadraticCurveTo(0, y + (rnd() - 0.5) * 20, 230 - rnd() * 60, y + (rnd() - 0.5) * 14);
      g.stroke();
    }
    for (let k = 0; k < 26; k++) {
      const x = -170 + rnd() * 340;
      const y = (rnd() - 0.5) * 34;
      g.fillStyle = `rgba(${118 + rnd() * 20},${128 + rnd() * 16},${124 + rnd() * 12},0.95)`;
      g.beginPath();
      for (let v = 0; v < 7; v++) {
        const aa = (v / 7) * Math.PI * 2;
        const rr = 4 + rnd() * 14;
        g.lineTo(x + Math.cos(aa) * rr * 1.8, y + Math.sin(aa) * rr * 0.6);
      }
      g.fill();
    }
    g.strokeStyle = 'rgba(70,74,78,0.85)';
    for (let k = 0; k < 9; k++) {
      g.lineWidth = 1 + rnd() * 2.5;
      const y = (rnd() - 0.5) * 30;
      g.beginPath();
      g.moveTo(-190 + rnd() * 30, y);
      g.lineTo(190 - rnd() * 30, y + (rnd() - 0.5) * 8);
      g.stroke();
    }
    // bare metal and early rust bloom at the deepest point
    g.fillStyle = 'rgba(170,176,180,1)';
    g.beginPath();
    g.ellipse(18, 2, 46, 10, 0, 0, Math.PI * 2);
    g.fill();
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(${140 + rnd() * 40},${70 + rnd() * 20},30,${0.4 + rnd() * 0.4})`;
      g.beginPath();
      g.arc(18 + (rnd() - 0.5) * 80, (rnd() - 0.5) * 16, 1 + rnd() * 4, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    return cv;
  }
  if (stage >= 4) return cv;
  // feathered sanding: topcoat → primer rings → bright blasted steel
  soft(232, 'rgba(228,230,228,1)', 16, 1.05);
  soft(212, 'rgba(196,201,204,1)', 18, 1.05);
  soft(186, 'rgba(126,136,132,1)', 22, 1.05);
  soft(160, 'rgba(176,182,186,1)', 26, 1.05);
  g.globalAlpha = 0.2;
  for (let k = 0; k < 90; k++) {
    g.strokeStyle = rnd() > 0.5 ? '#ffffff' : '#5c6266';
    g.beginPath();
    g.arc(c + (rnd() - 0.5) * 140, c + (rnd() - 0.5) * 140, 14 + rnd() * 70, rnd() * 6, rnd() * 6 + 1.5);
    g.stroke();
  }
  g.globalAlpha = 1;
  if (stage >= 2) {
    // epoxy primer on the metal, then filler spread proud of the surface
    soft(170, 'rgba(118,132,124,1)', 14, 1.05);
    soft(150, 'rgba(214,201,176,1)', 30, 1.1);
    g.globalAlpha = 0.25;
    g.strokeStyle = '#a8977a';
    for (let k = 0; k < 40; k++) {
      g.beginPath();
      const y = c - 120 + rnd() * 240;
      g.moveTo(c - 150, y);
      g.quadraticCurveTo(c, y + (rnd() - 0.5) * 30, c + 150, y + (rnd() - 0.5) * 10);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  if (stage >= 3) {
    // faired flush, with guide coat left in the last low spots, then high-build primer
    soft(226, 'rgba(206,210,212,1)', 34, 1.05);
    g.globalAlpha = 0.14;
    g.strokeStyle = '#ffffff';
    for (let k = 0; k < 160; k++) {
      const yy = rnd() * size;
      g.beginPath();
      g.moveTo(c - 220, yy - 40);
      g.lineTo(c + 220, yy + 40);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in';
    soft(230, 'rgba(0,0,0,1)', 34, 1.05);
    g.globalCompositeOperation = 'source-over';
  }
  return cv;
}

/** Rounded-rect alpha mask for hull windows. */
export function windowMask(size = 256) {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size / 4;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#fff';
  const r = cv.height / 2 - 4;
  g.beginPath();
  g.roundRect(4, 4, cv.width - 8, cv.height - 8, r);
  g.fill();
  return cv;
}

/* ---------- lofted superstructure ---------- */

export type Section = { y: number; h: number; hw: number; top: number; n: number };

/**
 * Loft a rounded, tumblehomed section (superellipse top half) along x.
 * theta runs from PI (port foot) over the roof to 0 (starboard foot).
 */
export function loftGeometry(
  section: (x: number) => Section,
  x0: number,
  x1: number,
  nx: number,
  nt: number,
  opts: { tRange?: [number, number]; xRange?: [number, number]; offset?: number } = {},
) {
  const [ta, tb] = opts.tRange ?? [0, 1];
  const [xa, xb] = opts.xRange ?? [x0, x1];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= nx; i++) {
    const x = xa + ((xb - xa) * i) / nx;
    const s = section(x);
    for (let j = 0; j <= nt; j++) {
      const t = ta + ((tb - ta) * j) / nt;
      const th = Math.PI * (1 - t);
      const c = Math.cos(th);
      const sn = Math.sin(th);
      const e = 2 / s.n;
      const k = Math.pow(Math.abs(sn), e);
      const yy = s.y + s.h * k;
      const w = s.hw + (s.top - s.hw) * k;
      const zz = Math.sign(c) * Math.pow(Math.abs(c), e) * w;
      pos.push(x, yy, zz);
      uv.push((x - x0) / (x1 - x0), t);
    }
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nt; j++) {
      const a = i * (nt + 1) + j;
      const b = a + nt + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (opts.offset) {
    const pa = g.attributes.position as THREE.BufferAttribute;
    const na = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++)
      pa.setXYZ(i, pa.getX(i) + na.getX(i) * opts.offset, pa.getY(i) + na.getY(i) * opts.offset, pa.getZ(i) + na.getZ(i) * opts.offset);
  }
  return g;
}

/** Cap a loft at x with its section outline (faces -x by default). */
export function loftCap(section: (x: number) => Section, x: number, facing: 1 | -1 = -1, scale = 1, lift = 0) {
  const s = section(x);
  const pts: THREE.Vector2[] = [];
  const e = 2 / s.n;
  for (let j = 0; j <= 40; j++) {
    const th = Math.PI * (1 - j / 40);
    const c = Math.cos(th);
    const k = Math.pow(Math.abs(Math.sin(th)), e);
    const w = s.hw + (s.top - s.hw) * k;
    pts.push(new THREE.Vector2(Math.sign(c) * Math.pow(Math.abs(c), e) * w * scale, s.y + lift + s.h * k * scale));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts), 24);
  g.rotateY(facing < 0 ? -Math.PI / 2 : Math.PI / 2);
  g.translate(x + facing * 0.002, 0, 0);
  return g;
}

export function nameCanvas(text: string, sub: string) {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 256;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, 1024, 256);
  g.fillStyle = '#e9ecea';
  g.textAlign = 'center';
  g.font = '600 112px Archivo, Arial, sans-serif';
  // wide letterspacing like the logo
  const letters = text.split('');
  const spacing = 26;
  let w = 0;
  for (const l of letters) w += g.measureText(l).width + spacing;
  let x = 512 - w / 2;
  g.textAlign = 'left';
  for (const l of letters) {
    g.fillText(l, x, 140);
    x += g.measureText(l).width + spacing;
  }
  g.font = '500 40px Archivo, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText(sub, 512, 214);
  return cv;
}

/** Soft round sprite for particles. */
export function dotCanvas(size = 64) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return cv;
}

/** Grayscale height map from a weave canvas, used as bump for fabrics. */
export function bumpFrom(cv: HTMLCanvasElement) {
  const out = document.createElement('canvas');
  out.width = cv.width;
  out.height = cv.height;
  const g = out.getContext('2d')!;
  g.filter = 'grayscale(1) contrast(1.4)';
  g.drawImage(cv, 0, 0);
  return out;
}
