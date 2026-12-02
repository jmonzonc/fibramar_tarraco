'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Decal, useGLTF } from '@react-three/drei';
import { L, uOfX, hullPoint, repairFrame } from './hull';
import { Emitter } from './effects';
import { LAYER_RANGE, PAINTS, REPAIR_RANGE, clamp, getState, live, wake } from './store';

/** Damage spot: a quay scrape on the starboard bow topside. */
export const DAMAGE_U = 0.62;
export const DAMAGE_S = 0.26;
/** Hull colour as delivered (white), before the paint chapter. */
export const HULL_WHITE = '#f1f2f0';

/** Detailed superyacht model, converted from SketchUp to glTF (meshopt), one mesh per material group. */
export const MODEL_URL = '/models/yacht.glb';
useGLTF.preload(MODEL_URL);

type ModelMats = {
  paintOld: THREE.Material;
  paintNew: THREE.Material;
  antifouling: THREE.Material;
  bootStripe: THREE.Material;
  glass: THREE.Material;
  teak: THREE.Material;
  chrome: THREE.Material;
  white: THREE.Material;
  dark: THREE.Material;
  cushion: THREE.Material;
  pool: THREE.Material;
  accent: THREE.Material;
  repairTex: THREE.Texture;
  inner: THREE.Material[];
};

/** Bake node transforms (quantisation offsets) into float geometry so meshes, raycasts and decals share one space. */
function useYachtGeometries() {
  const gltf = useGLTF(MODEL_URL);
  return useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const out: Record<string, THREE.BufferGeometry> = {};
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.geometry;
      const g = new THREE.BufferGeometry();
      const toFloat = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
        const arr = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) {
          arr[i * 3] = a.getX(i);
          arr[i * 3 + 1] = a.getY(i);
          arr[i * 3 + 2] = a.getZ(i);
        }
        return new THREE.BufferAttribute(arr, 3);
      };
      g.setAttribute('position', toFloat(src.attributes.position));
      if (src.attributes.normal) g.setAttribute('normal', toFloat(src.attributes.normal));
      if (src.index) g.setIndex(src.index.clone());
      g.applyMatrix4(m.matrixWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.computeBoundingSphere();
      out[m.name] = g;
    });
    return out;
  }, [gltf]);
}

function YachtModel({ mats, decal }: { mats: ModelMats; decal: { pos: THREE.Vector3; rot: THREE.Euler } }) {
  const geos = useYachtGeometries();
  const nodes = Object.fromEntries(Object.entries(geos).map(([k, g]) => [k, { geometry: g }])) as Record<string, { geometry: THREE.BufferGeometry }>;
  const pick: Record<string, THREE.Material> = {
    underwater: mats.antifouling,
    boot: mats.bootStripe,
    glass: mats.glass,
    teak: mats.teak,
    steel: mats.chrome,
    white: mats.white,
    dark: mats.dark,
    soft: mats.cushion,
    pool: mats.pool,
    accent: mats.accent,
  };
  return (
    <group>
      {Object.entries(pick).map(([name, m]) =>
        nodes[name] ? <mesh key={name} geometry={nodes[name].geometry} material={m} /> : null,
      )}
      {nodes.paint && (
        <>
          {/* inner coats share the hull surface; outer coats win the depth test and are cut back by scroll */}
          {mats.inner.map((m, i) => (
            <mesh key={i} geometry={nodes.paint.geometry} material={m} />
          ))}
          <mesh geometry={nodes.paint.geometry} material={mats.paintOld} />
          <mesh geometry={nodes.paint.geometry} material={mats.paintNew}>
            <Decal position={decal.pos} rotation={decal.rot} scale={[0.72, 0.36, 0.4]}>
              <meshPhysicalMaterial map={mats.repairTex} transparent polygonOffset polygonOffsetFactor={-16} polygonOffsetUnits={-300} roughness={0.5} clearcoat={0.3} depthWrite={false} />
            </Decal>
          </mesh>
        </>
      )}
    </group>
  );
}

/** Shared with the scene: current spray x and whether a sweep is running. */
export const sweepState = { x: 99, active: false };

/** Where each coat ends once the cutaway is fully open (hull runs x ≈ −4.3 … 4.5, bow at +x). */
const CUT_TO = [2.7, 1.25, -0.2, -1.65];
const CUT_FROM = -L / 2 - 0.6;
const ease = (k: number) => 1 - Math.pow(1 - k, 3);

