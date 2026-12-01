'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Edges, Html } from '@react-three/drei';
import { useTranslations } from 'next-intl';
import { repairFrame, weaveCanvas } from '@/components/experience/hull';
import { LAYERS, clamp } from './store';

/** Laminate test piece, cut in half so the section face (z = 0) shows every layer. */
const W = 2.4;
const D = 1.8;
// bottom → top; `hole` is the scarf radius ground out of that layer
const STACK = [
  { id: 'carbon', t: 0.16, hole: 0 },
  { id: 'kevlar', t: 0.16, hole: 0 },
  { id: 'glass', t: 0.22, hole: 0.85 },
  { id: 'glass', t: 0.22, hole: 1.2 },
  { id: 'gelcoat', t: 0.1, hole: 1.5 },
  { id: 'paint', t: 0.07, hole: 1.72 },
] as const;

const colorOf = (id: string) => LAYERS.find((l) => l.id === id)!.color;
const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 3);

function slabShape(r: number) {
  const s = new THREE.Shape();
  s.moveTo(-W, 0);
  if (r > 0) {
    s.lineTo(-r, 0);
    s.absarc(0, 0, r, Math.PI, 0, true);
  }
  s.lineTo(W, 0);
  s.lineTo(W, D);
  s.lineTo(-W, D);
  s.closePath();
  return s;
}
function halfDisc(r: number) {
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.absarc(0, 0, r, Math.PI, 0, true);
  s.closePath();
  return s;
}
/** Extrude a shape drawn in (x, z) upward by t; the result spans y ∈ [0, t]. */
function slab(shape: THREE.Shape, t: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 64 });
  g.rotateX(Math.PI / 2);
  g.translate(0, t, 0);
  return g;
}

