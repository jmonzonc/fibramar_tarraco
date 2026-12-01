'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { loftGeometry, loftCap, nameCanvas, sheerZ, uOfX, type Section } from './hull';

/**
 * Five tiers above the main deck, stepped back aft into open terraces, after QUATTROELLE:
 * dark glass bands under thin white fascias, wide overhanging decks, and the inverted
 * "F1 air-scoop" funnel/mast on the sun deck.
 */
type Tier = {
  /** floor level */
  y: number;
  /** wall height */
  h: number;
  /** aft wall, start of the rounded nose, tip of the nose */
  xa: number;
  nose: number;
  xf: number;
  /** where the front starts to rake back */
  rake: number;
  hw: number;
  /** overhanging deck slab above this tier's floor (none for the main deck: that is the hull) */
  slab?: { xa: number; nose: number; xf: number; w: number };
  glass: [number, number];
};

const FLOOR = 0.565;
const LEVEL = 0.34;

export const TIERS: Tier[] = [
  // main deck
  { y: FLOOR, h: 0.3, xa: -3.0, nose: 0.9, xf: 2.2, rake: 1.25, hw: 0.64, glass: [0.12, 0.84] },
  // upper deck
  { y: FLOOR + LEVEL, h: 0.3, xa: -2.55, nose: 0.6, xf: 1.88, rake: 1.0, hw: 0.63, slab: { xa: -3.62, nose: 0.85, xf: 2.12, w: 0.715 }, glass: [0.14, 0.82] },
  // bridge deck: wheelhouse forward, infinity pool on the aft terrace
  { y: FLOOR + LEVEL * 2, h: 0.3, xa: -2.0, nose: 0.45, xf: 1.58, rake: 0.72, hw: 0.6, slab: { xa: -3.1, nose: 0.6, xf: 1.84, w: 0.695 }, glass: [0.16, 0.86] },
  // owner's deck: 180° views forward
  { y: FLOOR + LEVEL * 3, h: 0.29, xa: -1.35, nose: 0.2, xf: 1.3, rake: 0.42, hw: 0.55, slab: { xa: -2.35, nose: 0.35, xf: 1.54, w: 0.65 }, glass: [0.12, 0.88] },
  // sun deck: gym and spa forward, funnel aft
  { y: FLOOR + LEVEL * 4, h: 0.26, xa: -0.15, nose: 0.25, xf: 0.98, rake: 0.4, hw: 0.4, slab: { xa: -1.85, nose: 0.2, xf: 1.22, w: 0.56 }, glass: [0.1, 0.9] },
];

const sectionOf =
  (d: Tier) =>
  (x: number): Section => {
    const q = x > d.nose ? Math.min(1, (x - d.nose) / (d.xf - d.nose)) : 0;
    const plan = Math.sqrt(Math.max(0.0004, 1 - q * q));
    const r = x > d.rake ? Math.min(1, (x - d.rake) / (d.xf - d.rake)) : 0;
    const h = d.h * (1 - 0.62 * Math.pow(r, 1.15));
    const hw = d.hw * plan;
    return { y: d.y, h: Math.max(0.01, h), hw, top: hw * 0.965, n: 9 };
  };

/** t on the loft where the wall reaches height fraction k (port side; starboard is 1 - t). */
const tAt = (k: number, n = 9) => Math.asin(Math.pow(k, n / 2)) / Math.PI;

function slabOutline(s: NonNullable<Tier['slab']>, n = 80) {
  const half = (x: number) => {
    const q = x > s.nose ? Math.min(1, (x - s.nose) / (s.xf - s.nose)) : 0;
    const r = 0.16;
    const aft = x < s.xa + r ? Math.sqrt(Math.max(0, 1 - Math.pow((s.xa + r - x) / r, 2))) : 1;
    return s.w * Math.sqrt(Math.max(0, 1 - q * q)) * (0.82 + 0.18 * aft);
  };
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const x = s.xa + ((s.xf - s.xa) * i) / n;
    pts.push(new THREE.Vector2(x, half(x)));
  }
  for (let i = n; i >= 0; i--) {
    const x = s.xa + ((s.xf - s.xa) * i) / n;
    pts.push(new THREE.Vector2(x, -half(x)));
  }
  return pts;
}

