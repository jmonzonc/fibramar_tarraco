'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, ToneMapping, SMAA, DepthOfField, BrightnessContrast, HueSaturation } from '@react-three/postprocessing';
import type { DepthOfFieldEffect } from 'postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { Boat, type BoatPose } from './boat';
import { live, setState, clamp, REPAIR_RANGE } from './store';
import { keelY, uOfX } from './hull';

/** Focus target shared between the rig and the depth-of-field pass. */
const focus = { target: new THREE.Vector3(), bokeh: 1 };


type Key = { p: number; cam: [number, number, number]; tgt: [number, number, number]; y: number; rotY: number; explode: number };

/** Boat height while it sits on the lift. */
const DRY_Y = 0.68;
/** Platform top sits this far under the boat origin (keel + blocks). */
const KEEL_CLEAR = 0.46;

/** Camera path. Two keys share a pose during the repair chapter so the scroll scrubs the repair, not the camera. */
const KEYS: Key[] = [
  { p: 0.0, cam: [10.6, 2.5, 12.8], tgt: [0.5, 1.05, 0], y: 0, rotY: 0, explode: 0 },
  { p: 0.08, cam: [7.4, 2.7, 15.2], tgt: [0.3, 1.1, 0], y: 0, rotY: 0, explode: 0 },
  { p: 0.16, cam: [0.6, 2.35, 17.6], tgt: [0, 1.45, 0], y: DRY_Y, rotY: 0, explode: 0 },
  { p: 0.3, cam: [2.3, 1.72, 3.95], tgt: [0.64, 0.93, 0.66], y: DRY_Y, rotY: 0, explode: 0 },
  { p: 0.46, cam: [2.1, 1.66, 3.7], tgt: [0.64, 0.93, 0.66], y: DRY_Y, rotY: 0, explode: 0 },
  { p: 0.62, cam: [10.6, 4.3, 16.6], tgt: [0.4, 1.7, 0], y: 2.9, rotY: -0.45, explode: 1 },
  { p: 0.8, cam: [-9.8, 2.5, 10.6], tgt: [0.2, 1.4, 0], y: DRY_Y, rotY: 0, explode: 0 },
  { p: 1.0, cam: [11.6, 1.35, 9.6], tgt: [0, 0.95, 0], y: 0, rotY: 0.25, explode: 0 },
];

const smooth = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function sample(p: number) {
  if (p <= KEYS[0].p) return KEYS[0];
  const last = KEYS[KEYS.length - 1];
  if (p >= last.p) return last;
  let i = 0;
  while (p > KEYS[i + 1].p) i++;
  const A = KEYS[i];
  const Bk = KEYS[i + 1];
  const t = smooth((p - A.p) / (Bk.p - A.p));
  return {
    p,
    cam: A.cam.map((v, k) => lerp(v, Bk.cam[k], t)) as Key['cam'],
    tgt: A.tgt.map((v, k) => lerp(v, Bk.tgt[k], t)) as Key['tgt'],
    y: lerp(A.y, Bk.y, t),
    rotY: lerp(A.rotY, Bk.rotY, t),
    explode: lerp(A.explode, Bk.explode, t),
  };
}

function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { sun: { value: new THREE.Vector3(-0.55, 0.06, -0.83).normalize() } },
        vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform vec3 sun;varying vec3 v;
          void main(){
            float h=v.y;
            vec3 zenith=vec3(.004,.016,.032), mid=vec3(.018,.05,.085), hz=vec3(.085,.1,.12);
            vec3 c=mix(hz,mid,smoothstep(0.,.18,h));
            c=mix(c,zenith,smoothstep(.15,.7,h));
            float s=max(dot(normalize(v),sun),0.);
            c+=vec3(1.,.55,.3)*pow(s,7.)*.32*smoothstep(-.05,.12,h+.05);
            c+=vec3(1.,.78,.55)*pow(s,1800.)*1.6;
            c=mix(c,vec3(.03,.08,.11),smoothstep(0.,-.08,h));
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[180, 48, 24]} />
    </mesh>
  );
}

function Ocean({ mobile }: { mobile: boolean }) {
  const normals = useLoader(THREE.TextureLoader, '/textures/waternormals.jpg');
  const scene = useThree((s) => s.scene);
  const water = useMemo(() => {
    normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
    const w = new Water(new THREE.PlaneGeometry(400, 400), {
      textureWidth: mobile ? 256 : 512,
      textureHeight: mobile ? 256 : 512,
      waterNormals: normals,
      sunDirection: new THREE.Vector3(-0.55, 0.12, -0.83).normalize(),
      sunColor: 0xffc08c,
      waterColor: 0x02121c,
      distortionScale: 2.2,
      fog: !!scene.fog,
    });
    w.rotation.x = -Math.PI / 2;
    w.position.y = 0.02;
    (w.material as THREE.ShaderMaterial).uniforms.size.value = 3.2;
    return w;
  }, [normals, mobile, scene.fog]);
  useFrame((_, dt) => {
    (water.material as THREE.ShaderMaterial).uniforms.time.value += dt * 0.35;
  });
  return <primitive object={water} />;
}

