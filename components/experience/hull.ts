import * as THREE from 'three';

/** Motor-yacht hull, ~9 units long. x: stern(-) → bow(+), y up (waterline 0), z beam. */
export const L = 9;
export const B = 1.55;

const ease = (x: number) => Math.min(1, Math.max(0, x));

export const keelY = (u: number) => (u < 0.6 ? -0.55 : -0.55 + 0.95 * Math.pow((u - 0.6) / 0.4, 1.6));
export const sheerY = (u: number) => 0.78 + 0.5 * Math.pow(u, 2.2);
export const sheerZ = (u: number) =>
  u < 0.45 ? B * (0.93 + 0.07 * Math.sin((u / 0.45) * Math.PI * 0.5)) : B * Math.pow(Math.cos(((u - 0.45) / 0.55) * Math.PI * 0.5), 0.62);
export const chineZ = (u: number) => sheerZ(u) * (u < 0.5 ? 0.86 : 0.86 - 0.18 * ((u - 0.5) / 0.5));
export const chineY = (u: number) => Math.min(sheerY(u) - 0.15, -0.04 + 0.42 * Math.pow(Math.max(0, u - 0.45) / 0.55, 2));
const RAIL = 0.075;

/** Stem rake: the top of the bow leans forward. */
function rake(u: number, y: number) {
  if (u < 0.78) return 0;
  const k = Math.pow((u - 0.78) / 0.22, 1.5);
  const h = (y - keelY(u)) / Math.max(0.001, sheerY(u) - keelY(u));
  return k * 0.95 * h;
}

export type Strip = 'bottom' | 'rail' | 'topside';

/** Point on the starboard half section; s in [0,1] across the strip. */
export function hullPoint(strip: Strip, u: number, s: number, out = new THREE.Vector3()) {
  const x0 = (u - 0.5) * L;
  let y: number;
  let z: number;
  const cz = chineZ(u);
  const cy = chineY(u);
  const railW = RAIL * (cz / (B * 0.86));
  if (strip === 'bottom') {
    z = cz * Math.pow(s, 1.04);
    y = keelY(u) + (cy - keelY(u)) * Math.pow(s, 0.97);
  } else if (strip === 'rail') {
    z = cz + railW * s;
    y = cy + 0.012 * Math.sin(s * Math.PI);
  } else {
    const flare = Math.sin(s * Math.PI) * 0.045 * (1 - u * 0.4);
    z = cz + railW + (sheerZ(u) - cz - railW) * s + flare;
    y = cy + (sheerY(u) - cy) * Math.pow(s, 0.92);
  }
  out.set(x0 + rake(u, y), y, z);
  return out;
}

/** One strip, both sides, as an indexed grid with its own normals (crisp chine and rail). */
export function stripGeometry(strip: Strip, nu: number, ns: number, offset = 0, uRange: [number, number] = [0, 1], sRange: [number, number] = [0, 1], mirror = true) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const sides = mirror ? [1, -1] : [1];
  let base = 0;
  for (const side of sides) {
    for (let i = 0; i <= nu; i++) {
      const u = uRange[0] + ((uRange[1] - uRange[0]) * i) / nu;
      for (let j = 0; j <= ns; j++) {
        const s = sRange[0] + ((sRange[1] - sRange[0]) * j) / ns;
        hullPoint(strip, u, s, p);
        pos.push(p.x, p.y, p.z * side);
        uv.push(u * L * 0.5, (strip === 'bottom' ? s : strip === 'rail' ? 1 + s * 0.1 : 1.1 + s) * 1.6);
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
  sample('bottom', 12, 1);
  sample('rail', 2, 1);
  sample('topside', 12, 1);
  sample('topside', 12, -1, true);
  sample('rail', 2, -1, true);
  sample('bottom', 12, -1, true);
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
  g.rotateY(-Math.PI / 2);
  g.translate(-L / 2, 0, 0);
  return g;
}

/** Deck surface following the sheer. */
export function deckGeometry() {
  const n = 60;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push(new THREE.Vector2((u - 0.5) * L + rake(u, sheerY(u)), sheerZ(u) * 0.985));
  }
  for (let i = n; i >= 0; i--) {
    const u = i / n;
    pts.push(new THREE.Vector2((u - 0.5) * L + rake(u, sheerY(u)), -sheerZ(u) * 0.985));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts), 60);
  g.rotateX(Math.PI / 2);
  const pa = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const u = ease(pa.getX(i) / L + 0.5);
    const z = pa.getZ(i);
    pa.setY(i, sheerY(u) + 0.012 - 0.03 * (1 - Math.pow(z / Math.max(0.2, sheerZ(u)), 2)) * -1);
    uv.setXY(i, pa.getX(i) * 0.5, z * 0.5);
  }
  g.computeVertexNormals();
  return g;
}

/** Curve along the sheer, raised by h, from u0 to u1 on one side. */
export function sheerCurve(h: number, side: number, u0 = 0.02, u1 = 0.97, inset = 0.04) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = u0 + ((u1 - u0) * i) / 40;
    const y = sheerY(u) + h;
    pts.push(new THREE.Vector3((u - 0.5) * L + rake(u, sheerY(u)), y, (sheerZ(u) - inset) * side));
  }
  return new THREE.CatmullRomCurve3(pts);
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