/** Vertical ribbon along a closed plan outline (balustrade glass). */
function ribbon(outline: THREE.Vector2[], y0: number, h: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  outline.forEach((p, i) => {
    pos.push(p.x, y0, p.y, p.x, y0 + h, p.y);
    if (i < outline.length - 1) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function useTopworks(mobile: boolean) {
  return useMemo(() => {
    const nx = mobile ? 50 : 110;
    const nt = mobile ? 36 : 64;
    const tiers = TIERS.map((d) => {
      const sec = sectionOf(d);
      const body = loftGeometry(sec, d.xa, d.xf, nx, nt);
      const cap = loftCap(sec, d.xa, -1);
      const t0 = tAt(d.glass[0]);
      const t1 = tAt(d.glass[1]);
      const glassP = loftGeometry(sec, d.xa, d.xf, nx, 6, { tRange: [t0, t1], xRange: [d.xa + 0.04, d.xf - 0.01], offset: 0.004 });
      const glassS = loftGeometry(sec, d.xa, d.xf, nx, 6, { tRange: [1 - t1, 1 - t0], xRange: [d.xa + 0.04, d.xf - 0.01], offset: 0.004 });
      const aftGlass = loftCap(sec, d.xa, -1, 0.86, 0.0);
      aftGlass.translate(-0.004, 0, 0);
      let slab: THREE.BufferGeometry | null = null;
      let slabTop: THREE.BufferGeometry | null = null;
      let rail: THREE.BufferGeometry | null = null;
      let cap2: THREE.TubeGeometry | null = null;
      if (d.slab) {
        const outline = slabOutline(d.slab);
        const shape = new THREE.Shape(outline);
        const depth = 0.034;
        slab = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2, curveSegments: 12 });
        slab.rotateX(Math.PI / 2);
        slab.translate(0, d.y, 0);
        slabTop = new THREE.ShapeGeometry(shape, 12);
        slabTop.rotateX(-Math.PI / 2);
        slabTop.translate(0, d.y + 0.0075, 0);
        const inset = outline.map((p) => new THREE.Vector2(p.x - Math.sign(p.x - (d.slab!.xa + d.slab!.xf) / 2) * 0.012, p.y * 0.975));
        rail = ribbon(inset, d.y + 0.008, 0.1);
        cap2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(inset.map((p) => new THREE.Vector3(p.x, d.y + 0.11, p.y)), true), 260, 0.0055, 6, true);
      }
      return { body, cap, glassP, glassS, aftGlass, slab, slabTop, rail, cap2 };
    });

    // inverted F1 air-scoop funnel / mast, sitting on the sun deck
    const fy = TIERS[4].y;
    const prof = new THREE.Shape();
    prof.moveTo(-1.62, 0);
    prof.bezierCurveTo(-1.35, 0.16, -1.12, 0.42, -0.98, 0.6);
    prof.lineTo(0.18, 0.67);
    prof.quadraticCurveTo(0.34, 0.66, 0.32, 0.56);
    prof.lineTo(-0.06, 0.44);
    prof.lineTo(-0.22, 0.0);
    prof.closePath();
    const width = 0.34;
    const funnel = new THREE.ExtrudeGeometry(prof, { depth: width, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 6, curveSegments: 32 });
    funnel.translate(0, fy, -width / 2);
    // air intake under the lip, set back into the face
    const intake = new THREE.PlaneGeometry(Math.hypot(0.38, 0.12), width + 0.04);
    intake.rotateX(-Math.PI / 2);
    intake.rotateZ(Math.atan2(0.12, 0.38));
    intake.translate(0.13 + 0.3 * 0.006, fy + 0.5 - 0.95 * 0.006, 0);

    const name = new THREE.CanvasTexture(nameCanvas('FIBRAMAR', 'TARRAGONA'));
    name.colorSpace = THREE.SRGBColorSpace;
    name.anisotropy = 8;

    return { tiers, funnel, intake, fy, name };
  }, [mobile]);
}

