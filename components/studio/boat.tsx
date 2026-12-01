'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Decal, Edges, Html } from '@react-three/drei';
import { useTranslations } from 'next-intl';
import { L, sheerY, sheerZ, keelY, hullPoint, stripGeometry, transomGeometry, deckGeometry, sheerCurve, repairFrame } from '@/components/experience/hull';
import { useTopworks } from '@/components/experience/topworks';
import { LAYERS, PAINTS, clamp, getState } from './store';

export const DAMAGE_U = 0.74;
export const DAMAGE_S = 0.45;

export type Pose = { y: number; rotY: number; explode: number; labels: number; damage: number };

/** Shared with the scene for the sweep line. */
export const sweep = { x: 99, on: 0 };

const EDGE = '#06141d';

export function Boat({ pose, mobile }: { pose: React.MutableRefObject<Pose>; mobile: boolean }) {
  const t = useTranslations('studio.sample');
  const root = useRef<THREE.Group>(null);
  const layerRefs = useRef<(THREE.Group | null)[]>([]);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cradle = useRef<(THREE.Mesh | null)[]>([]);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const top = useTopworks(mobile);
  const NU = mobile ? 90 : 160;

  const geo = useMemo(() => {
    const shell = (off: number) => [stripGeometry('bottom', NU, 16, off), stripGeometry('rail', NU, 2, off), stripGeometry('topside', NU, 20, off)];
    return {
      layers: LAYERS.map((_, i) => shell(-i * 0.05)),
      transom: transomGeometry(),
      deck: deckGeometry(),
      windows: [stripGeometry('topside', 40, 4, 0.005, [0.27, 0.44], [0.54, 0.7]), stripGeometry('topside', 40, 4, 0.005, [0.46, 0.6], [0.56, 0.71])],
      rails: [1, -1].flatMap((side) => [
        new THREE.TubeGeometry(sheerCurve(0.44, side, 0.42, 0.975, 0.07), 100, 0.018, 10),
        new THREE.TubeGeometry(sheerCurve(0.015, side, 0, 1, -0.012), 140, 0.03, 10),
      ]),
    };
  }, [NU]);

  const mats = useMemo(() => {
    const planeOld = new THREE.Plane(new THREE.Vector3(1, 0, 0), 99);
    const planeNew = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 99);
    const paint = () => new THREE.MeshPhysicalMaterial({ color: PAINTS[0].hex, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
    const paintOld = paint();
    const paintNew = paint();
    paintOld.clippingPlanes = [planeOld];
    paintNew.clippingPlanes = [planeNew];
    const flat = (c: string, r = 0.55) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide });
    const crack = new THREE.CanvasTexture(repairFrame(0));
    crack.colorSpace = THREE.SRGBColorSpace;
    return {
      planeOld,
      planeNew,
      paintOld,
      paintNew,
      bottom: flat('#1b2329', 0.7),
      stripe: flat('#f2f3f1', 0.35),
      layer: LAYERS.map((l) => flat(l.color, l.id === 'carbon' ? 0.4 : 0.55)),
      white: new THREE.MeshStandardMaterial({ color: '#f2f3f1', roughness: 0.42 }),
      glass: new THREE.MeshStandardMaterial({ color: '#1d3442', roughness: 0.18, metalness: 0.3 }),
      steel: new THREE.MeshStandardMaterial({ color: '#c9d2d8', roughness: 0.3, metalness: 0.7 }),
      deck: new THREE.MeshStandardMaterial({ color: '#c8b293', roughness: 0.8 }),
      cushion: new THREE.MeshStandardMaterial({ color: '#dcd6cc', roughness: 0.9 }),
      cradle: new THREE.MeshStandardMaterial({ color: '#2a6f9e', roughness: 0.6 }),
      crack,
    };
  }, []);

  const damage = useMemo(() => {
    const p = hullPoint('topside', DAMAGE_U, DAMAGE_S, new THREE.Vector3());
    const p2 = hullPoint('topside', DAMAGE_U + 0.01, DAMAGE_S, new THREE.Vector3());
    const p3 = hullPoint('topside', DAMAGE_U, DAMAGE_S + 0.02, new THREE.Vector3());
    const n = new THREE.Vector3().subVectors(p2, p).cross(new THREE.Vector3().subVectors(p3, p)).normalize();
    if (n.z < 0) n.negate();
    const o = new THREE.Object3D();
    o.position.copy(p);
    o.lookAt(p.clone().add(n));
    return { pos: p, rot: o.rotation.clone() };
  }, []);

  const sw = useRef({ nonce: 0, t0: 0, active: false, fromWhite: false });

  useFrame((state) => {
    const g = root.current;
    if (!g) return;
    const p = pose.current;
    g.position.y = p.y;
    g.rotation.y = p.rotY;
    layerRefs.current.forEach((lg, i) => {
      if (!lg) return;
      lg.position.y = -i * 1.05 * p.explode;
      lg.position.x = i * 0.42 * p.explode;
      lg.visible = i === 0 || p.explode > 0.04;
    });
    labelRefs.current.forEach((el) => el && (el.style.opacity = String(p.labels)));
    rings.current.forEach((m, k) => {
      if (!m) return;
      const ph = (state.clock.elapsedTime * 0.6 + k * 0.5) % 1;
      const sc = k === 0 ? 1 : 1 + ph * 0.9;
      m.scale.setScalar(sc);
      (m.material as THREE.MeshBasicMaterial).opacity = p.damage * (k === 0 ? 1 : 1 - ph);
      m.visible = p.damage > 0.01;
    });
    // cradle stands reach from the floor to the keel
    cradle.current.forEach((m, k) => {
      if (!m) return;
      const u = k === 0 ? 0.3 : 0.62;
      const h = Math.max(0.001, p.y + keelY(u) - 0.02);
      m.scale.y = h;
      m.position.y = -p.y + h / 2;
      m.visible = h > 0.05;
    });

    // paint sweep
    const s = getState();
    const now = state.clock.elapsedTime;
    if (s.paintNonce !== sw.current.nonce) {
      sw.current.nonce = s.paintNonce;
      mats.paintOld.color.copy(mats.paintNew.color);
      mats.paintNew.color.set(PAINTS[s.paint].hex);
      sw.current.t0 = now;
      sw.current.active = true;
    }
    if (sw.current.active) {
      const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const k = reduce ? 1 : clamp((now - sw.current.t0) / 1.6);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const x = -L / 2 - 0.4 + (L + 1.4) * e;
      mats.planeOld.constant = -x;
      mats.planeNew.constant = x;
      sweep.x = x;
      sweep.on = k < 1 ? 1 : 0;
      if (k >= 1) {
        sw.current.active = false;
        mats.paintOld.color.copy(mats.paintNew.color);
      }
    } else {
      mats.planeOld.constant = 99;
      mats.planeNew.constant = 99;
      sweep.on = 0;
    }
  });

  return (
    <group ref={root}>
      {/* damage callout: two rings that breathe around the impact */}
      <group position={damage.pos} rotation={damage.rot}>
        <mesh ref={(m) => void (rings.current[0] = m)} position={[0, 0, 0.03]} renderOrder={5}>
          <ringGeometry args={[0.5, 0.535, 64]} />
          <meshBasicMaterial color="#ff7a5c" transparent opacity={0} depthTest={false} toneMapped={false} />
        </mesh>
        <mesh ref={(m) => void (rings.current[1] = m)} position={[0, 0, 0.03]} renderOrder={5}>
          <ringGeometry args={[0.5, 0.515, 64]} />
          <meshBasicMaterial color="#ff7a5c" transparent opacity={0} depthTest={false} toneMapped={false} />
        </mesh>
      </group>
      {[0.3, 0.62].map((u, k) => (
        <mesh key={u} ref={(m) => void (cradle.current[k] = m)} position={[(u - 0.5) * L, 0, 0]} material={mats.cradle}>
          <boxGeometry args={[0.32, 1, 1.4]} />
        </mesh>
      ))}
      {geo.layers.map((shell, i) => (
        <group key={i} ref={(el) => void (layerRefs.current[i] = el)}>
          {i === 0 ? (
            <>
              <mesh geometry={shell[0]} material={mats.bottom}>
                <Edges threshold={25} color={EDGE} />
              </mesh>
              <mesh geometry={shell[1]} material={mats.stripe} />
              <mesh geometry={shell[2]} material={mats.paintOld} />
              <mesh geometry={shell[2]} material={mats.paintNew}>
                <Edges threshold={25} color={EDGE} />
                <Decal position={damage.pos} rotation={damage.rot} scale={[0.85, 0.85, 0.5]}>
                  <meshStandardMaterial map={mats.crack} transparent polygonOffset polygonOffsetFactor={-4} roughness={0.6} depthWrite={false} />
                </Decal>
              </mesh>
              <mesh geometry={geo.transom} material={mats.paintNew}>
                <Edges threshold={25} color={EDGE} />
              </mesh>
              {geo.windows.map((w, k) => (
                <mesh key={k} geometry={w} material={mats.glass} />
              ))}
              <mesh geometry={geo.deck} material={mats.deck} />
              {geo.rails.map((r, k) => (
                <mesh key={k} geometry={r} material={mats.steel} />
              ))}
              <mesh geometry={top.body} material={mats.white}>
                <Edges threshold={35} color="#9aa6ad" />
              </mesh>
              <mesh geometry={top.cap} material={mats.white} />
              <mesh geometry={top.sideP} material={mats.glass} />
              <mesh geometry={top.sideS} material={mats.glass} />
              <mesh geometry={top.screen} material={mats.glass} />
              <mesh geometry={top.aftGlass} material={mats.glass} />
              <mesh geometry={top.hardtop} material={mats.white}>
                <Edges threshold={35} color="#9aa6ad" />
              </mesh>
              {[
                [-0.55, top.w - 0.16],
                [-0.55, -(top.w - 0.16)],
                [-3.0, top.w - 0.16],
                [-3.0, -(top.w - 0.16)],
              ].map(([x, z], k) => (
                <mesh key={k} position={[x, top.roofY + 0.34, z]} material={mats.steel}>
                  <cylinderGeometry args={[0.03, 0.03, 0.68, 12]} />
                </mesh>
              ))}
              <mesh position={[-1.6, top.roofY + 0.86, 0]} material={mats.white}>
                <cylinderGeometry args={[0.2, 0.22, 0.14, 32]} />
              </mesh>
              <mesh position={[-L / 2 - 0.36, 0.2, 0]} material={mats.deck}>
                <boxGeometry args={[0.72, 0.08, sheerZ(0) * 1.9]} />
              </mesh>
              <mesh position={[-L / 2 - 0.004, 0.42, 0]} rotation={[0, -Math.PI / 2, 0]}>
                <planeGeometry args={[1.5, 0.375]} />
                <meshStandardMaterial map={top.name} transparent roughness={0.5} polygonOffset polygonOffsetFactor={-2} />
              </mesh>
            </>
          ) : (
            shell.map((sg, k) => (
              <mesh key={k} geometry={sg} material={mats.layer[i]}>
                {k !== 1 && <Edges threshold={25} color={EDGE} />}
              </mesh>
            ))
          )}
          <Html position={[-L * 0.28, sheerY(0.2) - 0.2, sheerZ(0.2)]} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
            <div ref={(el) => void (labelRefs.current[i] = el)} className="layer-label" style={{ opacity: 0 }} aria-hidden="true">
              <i style={{ background: LAYERS[i].color }} />
              <span>{t(LAYERS[i].id)}</span>
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
}
