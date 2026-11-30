'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Environment, PerformanceMonitor } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, ToneMapping, SMAA } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { Boat, type BoatPose } from './boat';
import { live, setState, clamp } from './store';


type Key = { p: number; cam: [number, number, number]; tgt: [number, number, number]; y: number; rotY: number; explode: number };

/** Camera path. Two keys share a pose during the repair chapter so the scroll scrubs the repair, not the camera. */
const KEYS: Key[] = [
  { p: 0.0, cam: [9.6, 2.1, 11.6], tgt: [0.6, 0.7, 0], y: 0, rotY: 0, explode: 0 },
  { p: 0.16, cam: [0.4, 2.9, 16.5], tgt: [0, 1.9, 0], y: 2.15, rotY: 0, explode: 0 },
  { p: 0.3, cam: [4.9, 2.95, 5.2], tgt: [2.55, 2.4, 0.9], y: 2.0, rotY: 0, explode: 0 },
  { p: 0.46, cam: [4.6, 2.85, 4.9], tgt: [2.55, 2.4, 0.9], y: 2.0, rotY: 0, explode: 0 },
  { p: 0.62, cam: [10.5, 6.4, 17], tgt: [0, 2.8, 0], y: 4.9, rotY: -0.45, explode: 1 },
  { p: 0.8, cam: [-9.2, 2.6, 9.8], tgt: [0.4, 1.9, 0], y: 2.0, rotY: 0, explode: 0 },
  { p: 1.0, cam: [10.8, 1.05, 8.4], tgt: [0, 0.55, 0], y: 0, rotY: 0.25, explode: 0 },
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
    const px = reduced ? 0 : state.pointer.x * 0.25;
    const py = reduced ? 0 : state.pointer.y * 0.12;
    camera.position.set(s.cam[0] + px, s.cam[1] + py, s.cam[2]).sub(look.current).multiplyScalar(dist).add(look.current);
    camera.lookAt(look.current);
    const inWater = clamp(1 - s.y / 0.6);
    pose.current.y = s.y;
    pose.current.rotY = s.rotY;
    pose.current.explode = s.explode;
    pose.current.bob = reduced ? 0 : inWater;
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
  const pose = useRef<BoatPose>({ y: 0, rotY: 0, explode: 0, bob: 1 });
  const mobile = typeof window !== 'undefined' && window.innerWidth < 760;
  const dprMax = mobile ? 1.5 : 2;
  const [dpr, setDpr] = useState(dprMax);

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
        <Environment files="/hdri/kiara_1_dawn_1k.hdr" environmentIntensity={0.7} environmentRotation={[0, 2.2, 0]} />
        <hemisphereLight args={['#9fc4dc', '#05101a', 0.35]} />
        <directionalLight position={[-6, 4, -9]} intensity={2.2} color="#ffd3ad" />
        <directionalLight position={[8, 9, 10]} intensity={0.9} color="#cfe3f2" />
        <Boat pose={pose} mobile={mobile} />
        <Ocean mobile={mobile} />
        <Rig pose={pose} reduced={reduced} />
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <SMAA />
          <Bloom mipmapBlur luminanceThreshold={1.05} luminanceSmoothing={0.25} intensity={0.4} radius={0.65} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette eskil={false} offset={0.22} darkness={0.62} />
        </EffectComposer>
        <Ready />
      </Suspense>
    </Canvas>
  );
}
