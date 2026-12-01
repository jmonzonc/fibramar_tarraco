'use client';

import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { hullPoint } from '@/components/experience/hull';
import { Boat, DAMAGE_S, DAMAGE_U, sweep, type Pose } from './boat';
import { Sample } from './sample';
import { STEPS, clamp, getState, setState } from './store';

const BG = '#0a1c28';
const SAMPLE_AT: [number, number, number] = [0, 0.6, 18];

type Target = { cam: THREE.Vector3; tgt: THREE.Vector3; y: number; rotY: number; explode: number; labels: number; damage: number; wet: number; sample: number; spin: number };

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function targetFor(stepId: string, dmg: THREE.Vector3): Target {
  const base: Target = { cam: v(12.5, 3.4, 14.5), tgt: v(0.6, 1.1, 0), y: 0, rotY: 0, explode: 0, labels: 0, damage: 0, wet: 1, sample: 0, spin: 1 };
  const S = v(...SAMPLE_AT);
  const sampleCam = { cam: S.clone().add(v(-1.8, 3.7, -9.6)), tgt: S.clone().add(v(-0.65, 0.25, 0.7)), wet: 0, spin: 0 };
  switch (stepId) {
    case 'dry':
      return { ...base, cam: v(0.8, 3.4, 19), tgt: v(0, 1.9, 0), y: 1.35, wet: 0, spin: 0 };
    case 'diagnosis':
      return { ...base, cam: dmg.clone().add(v(3.6, 1.3, 7.6)), tgt: dmg.clone().add(v(-1.0, -0.1, 0)), y: 1.35, wet: 0, damage: 1, spin: 0 };
    case 'grind':
      return { ...base, ...sampleCam, y: 1.35, sample: 1 };
    case 'laminate':
      return { ...base, ...sampleCam, y: 1.35, sample: 2 };
    case 'fair':
      return { ...base, ...sampleCam, y: 1.35, sample: 3 };
    case 'finish':
      return { ...base, ...sampleCam, y: 1.35, sample: 4 };
    case 'layers':
      return { ...base, cam: v(13.5, 7.4, 21.5), tgt: v(0, 2.5, 0), y: 4.6, rotY: -0.45, explode: 1, labels: 1, wet: 0, sample: 4, spin: 0 };
    case 'paint':
      return { ...base, cam: v(-12, 3.7, 13.2), tgt: v(0.3, 1.8, 0), y: 1.35, wet: 0, sample: 4, spin: 0 };
    case 'launch':
      return { ...base, cam: v(15.5, 3.1, 13.5), tgt: v(0.4, 1.0, 0), y: 0, rotY: 0.3, wet: 1, sample: 4, spin: 0 };
    default:
      return base;
  }
}

/** Studio floor that turns into stylised water: grid when dry, moving wave lines when wet. */
function Floor({ wet }: { wet: React.MutableRefObject<number> }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, wet: { value: 1 }, bg: { value: new THREE.Color(BG) } },
        vertexShader: 'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: `uniform float t;uniform float wet;uniform vec3 bg;varying vec3 wp;
          float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
          float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
          void main(){
            vec2 p=wp.xz;
            float d=length(p-vec2(0.,6.));
            // dry: workshop floor with a fine grid
            vec2 g=abs(fract(p*.5)-.5)/fwidth(p*.5);
            float grid=1.-min(min(g.x,g.y),1.);
            vec3 dry=vec3(.055,.13,.18)+grid*vec3(.05,.09,.11);
            // wet: long, slow wave lines
            float w=p.y*1.6+n(p*.35+t*.15)*3.+sin(p.x*.25+t*.6)*.6;
            float line=smoothstep(.06,0.,abs(fract(w)-.5)-.44);
            vec3 water=vec3(.035,.1,.15)+line*vec3(.12,.24,.3)*(.5+.5*n(p*.8-t*.2));
            vec3 c=mix(dry,water,wet);
            c=mix(c,bg,smoothstep(14.,38.,d));
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useFrame((s) => {
    mat.uniforms.t.value = s.clock.elapsedTime;
    mat.uniforms.wet.value = wet.current;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} material={mat}>
      <planeGeometry args={[200, 200]} />
    </mesh>
  );
}

function SweepLine() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    m.visible = sweep.on > 0;
    m.position.x = sweep.x;
  });
  return (
    <mesh ref={ref} position={[0, 2.6, 0]}>
      <boxGeometry args={[0.03, 3.6, 3.8]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} />
    </mesh>
  );
}