/** Repair decal frames. stage: 0 damage, 1 ground, 2 laminate, 3 fairing, 4 finished (transparent). */
export function repairFrame(stage: number, size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const c = size / 2;
  let seed = 11 + stage;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const soft = (r: number, col: string, feather: number) => {
    const gr = g.createRadialGradient(c, c, Math.max(0, r - feather), c, c, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.fill();
  };
  if (stage === 0) {
    // chipped gelcoat + star crack
    for (let k = 0; k < 9; k++) {
      const a = rnd() * Math.PI * 2;
      const d = 10 + rnd() * 40;
      g.fillStyle = `rgba(236,238,232,${0.85 - rnd() * 0.2})`;
      g.beginPath();
      const px = c + Math.cos(a) * d;
      const py = c + Math.sin(a) * d;
      for (let v = 0; v < 6; v++) {
        const aa = (v / 6) * Math.PI * 2;
        const rr = 6 + rnd() * 18;
        g.lineTo(px + Math.cos(aa) * rr, py + Math.sin(aa) * rr);
      }
      g.fill();
    }
    g.fillStyle = 'rgba(28,30,28,0.95)';
    g.beginPath();
    for (let v = 0; v < 10; v++) {
      const aa = (v / 10) * Math.PI * 2;
      const rr = 14 + rnd() * 14;
      g.lineTo(c + Math.cos(aa) * rr, c + Math.sin(aa) * rr);
    }
    g.fill();
    g.strokeStyle = 'rgba(240,242,236,0.9)';
    for (let k = 0; k < 13; k++) {
      let a = rnd() * Math.PI * 2;
      let x = c;
      let y = c;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(x, y);
      const len = 90 + rnd() * 120;
      for (let d = 0; d < len; d += 12) {
        a += (rnd() - 0.5) * 0.5;
        x += Math.cos(a) * 12;
        y += Math.sin(a) * 12;
        g.lineTo(x, y);
        g.lineWidth = Math.max(0.6, 2.2 - d / 80);
      }
      g.stroke();
    }
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(240,242,236,0.55)';
    for (let r = 50; r < 150; r += 34 + rnd() * 20) {
      g.beginPath();
      g.arc(c, c, r, rnd() * 6, rnd() * 6 + 1.2);
      g.stroke();
    }
    return cv;
  }
  if (stage >= 4) return cv;
  // feathered grind-out
  soft(222, 'rgba(236,238,234,1)', 14);
  soft(200, 'rgba(190,214,204,1)', 18);
  soft(160, 'rgba(158,186,174,1)', 26);
  g.globalAlpha = 0.18;
  for (let k = 0; k < 70; k++) {
    g.strokeStyle = rnd() > 0.5 ? '#ffffff' : '#557066';
    g.beginPath();
    g.arc(c + (rnd() - 0.5) * 120, c + (rnd() - 0.5) * 120, 20 + rnd() * 90, rnd() * 6, rnd() * 6 + 1.5);
    g.stroke();
  }
  g.globalAlpha = 1;
  if (stage >= 2) {
    const w = weaveCanvas('glass', 256);
    g.save();
    g.beginPath();
    g.arc(c, c, 196, 0, Math.PI * 2);
    g.clip();
    g.globalAlpha = 0.9;
    for (let x = 0; x < size; x += 128) for (let y = 0; y < size; y += 128) g.drawImage(w, x, y, 128, 128);
    g.globalAlpha = 0.35;
    const gl = g.createLinearGradient(c - 200, c - 200, c + 200, c + 200);
    gl.addColorStop(0, 'rgba(255,255,255,0.9)');
    gl.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.fillRect(0, 0, size, size);
    g.restore();
    g.globalAlpha = 1;
  }
  if (stage >= 3) {
    soft(226, 'rgba(150,154,156,1)', 30);
    g.globalAlpha = 0.12;
    g.strokeStyle = '#ffffff';
    for (let k = 0; k < 160; k++) {
      const yy = rnd() * size;
      g.beginPath();
      g.moveTo(c - 220, yy);
      g.lineTo(c + 220, yy + (rnd() - 0.5) * 40);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in';
    soft(228, 'rgba(0,0,0,1)', 30);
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

/** Waterline outline (starboard), sampled where the hull crosses y = wl. */
export function waterline(wl = 0, n = 90) {
  const out: THREE.Vector2[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 0.985;
    let best = 0;
    let found = false;
    let prevY = -Infinity;
    let prevZ = 0;
    for (const strip of ['bottom', 'rail', 'topside'] as Strip[]) {
      for (let k = 0; k <= 24; k++) {
        hullPoint(strip, u, k / 24, p);
        if (!found && prevY > -Infinity && prevY <= wl && p.y >= wl) {
          const f = (wl - prevY) / Math.max(1e-5, p.y - prevY);
          best = prevZ + (p.z - prevZ) * f;
          found = true;
        }
        prevY = p.y;
        prevZ = p.z;
      }
    }
    if (found) out.push(new THREE.Vector2((u - 0.5) * L, best));
  }
  return out;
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
