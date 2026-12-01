'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Decal, Html } from '@react-three/drei';
import { useTranslations } from 'next-intl';
import {
  L,
  sheerY,
  sheerZ,
  hullPoint,
  stripGeometry,
  transomGeometry,
  deckGeometry,
  sheerCurve,
  weaveCanvas,
  teakCanvas,
  repairFrame,
  windowMask,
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

/** Damage spot on the starboard bow topside. */
const DAMAGE_U = 0.76;
const DAMAGE_S = 0.42;

export type BoatPose = { y: number; rotY: number; explode: number; bob: number; inWater: number };

/** Shared with the scene: current spray x and whether a sweep is running. */
export const sweepState = { x: 99, active: false };

export function Boat({ pose, mobile }: { pose: React.MutableRefObject<BoatPose>; mobile: boolean }) {
  const t = useTranslations('experience.layers');
  const group = useRef<THREE.Group>(null);
  const layerRefs = useRef<(THREE.Group | null)[]>([]);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const repairMarker = useRef<HTMLDivElement>(null);
  const NU = mobile ? 80 : 180;

  /* ---------- geometry ---------- */
  const geo = useMemo(() => {
    const shell = (off: number) => [
      stripGeometry('bottom', NU, mobile ? 12 : 24, off),
      stripGeometry('rail', NU, 3, off),
      stripGeometry('topside', NU, mobile ? 14 : 28, off),
    ];
    return {
      layers: LAYERS.map((_, i) => shell(-i * 0.05)),
      transom: transomGeometry(),
      deck: deckGeometry(),
      windows: [
        stripGeometry('topside', 40, 6, 0.005, [0.27, 0.44], [0.52, 0.7]),
        stripGeometry('topside', 40, 6, 0.005, [0.46, 0.6], [0.54, 0.72]),
      ],
      // two spray strakes along the bottom
      strakes: [0.45, 0.72].map((s) => stripGeometry('bottom', NU, 1, 0.012, [0.32, 0.93], [s, s + 0.025])),
    };
  }, [NU, mobile]);

  /* ---------- materials ---------- */
  const mats = useMemo(() => {
    const planeOld = new THREE.Plane(new THREE.Vector3(1, 0, 0), 99);
    const planeNew = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 99);
    const paint = () =>
      new THREE.MeshPhysicalMaterial({
        color: PAINTS[0].hex,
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

    const carbonC = weaveCanvas('carbon', 1024);
    const kevlarC = weaveCanvas('kevlar', 1024);
    const glassC = weaveCanvas('glass', 1024);
    const teakC = teakCanvas(1024);

    const repairCanvas = document.createElement('canvas');
    repairCanvas.width = repairCanvas.height = 512;
    const repairTex = new THREE.CanvasTexture(repairCanvas);
    repairTex.colorSpace = THREE.SRGBColorSpace;

    const winMask = new THREE.CanvasTexture(windowMask());

    return {
      planeOld,
      planeNew,
      paintOld,
      paintNew,
      antifouling: new THREE.MeshPhysicalMaterial({ color: '#0b141b', roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
      bootStripe: new THREE.MeshPhysicalMaterial({ color: '#f4f5f3', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide }),
      gelcoat: new THREE.MeshPhysicalMaterial({ color: '#f1f3f1', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
      glassFiber: new THREE.MeshPhysicalMaterial({
        map: canvasTex(glassC, [3, 2]),
        bumpMap: canvasTex(bumpFrom(glassC), [3, 2], false),
        bumpScale: 1.2,
        color: '#dcefe7',
        roughness: 0.32,
        clearcoat: 0.6,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
      kevlar: new THREE.MeshPhysicalMaterial({
        map: canvasTex(kevlarC, [3, 2]),
        bumpMap: canvasTex(bumpFrom(kevlarC), [3, 2], false),
        bumpScale: 1.5,
        roughness: 0.36,
        sheen: 0.8,
        sheenRoughness: 0.4,
        sheenColor: new THREE.Color('#ffe08a'),
        anisotropy: 0.6,
        side: THREE.DoubleSide,
      }),
      carbon: new THREE.MeshPhysicalMaterial({
        map: canvasTex(carbonC, [3, 2]),
        bumpMap: canvasTex(bumpFrom(carbonC), [3, 2], false),
        bumpScale: 1.2,
        roughness: 0.18,
        metalness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        anisotropy: 0.85,
        side: THREE.DoubleSide,
      }),
      white: new THREE.MeshPhysicalMaterial({ color: '#f3f4f3', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#0a141a', roughness: 0.03, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.4, side: THREE.DoubleSide }),
      hullWindow: new THREE.MeshPhysicalMaterial({ color: '#03080b', roughness: 0.02, metalness: 0.5, clearcoat: 1, alphaMap: winMask, alphaTest: 0.5, envMapIntensity: 2.4, side: THREE.DoubleSide }),
      sling: new THREE.MeshStandardMaterial({ color: '#2a6f9e', roughness: 0.7, transparent: true, opacity: 0 }),
      steel: new THREE.MeshStandardMaterial({ color: '#e6eaed', metalness: 1, roughness: 0.08, envMapIntensity: 1.6 }),
      teak: new THREE.MeshStandardMaterial({ map: canvasTex(teakC, [1, 1]), bumpMap: canvasTex(bumpFrom(teakC), [1, 1], false), bumpScale: 2, roughness: 0.78 }),
      cushion: new THREE.MeshPhysicalMaterial({ color: '#d9d4cb', roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }),
      dark: new THREE.MeshStandardMaterial({ color: '#1a2128', roughness: 0.5, metalness: 0.3 }),
      repairTex,
      repairCanvas,
      repairFrames: [0, 1, 2, 3, 4].map((s) => repairFrame(s)),
    };
  }, []);

  const railGeo = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    for (const side of [1, -1]) {
      out.push(new THREE.TubeGeometry(sheerCurve(0.44, side, 0.42, 0.975, 0.07), 120, 0.016, 12));
      out.push(new THREE.TubeGeometry(sheerCurve(0.22, side, 0.45, 0.97, 0.07), 120, 0.008, 8));
      out.push(new THREE.TubeGeometry(sheerCurve(0.015, side, 0.0, 1, -0.012), 160, 0.028, 10));
    }
    return out;
  }, []);
  const stanchions = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (const side of [1, -1])
      for (let u = 0.45; u < 0.97; u += 0.058) pts.push([(u - 0.5) * L, sheerY(u) + 0.22, (sheerZ(u) - 0.07) * side]);
    return pts;
  }, []);

  const slingGeo = useMemo(
    () =>
      [0.3, 0.66].map((u) => {
        const pts = [new THREE.Vector3((u - 0.5) * L, 10, -sheerZ(u) * 1.1)];
        const p = new THREE.Vector3();
        for (const [strip, side, rev] of [
          ['topside', -1, true],
          ['rail', -1, true],
          ['bottom', -1, true],
          ['bottom', 1, false],
          ['rail', 1, false],
          ['topside', 1, false],
        ] as const)
          for (let k = 0; k <= 6; k++) {
            hullPoint(strip, u, rev ? 1 - k / 6 : k / 6, p);
            pts.push(new THREE.Vector3(p.x, p.y - 0.035 * Math.sign(-p.y || 1), (p.z + 0.035) * side));
          }
        pts.push(new THREE.Vector3((u - 0.5) * L, 10, sheerZ(u) * 1.1));
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, 0.05, 8);
      }),
    [],
  );

  /* ---------- repair decal placement ---------- */
  const decal = useMemo(() => {
    const p = hullPoint('topside', DAMAGE_U, DAMAGE_S, new THREE.Vector3());
    const p2 = hullPoint('topside', DAMAGE_U + 0.01, DAMAGE_S, new THREE.Vector3());
    const p3 = hullPoint('topside', DAMAGE_U, DAMAGE_S + 0.02, new THREE.Vector3());
    const n = new THREE.Vector3().subVectors(p2, p).cross(new THREE.Vector3().subVectors(p3, p)).normalize();
    if (n.z < 0) n.negate();
    const o = new THREE.Object3D();
    o.position.copy(p);
    o.lookAt(p.clone().add(n));
    return { pos: p, rot: o.rotation.clone(), normal: n };
  }, []);

  const sweep = useRef({ t0: 0, dur: 0, active: false, nonce: 0 });
  const repairDraw = useRef({ frame: -1, blend: -1 });

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const p = pose.current;
    const now = state.clock.elapsedTime;
    g.position.y = p.y + Math.sin(now * 1.1) * 0.04 * p.bob;
    g.rotation.set(Math.sin(now * 0.8) * 0.014 * p.bob, p.rotY, Math.sin(now * 0.9 + 1) * 0.02 * p.bob);

    layerRefs.current.forEach((lg, i) => {
      if (!lg) return;
      lg.position.y = -i * 1.05 * p.explode;
      lg.position.x = i * 0.42 * p.explode;
      lg.visible = i === 0 || p.explode > 0.002;
    });

    const lo = clamp((p.explode - 0.55) / 0.4);
    labelRefs.current.forEach((el) => {
      if (el) el.style.opacity = String(lo);
    });

    const so = clamp(1 - Math.abs(live.smooth - 0.16) / 0.1);
    mats.sling.opacity = so;
    mats.sling.visible = so > 0.01;

    // paint sweep on chapter entry or swatch change
    const s = getState();
    const sw = sweep.current;
    if (s.paintNonce !== sw.nonce) {
      sw.nonce = s.paintNonce;
      const target = new THREE.Color(PAINTS[s.paint].hex);
      if (s.paintFromWhite || !target.equals(mats.paintNew.color)) {
        mats.paintOld.color.copy(s.paintFromWhite ? new THREE.Color('#eef0ee') : mats.paintNew.color);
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

  const layerMat = [null, mats.gelcoat, mats.glassFiber, mats.kevlar, mats.carbon];
  const repairT = () => clamp((live.smooth - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));

  return (
    <group ref={group}>
      {geo.layers.map((shell, i) => (
        <group key={i} ref={(el) => void (layerRefs.current[i] = el)}>
          {i === 0 ? (
            <>
              <mesh geometry={shell[0]} material={mats.antifouling} />
              <mesh geometry={shell[1]} material={mats.bootStripe} />
              <mesh geometry={shell[2]} material={mats.paintOld} />
              <mesh geometry={shell[2]} material={mats.paintNew}>
                <Decal position={decal.pos} rotation={decal.rot} scale={[0.62, 0.62, 0.5]}>
                  <meshPhysicalMaterial
                    map={mats.repairTex}
                    transparent
                    polygonOffset
                    polygonOffsetFactor={-4}
                    roughness={0.5}
                    clearcoat={0.3}
                    depthWrite={false}
                  />
                </Decal>
              </mesh>
              {geo.strakes.map((sg, k) => (
                <mesh key={k} geometry={sg} material={mats.antifouling} />
              ))}
              <mesh geometry={geo.transom} material={mats.paintNew} />
              {geo.windows.map((wg, k) => (
                <mesh key={k} geometry={wg} material={mats.hullWindow} />
              ))}
              <mesh geometry={geo.deck} material={mats.teak} />
              {railGeo.map((rg, k) => (
                <mesh key={k} geometry={rg} material={mats.steel} />
              ))}
              {stanchions.map((s, k) => (
                <mesh key={k} position={s} material={mats.steel}>
                  <cylinderGeometry args={[0.011, 0.013, 0.44, 10]} />
                </mesh>
              ))}
              <Topworks mobile={mobile} mats={mats} />
              {/* anchor at the stem */}
              <mesh position={[L / 2 + 0.72, sheerY(1) - 0.12, 0]} rotation={[0, 0, -0.5]} material={mats.steel}>
                <boxGeometry args={[0.22, 0.06, 0.05]} />
              </mesh>
              {/* swim platform */}
              <mesh position={[-L / 2 - 0.36, 0.23, 0]} material={mats.teak}>
                <boxGeometry args={[0.72, 0.05, sheerZ(0) * 1.9]} />
              </mesh>
              <mesh position={[-L / 2 - 0.36, 0.17, 0]} material={mats.white}>
                <boxGeometry args={[0.74, 0.08, sheerZ(0) * 1.92]} />
              </mesh>
              {/* navigation lights */}
              <mesh position={[(0.9 - 0.5) * L, sheerY(0.9) + 0.1, sheerZ(0.9) - 0.03]}>
                <sphereGeometry args={[0.03, 16, 16]} />
                <meshBasicMaterial color={[0.3, 5, 1.2]} toneMapped={false} />
              </mesh>
              <mesh position={[(0.9 - 0.5) * L, sheerY(0.9) + 0.1, -sheerZ(0.9) + 0.03]}>
                <sphereGeometry args={[0.03, 16, 16]} />
                <meshBasicMaterial color={[5, 0.25, 0.25]} toneMapped={false} />
              </mesh>
              {/* underwater lights */}
              {[-0.55, 0.55].map((z) => (
                <mesh key={z} position={[-L / 2 + 0.01, -0.2, z]} rotation={[0, -Math.PI / 2, 0]}>
                  <circleGeometry args={[0.055, 24]} />
                  <meshBasicMaterial color={[0.5, 2.4, 5]} toneMapped={false} />
                </mesh>
              ))}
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
                  const u = clamp(sweepState.x / L + 0.5, 0, 1);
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
            shell.map((sg, k) => <mesh key={k} geometry={sg} material={layerMat[i]!} />)
          )}
          <Html position={[-L * 0.28, sheerY(0.2) - 0.2 - i * 0.02, sheerZ(0.2)]} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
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
      {slingGeo.map((sg, k) => (
        <mesh key={k} geometry={sg} material={mats.sling} />
      ))}
    </group>
  );
}