/** Each coat opens in turn across its slice of the layers chapter; scrubbing back closes them. */
export function cutOf(i: number, p: number) {
  const r = clamp((p - LAYER_RANGE[0]) / (LAYER_RANGE[1] - LAYER_RANGE[0]));
  // all coats close together on the way to the paint chapter
  const close = 1 - clamp((p - (LAYER_RANGE[1] + 0.02)) / 0.06);
  const k = clamp(r * 4.6 - i * 1.05) * close;
  return CUT_FROM + (CUT_TO[i] - CUT_FROM) * ease(k);
}

export function Boat() {
  /* ---------- materials ---------- */
  const mats = useMemo(() => {
    const planeOld = new THREE.Plane(new THREE.Vector3(1, 0, 0), 99);
    const planeNew = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 99);
    const cuts = [0, 1, 2, 3].map(() => new THREE.Plane(new THREE.Vector3(1, 0, 0), -CUT_FROM));
    const coat = (o: THREE.MeshPhysicalMaterialParameters, depth: number) =>
      new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -depth * 3, polygonOffsetUnits: -depth * 60, ...o });
    const paint = () => coat({ color: HULL_WHITE, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.015, envMapIntensity: 1.4 }, 4);
    const paintOld = paint();
    const paintNew = paint();
    paintOld.clippingPlanes = [planeOld, cuts[0]];
    paintNew.clippingPlanes = [planeNew, cuts[0]];
    const inner = [
      coat({ color: '#b4bcc1', roughness: 0.6, clearcoat: 0.1 }, 3),
      coat({ color: '#d8c9ab', roughness: 0.9 }, 2),
      coat({ color: '#6f8279', roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.25 }, 1),
      coat({ color: '#8d949a', metalness: 0.85, roughness: 0.38, envMapIntensity: 1.2 }, 0),
    ];
    inner.forEach((m, i) => {
      if (i < 3) m.clippingPlanes = [cuts[i + 1]];
      m.visible = false;
    });

    const repairCanvas = document.createElement('canvas');
    repairCanvas.width = repairCanvas.height = 512;
    const repairTex = new THREE.CanvasTexture(repairCanvas);
    repairTex.colorSpace = THREE.SRGBColorSpace;

    return {
      planeOld,
      planeNew,
      cuts,
      paintOld,
      paintNew,
      inner,
      antifouling: new THREE.MeshPhysicalMaterial({ color: '#0b141b', roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
      bootStripe: new THREE.MeshPhysicalMaterial({ color: '#1b2430', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
      white: new THREE.MeshPhysicalMaterial({ color: '#f3f4f3', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#0a141a', roughness: 0.03, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.4, side: THREE.DoubleSide }),
      chrome: new THREE.MeshStandardMaterial({ color: '#e6eaed', metalness: 1, roughness: 0.08, envMapIntensity: 1.6 }),
      teak: new THREE.MeshStandardMaterial({ color: '#9b7752', roughness: 0.72 }),
      pool: new THREE.MeshPhysicalMaterial({ color: '#5cc3d4', roughness: 0.05, clearcoat: 1 }),
      accent: new THREE.MeshStandardMaterial({ color: '#8f2a22', roughness: 0.5 }),
      cushion: new THREE.MeshPhysicalMaterial({ color: '#d9d4cb', roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }),
      dark: new THREE.MeshStandardMaterial({ color: '#1a2128', roughness: 0.5, metalness: 0.3 }),
      repairTex,
      repairCanvas,
      repairFrames: [0, 1, 2, 3, 4].map((st) => repairFrame(st)),
    };
  }, []);

  /* ---------- repair decal placement: a point on the real hull, starboard bow ---------- */
  const yachtGeos = useYachtGeometries();
  const decal = useMemo(() => {
    const target = hullPoint('topside', DAMAGE_U, DAMAGE_S, new THREE.Vector3());
    const hull = yachtGeos.paint && new THREE.Mesh(yachtGeos.paint, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const hit = hull && new THREE.Raycaster(new THREE.Vector3(target.x, target.y, 3), new THREE.Vector3(0, 0, -1)).intersectObject(hull, false)[0];
    const pos = hit ? hit.point.clone() : target;
    const n = hit?.face ? hit.face.normal.clone() : new THREE.Vector3(0, 0, 1);
    if (n.z < 0) n.negate();
    const o = new THREE.Object3D();
    o.position.copy(pos);
    o.lookAt(pos.clone().add(n));
    return { pos, rot: o.rotation.clone(), normal: n };
  }, [yachtGeos]);

  const sweep = useRef({ t0: 0, dur: 0, active: false, nonce: 0 });
  const repairDraw = useRef({ frame: -1, blend: -1 });

  useFrame((state) => {
    const now = state.clock.elapsedTime;
    const p = live.smooth;

    // cutaway through the coats
    mats.cuts.forEach((pl, i) => (pl.constant = -cutOf(i, p)));
    const open = cutOf(0, p) > CUT_FROM + 0.01;
    mats.inner.forEach((m) => (m.visible = open));

    // paint sweep on chapter entry or swatch change
    const s = getState();
    const sw = sweep.current;
    if (s.paintNonce !== sw.nonce) {
      sw.nonce = s.paintNonce;
      const target = new THREE.Color(PAINTS[s.paint].hex);
      if (s.paintFromWhite || !target.equals(mats.paintNew.color)) {
        mats.paintOld.color.copy(s.paintFromWhite ? new THREE.Color(HULL_WHITE) : mats.paintNew.color);
        mats.paintNew.color.copy(target);
        sw.t0 = now;
        sw.dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2.4;
        sw.active = true;
      }
    }
    if (sw.active) {
      wake(1.4);
      const k = sw.dur ? clamp((now - sw.t0) / sw.dur) : 1;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const x = -L / 2 - 0.6 + (L + 1.6) * e;
      mats.planeOld.constant = -x;
      mats.planeNew.constant = x;
      sweepState.x = x;
      sweepState.active = k < 1;
      if (k >= 1) {
        sw.active = false;
        mats.paintOld.color.copy(mats.paintNew.color);
      }
    } else {
      mats.planeOld.constant = 99;
      mats.planeNew.constant = 99;
      sweepState.active = false;
    }

    // repair decal frames, cross-faded by scroll
    const r = clamp((p - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));
    const f = r * 4;
    const a = Math.min(3, Math.floor(f));
    const blend = clamp((f - a - 0.55) / 0.45);
    const rd = repairDraw.current;
    if (a !== rd.frame || Math.abs(blend - rd.blend) > 0.01) {
      rd.frame = a;
      rd.blend = blend;
      const ctx = mats.repairCanvas.getContext('2d')!;
      ctx.clearRect(0, 0, 512, 512);
      ctx.globalAlpha = 1 - blend;
      ctx.drawImage(mats.repairFrames[a], 0, 0);
      ctx.globalAlpha = blend;
      ctx.drawImage(mats.repairFrames[a + 1], 0, 0);
      ctx.globalAlpha = 1;
      mats.repairTex.needsUpdate = true;
    }
  });

  const repairT = () => clamp((live.smooth - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));

  return (
    <group>
      <YachtModel mats={mats} decal={decal} />
      {/* sanding dust during the grind-out */}
      <Emitter
        count={400}
        size={0.035}
        life={1.4}
        opacity={0.5}
        gravity={-0.4}
        rate={() => {
          const r = repairT();
          const on = r > 0.2 && r < 0.42;
          if (on) wake(1.5);
          return on ? 200 : 0;
        }}
        spawn={(pp, v) => {
          pp.copy(decal.pos).addScaledVector(decal.normal, 0.02);
          pp.x += (Math.random() - 0.5) * 0.3;
          pp.y += (Math.random() - 0.5) * 0.3;
          v.copy(decal.normal).multiplyScalar(0.4 + Math.random() * 0.8);
          v.x += (Math.random() - 0.5) * 0.8;
          v.y += (Math.random() - 0.2) * 0.6;
        }}
        color={() => new THREE.Color('#e8ede6')}
      />
      {/* spray mist following the paint front, both sides */}
      <Emitter
        count={900}
        size={0.08}
        life={1}
        opacity={0.32}
        gravity={-0.05}
        drag={2.2}
        rate={() => (sweepState.active ? 700 : 0)}
        spawn={(pp, v) => {
          const side = Math.random() > 0.5 ? 1 : -1;
          const sp = hullPoint('topside', uOfX(sweepState.x), Math.random(), pp);
          sp.z = sp.z * side + side * 0.08;
          v.set((Math.random() - 0.5) * 0.4, (Math.random() - 0.3) * 0.25, side * (0.15 + Math.random() * 0.35));
        }}
        color={() => mats.paintNew.color.clone().lerp(new THREE.Color('#ffffff'), 0.35)}
      />
    </group>
  );
}