function Rig({ pose, wet, stage, reduced }: { pose: React.MutableRefObject<Pose>; wet: React.MutableRefObject<number>; stage: React.MutableRefObject<number>; reduced: boolean }) {
  const { camera, size } = useThree();
  const wide = size.width > 760;
  const cur = useRef<{ cam: THREE.Vector3; tgt: THREE.Vector3; spin: number } | null>(null);
  const dmg = useMemo(() => hullPoint('topside', DAMAGE_U, DAMAGE_S, new THREE.Vector3()), []);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = wide ? 30 : 40;
    if (wide) cam.setViewOffset(size.width, size.height, -size.width * 0.15, size.height * 0.02, size.width, size.height);
    else cam.setViewOffset(size.width, size.height, 0, size.height * 0.17, size.width, size.height);
    cam.updateProjectionMatrix();
  }, [camera, size, wide]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = getState();
    const id = STEPS[s.step].id;
    const tg = targetFor(id, dmg.clone().setY(dmg.y + 1.35));
    const dist = wide ? 1 : STEPS[s.step].group === 'repair' && id !== 'diagnosis' ? 2.1 : 1.7;
    tg.cam.sub(tg.tgt).multiplyScalar(dist).add(tg.tgt);
    if (!cur.current) cur.current = { cam: tg.cam.clone(), tgt: tg.tgt.clone(), spin: 0 };
    const c = cur.current;
    const lam = reduced ? 1000 : 2.6;
    const d = (a: number, b: number, l = lam) => THREE.MathUtils.damp(a, b, l, dt);
    c.cam.set(d(c.cam.x, tg.cam.x), d(c.cam.y, tg.cam.y), d(c.cam.z, tg.cam.z));
    c.tgt.set(d(c.tgt.x, tg.tgt.x), d(c.tgt.y, tg.tgt.y), d(c.tgt.z, tg.tgt.z));
    // slow orbit only on the opening shot
    c.spin = d(c.spin, tg.spin, 1.5);
    const orbit = reduced ? 0 : Math.sin(state.clock.elapsedTime * 0.12) * 0.9 * c.spin;
    camera.position.set(c.cam.x + orbit, c.cam.y, c.cam.z - orbit * 0.4);
    camera.lookAt(c.tgt);

    const p = pose.current;
    p.y = d(p.y, tg.y);
    p.rotY = d(p.rotY, tg.rotY);
    p.explode = d(p.explode, tg.explode, reduced ? 1000 : 3.4);
    p.labels = d(p.labels, tg.explode > 0 ? clamp((p.explode - 0.6) / 0.35) : 0, 6);
    p.damage = d(p.damage, tg.damage, 4);
    wet.current = d(wet.current, tg.wet, 2);
    stage.current = d(stage.current, tg.sample, reduced ? 1000 : 1.6);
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

export default function StudioScene({ reduced, active }: { reduced: boolean; active: boolean }) {
  const pose = useRef<Pose>({ y: 0, rotY: 0, explode: 0, labels: 0, damage: 0 });
  const wet = useRef(1);
  const stage = useRef(0);
  const mobile = typeof window !== 'undefined' && window.innerWidth < 760;

  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={[1, mobile ? 2 : 2]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [9, 2.7, 11], fov: 30, near: 0.1, far: 300 }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      aria-hidden="true"
    >
      <color attach="background" args={[BG]} />
      <hemisphereLight args={['#dfefff', '#0a1c28', 0.9]} />
      <directionalLight position={[6, 10, 8]} intensity={1.6} />
      <directionalLight position={[-8, 5, -6]} intensity={0.6} color="#bcd7ea" />
      <Suspense fallback={null}>
        <Environment frames={1} resolution={256}>
          <Lightformer form="rect" intensity={2} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[30, 8, 1]} />
          <Lightformer form="rect" intensity={1.2} position={[-12, 4, 6]} rotation-y={Math.PI / 2} scale={[20, 3, 1]} />
          <Lightformer form="rect" intensity={1.2} position={[12, 4, -6]} rotation-y={-Math.PI / 2} scale={[20, 3, 1]} />
          <Lightformer form="rect" intensity={0.6} color="#9ec3da" position={[0, 2, 14]} scale={[30, 2, 1]} />
        </Environment>
        <Floor wet={wet} />
        <ContactShadows position={[0, 0.005, 0]} scale={16} far={4} blur={2.4} opacity={0.55} resolution={1024} color="#020a10" />
        <ContactShadows position={[SAMPLE_AT[0], 0.005, SAMPLE_AT[2] + 0.9]} scale={8} far={2} blur={2} opacity={0.5} resolution={512} frames={1} color="#020a10" />
        <Boat pose={pose} mobile={mobile} />
        <SweepLine />
        <Sample stage={stage} position={SAMPLE_AT} />
        <Rig pose={pose} wet={wet} stage={stage} reduced={reduced} />
        <Ready />
      </Suspense>
    </Canvas>
  );
}

