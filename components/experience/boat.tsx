'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Decal, Html, useGLTF } from '@react-three/drei';
import { useTranslations } from 'next-intl';
import {
  L,
  X0,
  xOf,
  uOfX,
  sheerY,
  sheerZ,
  hullPoint,
  stripGeometry,
  transomGeometry,
  deckGeometry,
  bulbGeometry,
  sheerCurve,
  steelCanvas,
  fairingCanvas,
  helipadCanvas,
  teakCanvas,
  repairFrame,
  windowMask,
  scoopMask,
  portholeMask,
  bumpFrom,
} from './hull';
import { Topworks } from './topworks';
import { Emitter, Foam } from './effects';
import { LAYERS, PAINTS, REPAIR_RANGE, clamp, getState, live } from './store';

const canvasTex = (c: HTMLCanvasElement, repeat: [number, number] = [1, 1], srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
};

/** Damage spot: a quay scrape on the starboard bow topside. */
export const DAMAGE_U = 0.62;
export const DAMAGE_S = 0.26;
/** Hull colour as delivered (white), before the paint chapter. */
export const HULL_WHITE = '#f1f2f0';
/** Foredeck touch-and-go helipad. */
export const HELIPAD = { x: 2.78, r: 0.4 };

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
          <mesh geometry={nodes.paint.geometry} material={mats.paintOld} />
          <mesh geometry={nodes.paint.geometry} material={mats.paintNew}>
            <Decal position={decal.pos} rotation={decal.rot} scale={[0.72, 0.36, 0.4]}>
              <meshPhysicalMaterial map={mats.repairTex} transparent polygonOffset polygonOffsetFactor={-4} roughness={0.5} clearcoat={0.3} depthWrite={false} />
            </Decal>
          </mesh>
        </>
      )}
    </group>
  );
}

export type BoatPose = { y: number; rotY: number; explode: number; bob: number; inWater: number };

/** Shared with the scene: current spray x and whether a sweep is running. */
export const sweepState = { x: 99, active: false };