export function Topworks({
  mobile,
  mats,
}: {
  mobile: boolean;
  mats: { white: THREE.Material; glass: THREE.Material; steel: THREE.Material; teak: THREE.Material; cushion: THREE.Material; dark: THREE.Material };
}) {
  const g = useTopworks(mobile);
  const local = useMemo(
    () => ({
      balustrade: new THREE.MeshPhysicalMaterial({ color: '#9db4c0', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
      pool: new THREE.MeshPhysicalMaterial({ color: '#2aa7b8', roughness: 0.04, clearcoat: 1, emissive: '#0b5866', emissiveIntensity: 0.55 }),
      pad: new THREE.MeshStandardMaterial({ color: '#6c7479', roughness: 0.85 }),
      intake: new THREE.MeshStandardMaterial({ color: '#0d1216', roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }),
    }),
    [],
  );
  const asideZ = (x: number) => sheerZ(uOfX(x)) + 0.002;
  const fy = g.fy;
  return (
    <group>
      {g.tiers.map((t, i) => (
        <group key={i}>
          <mesh geometry={t.body} material={mats.white} />
          <mesh geometry={t.cap} material={mats.white} />
          <mesh geometry={t.glassP} material={mats.glass} />
          <mesh geometry={t.glassS} material={mats.glass} />
          <mesh geometry={t.aftGlass} material={mats.glass} />
          {t.slab ? <mesh geometry={t.slab} material={mats.white} /> : null}
          {t.slabTop ? <mesh geometry={t.slabTop} material={mats.teak} /> : null}
          {t.rail ? <mesh geometry={t.rail} material={local.balustrade} renderOrder={2} /> : null}
          {t.cap2 ? <mesh geometry={t.cap2} material={mats.steel} /> : null}
        </group>
      ))}

      {/* bridge deck aft: infinity pool on the terrace */}
      <mesh position={[-2.6, TIERS[2].y + 0.016, 0]} material={local.pool}>
        <boxGeometry args={[0.62, 0.012, 0.66]} />
      </mesh>
      {/* sun deck spa, forward of the gym */}
      <mesh position={[1.05, TIERS[4].y + 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} material={local.pool}>
        <circleGeometry args={[0.13, 40]} />
      </mesh>
      {/* sun pads on the sun deck terrace */}
      {[-0.22, 0.22].map((z) => (
        <mesh key={z} position={[-1.68, TIERS[4].y + 0.03, z]} material={mats.cushion}>
          <boxGeometry args={[0.2, 0.035, 0.3]} />
        </mesh>
      ))}

      {/* funnel / mast */}
      <mesh geometry={g.funnel} material={mats.white} />
      <mesh geometry={g.intake} material={local.intake} />
      <group position={[-0.55, fy + 0.72, 0]}>
        {[-0.28, 0.12].map((x, k) => (
          <group key={k} position={[x, 0, 0]}>
            <mesh material={mats.white} position={[0, 0.02, 0]}>
              <cylinderGeometry args={[0.045, 0.05, 0.05, 24]} />
            </mesh>
            <mesh material={mats.white} position={[0, 0.07, 0]}>
              <sphereGeometry args={[k ? 0.075 : 0.09, 32, 16]} />
            </mesh>
          </group>
        ))}
        <mesh material={mats.steel} position={[0.36, 0.17, 0.08]}>
          <cylinderGeometry args={[0.004, 0.006, 0.34, 6]} />
        </mesh>
        <mesh material={mats.steel} position={[0.36, 0.17, -0.08]}>
          <cylinderGeometry args={[0.004, 0.006, 0.34, 6]} />
        </mesh>
        {/* radar scanner */}
        <mesh material={mats.dark} position={[-0.02, 0.05, 0]}>
          <boxGeometry args={[0.03, 0.02, 0.42]} />
        </mesh>
      </group>

      {/* name on the aft quarters, both sides */}
      {[1, -1].map((side) => (
        <mesh key={side} position={[-3.45, 0.47, asideZ(-3.45) * side]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[1.0, 0.25]} />
          <meshStandardMaterial map={g.name} transparent roughness={0.25} metalness={0.5} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}

      {/* foredeck helipad surface */}
      <mesh position={[3.0, 0.708, 0]} rotation={[-Math.PI / 2, 0, 0]} material={local.pad}>
        <circleGeometry args={[0.47, 64]} />
      </mesh>
    </group>
  );
}
