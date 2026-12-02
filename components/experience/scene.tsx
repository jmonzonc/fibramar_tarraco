'use client';

import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Boat } from './boat';
import { live, setState, wake } from './store';
import { keelY, uOfX } from './hull';

type V3 = [number, number, number];
type Key = { p: number; cam: V3; tgt: V3 };

/** Top of the keel blocks, under the boat origin (waterline at y = 0). */
const FLOOR = -0.46;

/**
 * Camera path. The boat never moves; the camera does. Pairs of keys share a pose
 * so the repair and the cutaway are scrubbed by the scroll while the camera holds.
 */
const KEYS: Key[] = [
  { p: 0.0, cam: [9.4, 2.1, 10.6], tgt: [0.4, 0.55, 0] },
  { p: 0.15, cam: [0.9, 0.9, 13.6], tgt: [0.1, 0.45, 0] },
  { p: 0.3, cam: [2.9, 1.0, 5.4], tgt: [0.55, 0.3, 0.64] },
  { p: 0.46, cam: [2.5, 0.9, 4.8], tgt: [0.55, 0.3, 0.64] },
  { p: 0.54, cam: [2.4, 1.45, 15.6], tgt: [-0.25, 0.4, 0] },
  { p: 0.7, cam: [2.0, 1.35, 15.0], tgt: [-0.25, 0.4, 0] },
  { p: 0.83, cam: [-9.2, 2.6, 9.4], tgt: [-0.2, 0.55, 0] },
  { p: 1.0, cam: [10.2, 0.55, 7.2], tgt: [0.3, 0.6, 0] },
];

/** Smootherstep: zero velocity and acceleration at each key, so holds and moves blend without a jolt. */
const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function sample(p: number, cam: THREE.Vector3, tgt: THREE.Vector3) {
  const last = KEYS.length - 1;
  let i = 0;
  while (i < last - 1 && p > KEYS[i + 1].p) i++;
  const A = KEYS[i];
  const B = KEYS[i + 1];
  const t = smooth(Math.min(1, Math.max(0, (p - A.p) / (B.p - A.p))));
  cam.set(lerp(A.cam[0], B.cam[0], t), lerp(A.cam[1], B.cam[1], t), lerp(A.cam[2], B.cam[2], t));
  tgt.set(lerp(A.tgt[0], B.tgt[0], t), lerp(A.tgt[1], B.tgt[1], t), lerp(A.tgt[2], B.tgt[2], t));
}

/** Studio backdrop: a soft vertical gradient that meets the floor colour at the horizon. */
function Backdrop() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec3 v;
          void main(){
            float h=v.y;
            vec3 top=vec3(.01,.03,.048), hz=vec3(.02,.035,.05);
            vec3 c=mix(hz,top,smoothstep(0.,.5,h));
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[150, 32, 16]} />
    </mesh>
  );
}

/** Workshop floor with keel blocks: the hull sits dry for the whole story. */
function Yard() {
  const mats = useMemo(
    () => ({
      floor: new THREE.MeshStandardMaterial({ color: '#0d1c26', roughness: 0.85, metalness: 0, envMapIntensity: 0.12 }),
      block: new THREE.MeshStandardMaterial({ color: '#2a3640', roughness: 0.7, metalness: 0.3 }),
      wood: new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 }),
    }),
    [],
  );
  /** Soft elongated shadow under the hull: a baked gradient, no extra render pass. */
  const shadow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.translate(256, 64);
    g.scale(4, 1);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.5)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(-64, -64, 128, 128);
    const t = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false });
  }, []);
  const blocks = useMemo(() => {
    const out: { x: number; h: number }[] = [];
    for (let x = -3.4; x <= 2.6; x += 0.75) out.push({ x, h: Math.max(0.04, keelY(uOfX(x)) - FLOOR) });
    return out;
  }, []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR, 0]} material={mats.floor}>
        <circleGeometry args={[120, 64]} />
      </mesh>
      {blocks.map((b, k) => (
        <group key={k} position={[b.x, FLOOR, 0]}>
          <mesh position={[0, (b.h - 0.03) / 2, 0]} material={mats.block}>
            <boxGeometry args={[0.16, b.h - 0.03, 0.42]} />
          </mesh>
          <mesh position={[0, b.h - 0.015, 0]} material={mats.wood}>
            <boxGeometry args={[0.18, 0.03, 0.3]} />
          </mesh>
        </group>
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[0.1, FLOOR + 0.003, 0]} material={shadow} renderOrder={1}>
        <planeGeometry args={[12, 3.4]} />
      </mesh>
    </group>
  );
}

