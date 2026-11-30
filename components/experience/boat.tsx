'use client';

import { useEffect, useMemo, useRef } from 'react';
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
} from './hull';
import { LAYERS, PAINTS, REPAIR_RANGE, clamp, getState, live } from './store';

const canvasTex = (c: HTMLCanvasElement, repeat = 1) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Damage spot on the starboard bow topside. */
const DAMAGE_U = 0.76;
const DAMAGE_S = 0.42;

export type BoatPose = { y: number; rotY: number; explode: number; bob: number };

export function Boat({ pose, mobile }: { pose: React.MutableRefObject<BoatPose>; mobile: boolean }) {
  const t = useTranslations('experience.layers');
  const group = useRef<THREE.Group>(null);
  const layerRefs = useRef<(THREE.Group | null)[]>([]);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const repairMarker = useRef<HTMLDivElement>(null);

  const NU = mobile ? 70 : 140;

  /* ---------- geometry ---------- */
  const geo = useMemo(() => {
    const shell = (off: number) => [
      stripGeometry('bottom', NU, mobile ? 10 : 18, off),
      stripGeometry('rail', NU, 2, off),
      stripGeometry('topside', NU, mobile ? 12 : 22, off),
    ];
    return {
      layers: LAYERS.map((_, i) => shell(-i * 0.05)),
      transom: transomGeometry(),
      deck: deckGeometry(),
      windows: [0.3, 0.47].map((u0) => stripGeometry('topside', 18, 4, 0.006, [u0, u0 + 0.12], [0.55, 0.72])),
    };
  }, [NU, mobile]);

  /* ---------- materials ---------- */
  const mats = useMemo(() => {
    const planeOld = new THREE.Plane(new THREE.Vector3(1, 0, 0), 99);
    const planeNew = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 99);
    const paint = () =>
      new THREE.MeshPhysicalMaterial({
        color: PAINTS[0].hex,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        envMapIntensity: 1.3,
        side: THREE.DoubleSide,
      });
    const paintOld = paint();
    const paintNew = paint();
    paintOld.clippingPlanes = [planeOld];
    paintNew.clippingPlanes = [planeNew];
    const repair = new THREE.CanvasTexture(document.createElement('canvas'));
    repair.colorSpace = THREE.SRGBColorSpace;
    const repairCanvas = document.createElement('canvas');
    repairCanvas.width = repairCanvas.height = 512;
    repair.image = repairCanvas;
    return {
      planeOld,
      planeNew,
      paintOld,
      paintNew,
      antifouling: new THREE.MeshPhysicalMaterial({ color: '#0d1a22', roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide }),
      bootStripe: new THREE.MeshPhysicalMaterial({ color: '#f3f4f2', roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide }),
      gelcoat: new THREE.MeshPhysicalMaterial({ color: '#f1f3f1', roughness: 0.28, clearcoat: 0.7, side: THREE.DoubleSide }),
      glass: new THREE.MeshPhysicalMaterial({ map: canvasTex(weaveCanvas('glass'), 2), color: '#dcefe7', roughness: 0.4, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
      kevlar: new THREE.MeshPhysicalMaterial({ map: canvasTex(weaveCanvas('kevlar'), 2), roughness: 0.38, sheen: 0.7, sheenColor: new THREE.Color('#ffe08a'), side: THREE.DoubleSide }),
      carbon: new THREE.MeshPhysicalMaterial({ map: canvasTex(weaveCanvas('carbon'), 2), roughness: 0.22, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
      superstructure: new THREE.MeshPhysicalMaterial({ color: '#f4f5f4', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }),
      darkGlass: new THREE.MeshPhysicalMaterial({ color: '#061015', roughness: 0.02, metalness: 0.6, clearcoat: 1, envMapIntensity: 1.6 }),
      hullWindow: new THREE.MeshPhysicalMaterial({ color: '#03080b', roughness: 0.02, metalness: 0.7, clearcoat: 1, alphaMap: new THREE.CanvasTexture(windowMask()), alphaTest: 0.5, envMapIntensity: 1.8, side: THREE.DoubleSide }),
      sling: new THREE.MeshStandardMaterial({ color: '#2a6f9e', roughness: 0.7, transparent: true, opacity: 0 }),
      steel: new THREE.MeshStandardMaterial({ color: '#dfe3e6', metalness: 1, roughness: 0.14 }),
      teak: new THREE.MeshStandardMaterial({ map: canvasTex(teakCanvas(), 1), roughness: 0.75 }),
      repairTex: repair,
      repairCanvas,
      repairFrames: [0, 1, 2, 3, 4].map((s) => repairFrame(s)),
    };
  }, []);

  useEffect(() => {
    const m = mats.hullWindow.alphaMap!;
    m.repeat.set(1, 1);
  }, [mats]);

  /* ---------- superstructure geometry ---------- */
  const tops = useMemo(() => {
    const w = sheerZ(0.4) * 1.62;
    const deckY = sheerY(0.42);
    const cabin = new THREE.Shape();
    cabin.moveTo(-3.3, 0);
    cabin.lineTo(1.55, 0);
    cabin.bezierCurveTo(1.15, 0.22, 0.55, 0.66, -0.35, 0.78);
    cabin.lineTo(-2.85, 0.78);
    cabin.quadraticCurveTo(-3.3, 0.74, -3.3, 0.5);
    cabin.closePath();
    const cabinG = new THREE.ExtrudeGeometry(cabin, { depth: w, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 6, curveSegments: 32 });
    cabinG.translate(0, 0, -w / 2);
    const band = new THREE.Shape();
    band.moveTo(-2.7, 0.34);
    band.lineTo(0.95, 0.34);
    band.bezierCurveTo(0.75, 0.45, 0.45, 0.6, -0.2, 0.66);
    band.lineTo(-2.6, 0.66);
    band.closePath();
    const bandG = new THREE.ExtrudeGeometry(band, { depth: w + 0.16, bevelEnabled: false, curveSegments: 24 });
    bandG.translate(0, 0, -(w + 0.16) / 2);
    const roof = new THREE.Shape();
    roof.moveTo(-3.0, 0);
    roof.lineTo(-0.2, 0);
    roof.quadraticCurveTo(0.25, 0, 0.35, -0.05);
    roof.lineTo(-3.0, -0.05);
    roof.closePath();
    const roofG = new THREE.ExtrudeGeometry(roof, { depth: w * 0.94, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 4 });
    roofG.translate(0, 0, (-w * 0.94) / 2);
    return { w, deckY, cabinG, bandG, roofG };
  }, []);

  const railGeo = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    for (const side of [1, -1]) {
      out.push(new THREE.TubeGeometry(sheerCurve(0.42, side, 0.42, 0.97, 0.07), 80, 0.017, 8));
      out.push(new THREE.TubeGeometry(sheerCurve(0.02, side, 0.0, 1, -0.01), 120, 0.03, 8));
    }
    return out;
  }, []);
  const stanchions = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (const side of [1, -1])
      for (let u = 0.45; u < 0.97; u += 0.065) pts.push([(u - 0.5) * L, sheerY(u) + 0.21, (sheerZ(u) - 0.07) * side]);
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
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.05, 6);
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
    return { pos: p, rot: o.rotation.clone() };
  }, []);

  /* paint sweep */
  const sweep = useRef({ t0: 0, dur: 0, active: false, last: -1, nonce: 0 });

  let lastFrame = -1;
  let lastBlend = -1;

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const p = pose.current;
    const now = state.clock.elapsedTime;
    g.position.y = p.y + Math.sin(now * 1.1) * 0.05 * p.bob;
    g.rotation.set(Math.sin(now * 0.8) * 0.016 * p.bob, p.rotY, Math.sin(now * 0.9 + 1) * 0.022 * p.bob);

    layerRefs.current.forEach((lg, i) => {
      if (!lg) return;
      lg.position.y = -i * 1.05 * p.explode;
      lg.position.x = i * 0.42 * p.explode;
      lg.visible = i === 0 || p.explode > 0.002;
    });

    // layer labels
    const lo = clamp((p.explode - 0.55) / 0.4);
    labelRefs.current.forEach((el) => {
      if (el) el.style.opacity = String(lo);
    });

    // slings visible around the "dry" chapter
    {
      const so = clamp(1 - Math.abs(live.smooth - 0.16) / 0.1);
      mats.sling.opacity = so;
      mats.sling.visible = so > 0.01;
    }

    // paint sweep on chapter or swatch change
    const s = getState();
    const sw = sweep.current;
    if (s.paintNonce !== sw.nonce) {
      sw.nonce = s.paintNonce;
      const target = new THREE.Color(PAINTS[s.paint].hex);
      if (s.paintFromWhite || !target.equals(mats.paintNew.color)) {
        mats.paintOld.color.copy(s.paintFromWhite ? new THREE.Color('#eef0ee') : mats.paintNew.color);
        mats.paintNew.color.copy(target);
        sw.t0 = now;
        sw.dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1.8;
        sw.active = true;
        sw.last = s.paint;
      }
    }
    if (sw.active) {
      const k = sw.dur ? clamp((now - sw.t0) / sw.dur) : 1;
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const x = -L / 2 - 1 + (L + 2.4) * e;
      mats.planeOld.constant = -x;
      mats.planeNew.constant = x;
      if (k >= 1) {
        sw.active = false;
        mats.paintOld.color.copy(mats.paintNew.color);
      }
    } else {
      mats.planeOld.constant = 99;
      mats.planeNew.constant = 99;
    }

    // repair decal frames, cross-faded by scroll
    const r = clamp((live.smooth - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));
    const f = r * 4;
    const a = Math.min(3, Math.floor(f));
    const blend = clamp((f - a - 0.55) / 0.45);
    if (a !== lastFrame || Math.abs(blend - lastBlend) > 0.01) {
      lastFrame = a;
      lastBlend = blend;
      const ctx = mats.repairCanvas.getContext('2d')!;
      ctx.clearRect(0, 0, 512, 512);
      ctx.globalAlpha = 1 - blend;
      ctx.drawImage(mats.repairFrames[a], 0, 0);
      ctx.globalAlpha = blend;
      ctx.drawImage(mats.repairFrames[a + 1], 0, 0);
      ctx.globalAlpha = 1;
      mats.repairTex.needsUpdate = true;
    }
    if (repairMarker.current) {
      const m = clamp(1 - Math.abs(live.smooth - 0.31) / 0.05);
      repairMarker.current.style.opacity = String(m);
    }
  });

  const layerMat = [null, mats.gelcoat, mats.glass, mats.kevlar, mats.carbon];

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
                  <meshStandardMaterial map={mats.repairTex} emissiveMap={mats.repairTex} emissive="#ffffff" emissiveIntensity={0.35} transparent polygonOffset polygonOffsetFactor={-4} roughness={0.45} depthWrite={false} />
                </Decal>
              </mesh>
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
                  <cylinderGeometry args={[0.012, 0.012, 0.42, 6]} />
                </mesh>
              ))}
              {/* superstructure */}
              <group position={[0, tops.deckY - 0.02, 0]}>
                <mesh geometry={tops.cabinG} material={mats.superstructure} />
                <mesh geometry={tops.bandG} material={mats.darkGlass} />
                <group position={[0, 1.22, 0]}>
                  <mesh geometry={tops.roofG} material={mats.superstructure} />
                  <mesh position={[-1.6, 0.16, 0]} material={mats.superstructure}>
                    <cylinderGeometry args={[0.16, 0.2, 0.18, 24]} />
                  </mesh>
                </group>
                {[-0.7, 0.7].map((z) => (
                  <mesh key={z} position={[-0.5, 1.0, z * tops.w * 0.62]} rotation={[0, 0, 0.32]} material={mats.steel}>
                    <cylinderGeometry args={[0.03, 0.03, 0.48, 8]} />
                  </mesh>
                ))}
              </group>
              {/* swim platform */}
              <mesh position={[-L / 2 - 0.34, 0.22, 0]} material={mats.teak}>
                <boxGeometry args={[0.7, 0.06, sheerZ(0) * 1.9]} />
              </mesh>
              <mesh position={[-L / 2 - 0.34, 0.16, 0]} material={mats.superstructure}>
                <boxGeometry args={[0.72, 0.08, sheerZ(0) * 1.92]} />
              </mesh>
              {/* navigation lights + underwater lights */}
              <mesh position={[(0.9 - 0.5) * L, sheerY(0.9) + 0.1, sheerZ(0.9) - 0.03]}>
                <sphereGeometry args={[0.035, 12, 12]} />
                <meshBasicMaterial color={[0.4, 4, 1.2]} toneMapped={false} />
              </mesh>
              <mesh position={[(0.9 - 0.5) * L, sheerY(0.9) + 0.1, -sheerZ(0.9) + 0.03]}>
                <sphereGeometry args={[0.035, 12, 12]} />
                <meshBasicMaterial color={[4, 0.3, 0.3]} toneMapped={false} />
              </mesh>
              {[-0.5, 0.5].map((z) => (
                <mesh key={z} position={[-L / 2 + 0.01, -0.18, z]} rotation={[0, -Math.PI / 2, 0]}>
                  <circleGeometry args={[0.06, 20]} />
                  <meshBasicMaterial color={[0.6, 2.2, 4]} toneMapped={false} />
                </mesh>
              ))}
              <Html position={decal.pos} center zIndexRange={[10, 0]}>
                <div ref={repairMarker} className="repair-marker" aria-hidden="true" style={{ opacity: 0 }}>
                  <span />
                </div>
              </Html>
            </>
          ) : (
            shell.map((sg, k) => <mesh key={k} geometry={sg} material={layerMat[i]!} />)
          )}
          <Html
            position={[-L * 0.28, sheerY(0.2) - 0.2 - i * 0.02, sheerZ(0.2)]}
            zIndexRange={[10, 0]}
            style={{ pointerEvents: 'none' }}
          >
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
      <group>
        {slingGeo.map((sg, k) => (
          <mesh key={k} geometry={sg} material={mats.sling} />
        ))}
      </group>
    </group>
  );
}