export function Boat({ pose, mobile }: { pose: React.MutableRefObject<BoatPose>; mobile: boolean }) {
  const t = useTranslations('experience.layers');
  const group = useRef<THREE.Group>(null);
  const layerRefs = useRef<(THREE.Group | null)[]>([]);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const repairMarker = useRef<HTMLDivElement>(null);
  const NU = mobile ? 90 : 200;

  /* ---------- geometry ---------- */
  const geo = useMemo(() => {
    const shell = (off: number) => [
      stripGeometry('bottom', NU, mobile ? 14 : 28, off),
      stripGeometry('rail', NU, 2, off),
      stripGeometry('topside', NU, mobile ? 16 : 32, off),
      bulbGeometry(off),
    ];
    return {
      layers: LAYERS.map((_, i) => shell(-i * 0.022)),
      transom: transomGeometry(),
      deck: deckGeometry(),
      // lower-deck guest windows, three per side
      windows: [
        [0.3, 0.38],
        [0.4, 0.48],
        [0.5, 0.58],
      ].map((r) => stripGeometry('topside', 30, 6, 0.004, r as [number, number], [0.42, 0.53])),
      // the Nuvolari Lenard sweep forward
      scoop: stripGeometry('topside', 80, 16, 0.004, [0.6, 0.875], [0.5, 0.93]),
      portholes: stripGeometry('topside', 50, 3, 0.004, [0.7, 0.84], [0.27, 0.34]),
    };
  }, [NU, mobile]);

  /* ---------- materials ---------- */
  const mats = useMemo(() => {
    const planeOld = new THREE.Plane(new THREE.Vector3(1, 0, 0), 99);
    const planeNew = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 99);
    const paint = () =>
      new THREE.MeshPhysicalMaterial({
        color: HULL_WHITE,
        roughness: 0.2,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.015,
        envMapIntensity: 1.4,
        specularIntensity: 1,
        side: THREE.DoubleSide,
      });
    const paintOld = paint();
    const paintNew = paint();
    paintOld.clippingPlanes = [planeOld];
    paintNew.clippingPlanes = [planeNew];

    const steelC = steelCanvas(1024);
    const fairC = fairingCanvas(512);
    const teakC = teakCanvas(1024);
    const padTex = new THREE.CanvasTexture(helipadCanvas(1024));
    padTex.colorSpace = THREE.SRGBColorSpace;
    padTex.anisotropy = 8;

    const repairCanvas = document.createElement('canvas');
    repairCanvas.width = repairCanvas.height = 512;
    const repairTex = new THREE.CanvasTexture(repairCanvas);
    repairTex.colorSpace = THREE.SRGBColorSpace;

    const winMask = new THREE.CanvasTexture(windowMask());
    const scoopTex = new THREE.CanvasTexture(scoopMask());
    const portTex = new THREE.CanvasTexture(portholeMask(10));
    const hullGlass = (alphaMap: THREE.Texture) =>
      new THREE.MeshPhysicalMaterial({ color: '#03080b', roughness: 0.02, metalness: 0.5, clearcoat: 1, alphaMap, alphaTest: 0.5, envMapIntensity: 2.4, side: THREE.DoubleSide });

    return {
      planeOld,
      planeNew,
      paintOld,
      paintNew,
      antifouling: new THREE.MeshPhysicalMaterial({ color: '#0b141b', roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
      bootStripe: new THREE.MeshPhysicalMaterial({ color: '#1b2430', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
      primer: new THREE.MeshPhysicalMaterial({ color: '#cdd1d3', roughness: 0.62, clearcoat: 0.1, side: THREE.DoubleSide }),
      fairing: new THREE.MeshStandardMaterial({
        map: canvasTex(fairC, [6, 2]),
        bumpMap: canvasTex(bumpFrom(fairC), [6, 2], false),
        bumpScale: 0.6,
        roughness: 0.88,
        side: THREE.DoubleSide,
      }),
      epoxy: new THREE.MeshPhysicalMaterial({ color: '#7e8b84', roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({
        map: canvasTex(steelC, [5, 2]),
        bumpMap: canvasTex(bumpFrom(steelC), [5, 2], false),
        bumpScale: 1.4,
        metalness: 0.85,
        roughness: 0.42,
        envMapIntensity: 1.2,
        side: THREE.DoubleSide,
      }),
      white: new THREE.MeshPhysicalMaterial({ color: '#f3f4f3', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#0a141a', roughness: 0.03, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.4, side: THREE.DoubleSide }),
      hullWindow: hullGlass(winMask),
      scoopWindow: hullGlass(scoopTex),
      porthole: hullGlass(portTex),
      chrome: new THREE.MeshStandardMaterial({ color: '#e6eaed', metalness: 1, roughness: 0.08, envMapIntensity: 1.6 }),
      helipad: new THREE.MeshStandardMaterial({ map: padTex, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
      padBase: new THREE.MeshStandardMaterial({ color: '#59626a', roughness: 0.82 }),
      teak: new THREE.MeshStandardMaterial({ map: canvasTex(teakC, [1, 1]), bumpMap: canvasTex(bumpFrom(teakC), [1, 1], false), bumpScale: 2, roughness: 0.78 }),
      pool: new THREE.MeshPhysicalMaterial({ color: '#5cc3d4', roughness: 0.05, clearcoat: 1 }),
      accent: new THREE.MeshStandardMaterial({ color: '#8f2a22', roughness: 0.5 }),
      cushion: new THREE.MeshPhysicalMaterial({ color: '#d9d4cb', roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }),
      dark: new THREE.MeshStandardMaterial({ color: '#1a2128', roughness: 0.5, metalness: 0.3 }),
      repairTex,
      repairCanvas,
      repairFrames: [0, 1, 2, 3, 4].map((s) => repairFrame(s)),
    };
  }, []);

  const railGeo = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    // bulwark capping, then the handrail on top of it
    for (const side of [1, -1]) {
      out.push(new THREE.TubeGeometry(sheerCurve(0.004, side, 0.11, 0.975, 0.012), 200, 0.012, 8));
      out.push(new THREE.TubeGeometry(sheerCurve(0.03, side, 0.11, 0.975, 0.02), 200, 0.005, 6));
    }
    return out;
  }, []);

  /** Anchors stowed in hawse pockets, both bows. */
  const anchors = useMemo(() => {
    const p = hullPoint('topside', 0.905, 0.72, new THREE.Vector3());
    return [1, -1].map((side) => ({ pos: [p.x, p.y, p.z * side + 0.004 * side] as [number, number, number], rotY: side > 0 ? -0.35 : Math.PI + 0.35 }));
  }, []);

  /* ---------- repair decal placement: a point on the real hull, starboard bow ---------- */
  const yachtGeos = useYachtGeometries();
  const decal = useMemo(() => {
    const hull = yachtGeos.paint ? new THREE.Mesh(yachtGeos.paint, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })) : undefined;
    const target = hullPoint('topside', DAMAGE_U, DAMAGE_S, new THREE.Vector3());
    if (hull) {
      const ray = new THREE.Raycaster(new THREE.Vector3(target.x, target.y, 3), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(hull, false)[0];
      if (hit && hit.face) {
        const n = hit.face.normal.clone();
        if (n.z < 0) n.negate();
        const o = new THREE.Object3D();
        o.position.copy(hit.point);
        o.lookAt(hit.point.clone().add(n));
        return { pos: hit.point.clone(), rot: o.rotation.clone(), normal: n };
      }
    }
    const p = target;
    const p2 = hullPoint('topside', DAMAGE_U + 0.01, DAMAGE_S, new THREE.Vector3());
    const p3 = hullPoint('topside', DAMAGE_U, DAMAGE_S + 0.02, new THREE.Vector3());
    const n = new THREE.Vector3().subVectors(p2, p).cross(new THREE.Vector3().subVectors(p3, p)).normalize();
    if (n.z < 0) n.negate();
    const o = new THREE.Object3D();
    o.position.copy(p);
    o.lookAt(p.clone().add(n));
    return { pos: p, rot: o.rotation.clone(), normal: n };
  }, [yachtGeos]);

  const sweep = useRef({ t0: 0, dur: 0, active: false, nonce: 0 });
  const repairDraw = useRef({ frame: -1, blend: -1 });

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const p = pose.current;
    const now = state.clock.elapsedTime;
    // a 2,900 GT hull barely moves: slow, small heave and roll
    g.position.y = p.y + Math.sin(now * 0.55) * 0.012 * p.bob;
    g.rotation.set(Math.sin(now * 0.42) * 0.004 * p.bob, p.rotY, Math.sin(now * 0.37 + 1) * 0.003 * p.bob);

    layerRefs.current.forEach((lg, i) => {
      if (!lg) return;
      lg.position.y = -i * 0.56 * p.explode;
      lg.position.x = i * 0.2 * p.explode;
      lg.visible = i === 0 || p.explode > 0.06;
    });

    const lo = clamp((p.explode - 0.55) / 0.4);
    labelRefs.current.forEach((el) => {
      if (el) el.style.opacity = String(lo);
    });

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
      const k = sw.dur ? clamp((now - sw.t0) / sw.dur) : 1;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const x = -L / 2 - 0.6 + (L + 1.6) * e;
      mats.planeOld.constant = -x;
      mats.planeNew.constant = x;
      sweepState.x = x;
      sweepState.active = k < 1;
      // freshly sprayed paint reads wet, then cures to a gloss
      mats.paintNew.clearcoatRoughness = 0.015;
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
    const r = clamp((live.smooth - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));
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
    if (repairMarker.current) repairMarker.current.style.opacity = String(clamp(1 - Math.abs(live.smooth - 0.31) / 0.04));
  });

  const layerMat = [null, mats.primer, mats.fairing, mats.epoxy, mats.steel];
  const repairT = () => clamp((live.smooth - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));

  return (
    <group ref={group}>
      {geo.layers.map((shell, i) => (
        <group key={i} ref={(el) => void (layerRefs.current[i] = el)}>
          {i === 0 ? (
            <>
              <YachtModel mats={mats} decal={decal} />
              <Foam visible={() => pose.current.inWater} />
              {/* sanding dust during the grind-out */}
              <Emitter
                count={500}
                size={0.035}
                life={1.6}
                opacity={0.55}
                gravity={-0.4}
                rate={() => {
                  const r = repairT();
                  return r > 0.2 && r < 0.42 ? 220 : 0;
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
                count={1400}
                size={0.07}
                life={1.1}
                opacity={0.35}
                gravity={-0.05}
                drag={2.2}
                rate={() => (sweepState.active ? 900 : 0)}
                spawn={(pp, v) => {
                  const side = Math.random() > 0.5 ? 1 : -1;
                  const u = uOfX(sweepState.x);
                  const sp = hullPoint('topside', u, Math.random(), pp);
                  sp.z *= side;
                  sp.z += side * 0.08;
                  v.set((Math.random() - 0.5) * 0.4, (Math.random() - 0.3) * 0.25, side * (0.15 + Math.random() * 0.35));
                }}
                color={() => mats.paintNew.color.clone().lerp(new THREE.Color('#ffffff'), 0.35)}
              />
              <Html position={decal.pos} center zIndexRange={[10, 0]}>
                <div ref={repairMarker} className="repair-marker" aria-hidden="true" style={{ opacity: 0 }}>
                  <span />
                </div>
              </Html>
            </>
          ) : (
            shell.slice(0, 3).map((sg, k) => <mesh key={k} geometry={sg} material={layerMat[i]!} />)
          )}
          <Html position={[xOf(0.4), sheerY(0.4) - 0.24 - i * 0.022, sheerZ(0.4)]} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
            <div ref={(el) => void (labelRefs.current[i] = el)} className="layer-label" style={{ opacity: 0 }} aria-hidden="true">
              <i style={{ background: LAYERS[i].swatch }} />
              <span>
                <b>{t(`${LAYERS[i].id}.name`)}</b>
                <small>{t(`${LAYERS[i].id}.desc`)}</small>
              </span>
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
}