export function Sample({ stage, position }: { stage: React.MutableRefObject<number>; position: [number, number, number] }) {
  const t = useTranslations('studio.sample');
  const refs = useRef<{ plugs: (THREE.Mesh | null)[]; plies: (THREE.Mesh | null)[]; filler: THREE.Mesh | null; topcoat: THREE.Mesh | null; tool: THREE.Group | null }>({
    plugs: [],
    plies: [],
    filler: null,
    topcoat: null,
    tool: null,
  });

  const built = useMemo(() => {
    let y = 0;
    const layers = STACK.map((l) => {
      const base = y;
      y += l.t;
      return { ...l, base, geo: slab(slabShape(l.hole), l.t) };
    });
    const top = y;
    const crack = new THREE.CanvasTexture(repairFrame(0));
    crack.colorSpace = THREE.SRGBColorSpace;
    // shape coords → uv: x ∈ [-1.72, 1.72], z ∈ [0, 1.72] lands on the image centre-out
    crack.repeat.set(1 / 3.44, 1 / 3.44);
    crack.offset.set(0.5, 0.5);
    const glassWeave = new THREE.CanvasTexture(weaveCanvas('glass', 512));
    glassWeave.wrapS = glassWeave.wrapT = THREE.RepeatWrapping;
    glassWeave.repeat.set(1.2, 1.2);
    glassWeave.colorSpace = THREE.SRGBColorSpace;

    // damaged material that the grind removes, top layer first
    const plugs = layers
      .filter((l) => l.hole > 0)
      .reverse()
      .map((l, k) => ({ base: l.base, t: l.t, geo: slab(halfDisc(l.hole - 0.002), l.t), color: new THREE.Color(colorOf(l.id)).multiplyScalar(0.72), top: k === 0 }));
    // new plies laid bottom-up, each a little wider (stepped scarf)
    const plyDefs = [
      { base: layers[2].base, t: 0.11, r: 0.85 },
      { base: layers[2].base + 0.11, t: 0.11, r: 1.02 },
      { base: layers[3].base, t: 0.11, r: 1.2 },
      { base: layers[3].base + 0.11, t: 0.11, r: 1.36 },
    ].map((p) => ({ ...p, geo: slab(halfDisc(p.r - 0.004), p.t) }));
    const filler = { base: layers[4].base, t: layers[4].t, geo: slab(halfDisc(1.5 - 0.004), layers[4].t) };
    const topcoat = { base: layers[5].base, t: layers[5].t, geo: slab(halfDisc(1.72 - 0.004), layers[5].t) };
    return { layers, top, crack, glassWeave, plugs, plyDefs, filler, topcoat };
  }, []);

  const mats = useMemo(
    () => ({
      layer: (id: string) => new THREE.MeshStandardMaterial({ color: colorOf(id), roughness: id === 'paint' ? 0.3 : 0.55, metalness: 0 }),
      ply: new THREE.MeshStandardMaterial({ color: '#c9f1e2', map: built.glassWeave, roughness: 0.4, transparent: true }),
      filler: new THREE.MeshStandardMaterial({ color: '#a3a9ac', roughness: 0.8, transparent: true }),
      topcoat: new THREE.MeshStandardMaterial({ color: colorOf('paint'), roughness: 0.3, transparent: true }),
      plinth: new THREE.MeshStandardMaterial({ color: '#12303f', roughness: 0.7 }),
      tool: new THREE.MeshStandardMaterial({ color: '#d7dcdf', roughness: 0.35, metalness: 0.6 }),
      toolDark: new THREE.MeshStandardMaterial({ color: '#2a3238', roughness: 0.6 }),
    }),
    [built],
  );
  const layerMats = useMemo(() => built.layers.map((l) => mats.layer(l.id)), [built, mats]);

  useFrame((state) => {
    const s = stage.current;
    const r = refs.current;
    // grind: plugs go top-down
    r.plugs.forEach((m, k) => {
      if (!m) return;
      const v = 1 - ease((s - k * 0.2) / 0.3);
      m.scale.y = Math.max(0.0001, v);
      m.visible = v > 0.001;
    });
    // laminate: plies drop in bottom-up
    r.plies.forEach((m, k) => {
      if (!m) return;
      const v = ease((s - 1 - k * 0.18) / 0.35);
      m.position.y = built.plyDefs[k].base + (1 - v) * 1.4;
      (m.material as THREE.MeshStandardMaterial).opacity = v;
      m.visible = v > 0.001;
    });
    if (r.filler) {
      const v = ease((s - 2) / 0.4);
      const sand = ease((s - 2.45) / 0.45);
      r.filler.position.y = built.filler.base + (1 - v) * 1.4;
      r.filler.scale.y = 1.9 - 0.9 * sand;
      mats.filler.opacity = v;
      r.filler.visible = v > 0.001;
    }
    if (r.topcoat) {
      const v = ease((s - 3) / 0.5);
      r.topcoat.position.y = built.topcoat.base + (1 - v) * 1.4;
      mats.topcoat.opacity = v;
      r.topcoat.visible = v > 0.001;
    }
    // sander: visible while grinding and while fairing
    if (r.tool) {
      const on = Math.max(clamp(1 - Math.abs(s - 0.5) / 0.45), clamp(1 - Math.abs(s - 2.7) / 0.25));
      r.tool.visible = on > 0.02;
      const tt = state.clock.elapsedTime;
      r.tool.position.set(Math.sin(tt * 1.6) * 0.9, built.top + 0.35 + (1 - on) * 1.2, 0.55 + Math.cos(tt * 1.1) * 0.25);
      r.tool.children[0].rotation.y = tt * 30;
    }
  });

  return (
    <group position={position}>
      <mesh position={[0, -0.6, D / 2]} material={mats.plinth}>
        <boxGeometry args={[W * 2 + 0.4, 1.2, D + 0.4]} />
      </mesh>
      {built.layers.map((l, i) => (
        <mesh key={i} geometry={l.geo} position={[0, l.base, 0]} material={layerMats[i]}>
          <Edges threshold={30} color="#06141d" />
        </mesh>
      ))}
      {built.plugs.map((p, k) => (
        <mesh key={`plug${k}`} ref={(m) => void (refs.current.plugs[k] = m)} geometry={p.geo} position={[0, p.base, 0]}>
          <meshStandardMaterial color={p.color} roughness={0.8} map={p.top ? built.crack : null} />
        </mesh>
      ))}
      {built.plyDefs.map((p, k) => (
        <mesh key={`ply${k}`} ref={(m) => void (refs.current.plies[k] = m)} geometry={p.geo} position={[0, p.base, 0]} material={mats.ply.clone()}>
          <Edges threshold={30} color="#2f6b5a" />
        </mesh>
      ))}
      <mesh ref={(m) => void (refs.current.filler = m)} geometry={built.filler.geo} position={[0, built.filler.base, 0]} material={mats.filler} />
      <mesh ref={(m) => void (refs.current.topcoat = m)} geometry={built.topcoat.geo} position={[0, built.topcoat.base, 0]} material={mats.topcoat} />
      <group ref={(g) => void (refs.current.tool = g)}>
        <mesh material={mats.tool}>
          <cylinderGeometry args={[0.42, 0.42, 0.06, 48]} />
        </mesh>
        <mesh position={[0, 0.18, 0]} material={mats.toolDark}>
          <cylinderGeometry args={[0.28, 0.32, 0.3, 32]} />
        </mesh>
        <mesh position={[0.45, 0.24, 0]} rotation={[0, 0, -0.3]} material={mats.toolDark}>
          <boxGeometry args={[0.7, 0.14, 0.16]} />
        </mesh>
      </group>
      {/* legend beside the section face, top layer first */}
      <Html position={[-W - 0.2, built.top + 0.05, 0]} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <ul className="sample-legend" aria-hidden="true">
          {built.layers
            .slice()
            .reverse()
            .map((l, i) => (
              <li key={i}>
                <i style={{ background: colorOf(l.id) }} />
                {t(l.id)}
              </li>
            ))}
        </ul>
      </Html>
    </group>
  );
}