/** How far the lift is raised for a given scroll position: up for the dry chapters, down for the exploded view and the launch. */
function liftAmount(p: number) {
  const up = (a: number, b: number) => clamp((p - a) / (b - a));
  const ss = (x: number) => x * x * (3 - 2 * x);
  return Math.max(ss(up(0.035, 0.1)) * (1 - ss(up(0.5, 0.56))), ss(up(0.7, 0.76)) * (1 - ss(up(0.9, 0.975))));
}

const PIER_Z = 1.22;
/** Spaced to keep the repair close-up (x ≈ 0–2.5) clear. */
const HOISTS = [-4.1, -2.6, -1.1, 2.9, 4.3];

/**
 * Ship lift (syncrolift type): a platform with keel blocks hoisted between two fixed piers.
 * Large yachts are slipped this way or in a floating dock; a travel-lift tops out far below 2,500 t.
 */
function Lift({ pose }: { pose: React.MutableRefObject<BoatPose> }) {
  const group = useRef<THREE.Group>(null);
  const platform = useRef<THREE.Group>(null);
  const cables = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useMemo(
    () => ({
      concrete: new THREE.MeshStandardMaterial({ color: '#8a8780', roughness: 0.92 }),
      deck: new THREE.MeshStandardMaterial({ color: '#3a4249', roughness: 0.7, metalness: 0.35 }),
      yellow: new THREE.MeshStandardMaterial({ color: '#e0b324', roughness: 0.5 }),
      wood: new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 }),
      hoist: new THREE.MeshStandardMaterial({ color: '#2e5a7a', roughness: 0.45, metalness: 0.4 }),
      cable: new THREE.MeshStandardMaterial({ color: '#1b1e21', roughness: 0.4, metalness: 0.8 }),
    }),
    [],
  );
  /** Keel blocks sized to the keel line, so the hull lands on all of them at once. */
  const blocks = useMemo(() => {
    const out: { x: number; h: number }[] = [];
    for (let x = -2.4; x <= 2.5; x += 0.42) out.push({ x, h: Math.max(0.03, keelY(uOfX(x)) + KEEL_CLEAR) });
    return out;
  }, []);

  useFrame(() => {
    const v = liftAmount(live.smooth);
    const g = group.current;
    const pl = platform.current;
    if (!g || !pl) return;
    g.visible = v > 0.002;
    // piers break the surface first, then the platform follows the boat
    g.position.y = (1 - v) * -1.25;
    const top = Math.min(pose.current.y, DRY_Y) - KEEL_CLEAR - (1 - v) * 1.3;
    pl.position.y = top - g.position.y;
    cables.current.forEach((c) => {
      if (!c) return;
      const len = Math.max(0.01, 0.44 - pl.position.y);
      c.scale.y = len;
      c.position.y = 0.44 - len / 2;
    });
  });

  return (
    <group ref={group} visible={false}>
      {[1, -1].map((side) => (
        <group key={side}>
          <mesh position={[0, -0.5, side * (PIER_Z + 0.55)]} material={mats.concrete}>
            <boxGeometry args={[11.5, 1.5, 1.1]} />
          </mesh>
          <mesh position={[0, 0.252, side * (PIER_Z + 0.04)]} material={mats.yellow}>
            <boxGeometry args={[11.5, 0.006, 0.05]} />
          </mesh>
          {HOISTS.map((x, k) => (
            <group key={k}>
              <mesh position={[x, 0.36, side * (PIER_Z + 0.16)]} material={mats.hoist}>
                <boxGeometry args={[0.28, 0.22, 0.3]} />
              </mesh>
              <mesh position={[x, 0.42, side * (PIER_Z - 0.02)]} material={mats.hoist}>
                <boxGeometry args={[0.1, 0.05, 0.16]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      <group ref={platform}>
        <mesh position={[0, -0.09, 0]} material={mats.deck}>
          <boxGeometry args={[10.4, 0.18, PIER_Z * 2 - 0.06]} />
        </mesh>
        {[1, -1].map((side) => (
          <mesh key={side} position={[0, 0.002, side * (PIER_Z - 0.09)]} material={mats.yellow}>
            <boxGeometry args={[10.4, 0.006, 0.03]} />
          </mesh>
        ))}
        {blocks.map((b, k) => (
          <group key={k} position={[b.x, 0, 0]}>
            <mesh position={[0, (b.h - 0.012) / 2, 0]} material={mats.deck}>
              <boxGeometry args={[0.1, b.h - 0.012, 0.16]} />
            </mesh>
            <mesh position={[0, b.h - 0.006, 0]} material={mats.wood}>
              <boxGeometry args={[0.11, 0.012, 0.17]} />
            </mesh>
          </group>
        ))}
      </group>
      {[1, -1].flatMap((side) =>
        HOISTS.map((x, k) => (
          <mesh key={`${side}${k}`} ref={(el) => void (cables.current[(side > 0 ? 0 : HOISTS.length) + k] = el)} position={[x, 0.2, side * (PIER_Z - 0.04)]} material={mats.cable}>
            <cylinderGeometry args={[0.006, 0.006, 1, 6]} />
          </mesh>
        )),
      )}
    </group>
  );
}

function Rig({ pose, reduced }: { pose: React.MutableRefObject<BoatPose>; reduced: boolean }) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3());
  const wide = size.width > 760;

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = wide ? 32 : 44;
    if (wide) cam.setViewOffset(size.width, size.height, -size.width * 0.13, 0, size.width, size.height);
    else cam.setViewOffset(size.width, size.height, 0, size.height * 0.15, size.width, size.height);
    cam.updateProjectionMatrix();
  }, [camera, size, wide]);

  useFrame((state, dt) => {
    live.smooth = reduced ? live.progress : THREE.MathUtils.damp(live.smooth, live.progress, 4.2, Math.min(dt, 0.05));
    const s = sample(live.smooth);
    const dist = wide ? 1 : 1.5;
    look.current.set(...s.tgt);
    // subtle parallax from pointer, decorative only
    const px = reduced ? 0 : state.pointer.x * 0.25 + Math.sin(state.clock.elapsedTime * 0.11) * 0.5 * clamp(1 - live.smooth / 0.08);
    const py = reduced ? 0 : state.pointer.y * 0.12;
    camera.position.set(s.cam[0] + px, s.cam[1] + py, s.cam[2]).sub(look.current).multiplyScalar(dist).add(look.current);
    camera.lookAt(look.current);
    const inWater = clamp(1 - s.y / 0.3);
    pose.current.inWater = inWater;
    focus.target.copy(look.current);
    const rep = clamp(1 - Math.abs(live.smooth - (REPAIR_RANGE[0] + REPAIR_RANGE[1]) / 2) / 0.12);
    focus.bokeh = 0.5 + 4.5 * rep;
    pose.current.y = s.y;
    pose.current.rotY = s.rotY;
    pose.current.explode = s.explode;
    pose.current.bob = reduced ? 0 : inWater;
  });
  return null;
}

function FocusDriver({ dof }: { dof: React.RefObject<DepthOfFieldEffect | null> }) {
  useFrame(() => {
    const d = dof.current;
    if (!d) return;
    if (d.target) d.target.copy(focus.target);
    else d.target = focus.target.clone();
    d.bokehScale = focus.bokeh;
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
  const pose = useRef<BoatPose>({ y: 0, rotY: 0, explode: 0, bob: 1, inWater: 1 });
  const mobile = typeof window !== 'undefined' && window.innerWidth < 760;
  const dprMax = mobile ? 1.5 : 2;
  const [dpr, setDpr] = useState(dprMax);
  const dofRef = useRef<DepthOfFieldEffect>(null);

  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={dpr}
      gl={{ antialias: false, powerPreference: 'high-performance', localClippingEnabled: true } as THREE.WebGLRendererParameters & { localClippingEnabled: boolean }}
      camera={{ position: [9, 2, 11], fov: 32, near: 0.1, far: 500 }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
        gl.toneMapping = THREE.NoToneMapping;
      }}
      aria-hidden="true"
    >
 <PerformanceMonitor
        onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))}
        onIncline={() => setDpr((d) => Math.min(dprMax, d + 0.25))}
        flipflops={3}
        onFallback={() => setDpr(0.75)}
      />
      <fog attach="fog" args={['#525a63', 45, 170]} />
      <Suspense fallback={null}>
        <Sky />
        <Environment files="/hdri/kiara_1_dawn_1k.hdr" frames={1} resolution={512} environmentIntensity={0.75} environmentRotation={[0, 2.2, 0]}>
          {/* studio strips: crisp, long highlights along the gloss paint */}
          <Lightformer form="rect" intensity={2.4} color="#ffffff" position={[0, 9, -2]} rotation-x={Math.PI / 2} scale={[40, 1.6, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#dfeaf2" position={[0, 4, 14]} scale={[40, 0.6, 1]} />
          <Lightformer form="rect" intensity={1.0} color="#dfeaf2" position={[0, 2, -14]} rotation-y={Math.PI} scale={[40, 0.5, 1]} />
          <Lightformer form="circle" intensity={3} color="#ffcf9e" position={[-10, 1.4, -15]} scale={4} />
        </Environment>
        <hemisphereLight args={['#9fc4dc', '#05101a', 0.35]} />
        <directionalLight position={[-6, 4, -9]} intensity={2.2} color="#ffd3ad" />
        <directionalLight position={[8, 9, 10]} intensity={0.9} color="#cfe3f2" />
        <Boat pose={pose} mobile={mobile} />
        <Lift pose={pose} />
        <Ocean mobile={mobile} />
        <Rig pose={pose} reduced={reduced} />
        <FocusDriver dof={dofRef} />
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <SMAA />
          {mobile ? null : <DepthOfField ref={dofRef} target={[0, 1, 0]} focalLength={0.03} bokehScale={1.2} height={540} />}
          <Bloom mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.25} intensity={0.4} radius={0.65} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <HueSaturation saturation={0.06} />
          <BrightnessContrast contrast={0.07} />
          <Vignette eskil={false} offset={0.22} darkness={0.62} />
        </EffectComposer>
        <Ready />
      </Suspense>
    </Canvas>
  );
}