function Rig({ reduced }: { reduced: boolean }) {
  const { camera, size, invalidate } = useThree();
  const cam = useRef(new THREE.Vector3());
  const tgt = useRef(new THREE.Vector3());
  const wide = size.width > 760;

  useEffect(() => {
    live.invalidate = invalidate;
    wake(0.5);
    return () => void (live.invalidate = () => {});
  }, [invalidate]);

  useEffect(() => {
    const c = camera as THREE.PerspectiveCamera;
    c.fov = wide ? 30 : 42;
    // frame the boat in the space the copy leaves free: right on desktop, top on phones
    if (wide) c.setViewOffset(size.width, size.height, -size.width * 0.14, 0, size.width, size.height);
    else c.setViewOffset(size.width, size.height, 0, size.height * 0.17, size.width, size.height);
    c.updateProjectionMatrix();
    wake(0.3);
  }, [camera, size, wide]);

  useFrame((_, dt) => {
    // critically damped follow of the scroll position: smooth on trackpads, wheels and touch alike
    live.smooth = reduced ? live.progress : THREE.MathUtils.damp(live.smooth, live.progress, 5, Math.min(dt, 0.1));
    if (Math.abs(live.smooth - live.progress) < 1e-5) live.smooth = live.progress;
    sample(live.smooth, cam.current, tgt.current);
    const dist = wide ? 1 : 1.55;
    camera.position.copy(cam.current).sub(tgt.current).multiplyScalar(dist).add(tgt.current);
    camera.lookAt(tgt.current);
    if (live.smooth !== live.progress || performance.now() / 1000 < live.awakeUntil) invalidate();
  });
  return null;
}

function Ready() {
  useEffect(() => {
    const id = requestAnimationFrame(() => setState({ ready: true }));
    return () => cancelAnimationFrame(id);
  }, []);
  return null;
}

export default function Scene({ reduced, active }: { reduced: boolean; active: boolean }) {
  // full device resolution, capped at 2x; never drop below 1x
  const dpr = typeof window !== 'undefined' ? Math.min(2, Math.max(1, window.devicePixelRatio || 1)) : 1;

  return (
    <Canvas
      frameloop={active ? 'demand' : 'never'}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ position: [9.4, 2.1, 10.6], fov: 30, near: 0.6, far: 400 }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      aria-hidden="true"
    >
      <fog attach="fog" args={['#26333f', 20, 60]} />
      <Suspense fallback={null}>
        <Backdrop />
        <Environment files="/hdri/kiara_1_dawn_1k.hdr" frames={1} resolution={512} environmentIntensity={0.55} environmentRotation={[0, 2.2, 0]}>
          {/* studio strips: long, crisp highlights along the gloss paint */}
          <Lightformer form="rect" intensity={2.6} color="#ffffff" position={[0, 9, -1]} rotation-x={Math.PI / 2} scale={[40, 2, 1]} />
          <Lightformer form="rect" intensity={1.4} color="#e4eef5" position={[0, 3, 14]} scale={[40, 0.7, 1]} />
          <Lightformer form="rect" intensity={1.1} color="#e4eef5" position={[0, 2, -14]} rotation-y={Math.PI} scale={[40, 0.6, 1]} />
          <Lightformer form="rect" intensity={1.6} color="#ffd9b0" position={[-14, 2.5, 0]} rotation-y={Math.PI / 2} scale={[20, 1.2, 1]} />
        </Environment>
        <hemisphereLight args={['#a9c8dc', '#06121b', 0.4]} />
        <directionalLight position={[-6, 6, -8]} intensity={1.6} color="#ffd9b8" />
        <directionalLight position={[7, 9, 10]} intensity={1.2} color="#dcebf5" />
        <Boat />
        <Yard />
        <Rig reduced={reduced} />
        <Ready />
      </Suspense>
    </Canvas>
  );
}
