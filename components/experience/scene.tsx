'use client';

import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Yacht } from './yacht';
import { FLOOR, NOISE, SKY, bakeEnvironments, look, lookAt } from './look';
import { clamp, live, setState, smoothstep, wake } from './store';

type V3 = [number, number, number];
type Key = { p: number; cam: V3; tgt: V3; fov?: number };

/**
 * Camera path. The boat never moves. Pairs of keys share a pose, so the repair and the
 * cutaway are scrubbed by the scroll while the camera holds.
 */
const WIDE: Key[] = [
  { p: 0.0, cam: [8.3, 0.5, 6.5], tgt: [0.42, 0.46, 0] },
  { p: 0.06, cam: [8.4, 0.7, 6.9], tgt: [0.42, 0.45, 0] },
  { p: 0.17, cam: [6.9, 0.3, 10.2], tgt: [-0.1, 0.42, 0] },
  { p: 0.285, cam: [3.75, 0.55, 3.0], tgt: [2.2, 0.28, 0.5] },
  { p: 0.46, cam: [3.3, 0.5, 2.7], tgt: [2.2, 0.28, 0.5] },
  { p: 0.53, cam: [0.6, 0.85, 9.6], tgt: [-1.45, 0.42, 0.5] },
  { p: 0.69, cam: [-1.2, 0.7, 9.2], tgt: [-1.45, 0.42, 0.5] },
  { p: 0.8, cam: [-7.9, 2.35, 10.4], tgt: [-0.45, 0.5, 0] },
  { p: 0.865, cam: [-7.2, 2.1, 10.9], tgt: [-0.45, 0.5, 0] },
  { p: 1.0, cam: [9.0, 0.7, 6.6], tgt: [0.3, 0.6, 0] },
];
const TALL: Key[] = [
  { p: 0.0, cam: [8.6, 1.2, 6.2], tgt: [1.0, 0.45, 0] },
  { p: 0.06, cam: [8.4, 1.3, 6.4], tgt: [0.95, 0.45, 0] },
  { p: 0.17, cam: [9.4, 0.7, 5.6], tgt: [1.0, 0.42, 0] },
  { p: 0.285, cam: [3.7, 0.5, 2.8], tgt: [2.28, 0.28, 0.5] },
  { p: 0.46, cam: [3.3, 0.45, 2.5], tgt: [2.28, 0.28, 0.5] },
  { p: 0.53, cam: [5.8, 1.1, 5.4], tgt: [-0.1, 0.35, 0.3] },
  { p: 0.69, cam: [5.2, 1.0, 5.8], tgt: [-0.1, 0.35, 0.3] },
  { p: 0.8, cam: [-7.6, 2.4, 6.6], tgt: [-0.9, 0.4, 0] },
  { p: 0.865, cam: [-7.2, 2.2, 6.9], tgt: [-0.9, 0.4, 0] },
  { p: 1.0, cam: [8.8, 1.0, 5.8], tgt: [0.9, 0.55, 0] },
];

const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

function sample(keys: Key[], p: number, cam: THREE.Vector3, tgt: THREE.Vector3) {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1].p) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = ease(clamp((p - a.p) / (b.p - a.p)));
  tgt.set(...a.tgt).lerp(V.set(...b.tgt), t);
  // swing around the target rather than cutting through the boat
  const oa = A.set(...a.cam).sub(V.set(...a.tgt));
  const ob = B.set(...b.cam).sub(V.set(...b.tgt));
  const ra = Math.hypot(oa.x, oa.z);
  const rb = Math.hypot(ob.x, ob.z);
  const ta = Math.atan2(oa.x, oa.z);
  const tb = Math.atan2(ob.x, ob.z);
  const th = ta + (tb - ta) * t;
  const r = ra + (rb - ra) * t;
  cam.set(Math.sin(th) * r, oa.y + (ob.y - oa.y) * t, Math.cos(th) * r);
}
const V = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();

function Backdrop() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: look as unknown as Record<string, THREE.IUniform>,
        vertexShader: 'varying vec3 v;void main(){v=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec3 v;${SKY}
          float d(vec2 p){return fract(52.98*fract(dot(p,vec2(.0671,.00584))));}
          void main(){gl_FragColor=vec4(sky(normalize(v)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb+=(d(gl_FragCoord.xy)-.5)/200.;}`,
      }),
    [],
  );
  return (
    <mesh material={mat} renderOrder={-2} frustumCulled={false}>
      <sphereGeometry args={[150, 48, 24]} />
    </mesh>
  );
}

/** Dock floor and water are one plane: it sits at the waterline, drains to the concrete and floods again. */
function Dock({ quality }: { quality: { current: number } }) {
  const size = useThree((s) => s.size);
  const [normals, ao] = useLoader(THREE.TextureLoader, ['/textures/waternormals.jpg', '/textures/dock-ao.webp']);
  const mirror = useMemo(() => {
    normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
    const r = new Reflector(new THREE.PlaneGeometry(300, 300), {
      textureWidth: 512,
      textureHeight: 512,
      clipBias: 0.001,
      multisample: 0,
      shader: {
        name: 'Dock',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: 'uniform mat4 textureMatrix;varying vec4 vR;varying vec3 vW;void main(){vR=textureMatrix*vec4(position,1.);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse,uNormals,uAo;uniform float uTime,uWet,uLampI;uniform vec3 uLamp;
          varying vec4 vR;varying vec3 vW;
          ${SKY}${NOISE}
          float d(vec2 p){return fract(52.98*fract(dot(p,vec2(.0671,.00584))));}
          void main(){
            vec3 view=cameraPosition-vW;float dist=length(view);vec3 v=view/dist;
            // ripples: two crossing swells, calmer far away so the horizon never shimmers
            vec2 w=vW.xz;float t=uTime;
            vec3 n1=texture2D(uNormals,w*.19+vec2(t*.012,t*.009)).xyz*2.-1.;
            vec3 n2=texture2D(uNormals,w*.47+vec2(-t*.017,t*.013)).xyz*2.-1.;
            vec3 n3=texture2D(uNormals,w*.055+vec2(t*.004,-t*.003)).xyz*2.-1.;
            float amp=uWet*mix(.55,1.,uDawn);
            vec2 rip=(n1.xy*.5+n2.xy*.3+n3.xy*.6)*amp;
            vec3 N=normalize(vec3(rip.x*.16,1.,rip.y*.16));
            vec2 uv=vR.xy/vR.w;
            float fres=.03+.97*pow(1.-max(dot(v,N),0.),4.6);
            // --- dry dock: sealed concrete, damp in the joints
            float c=fbm(w*1.3), c2=fbm(w*7.);
            float damp=smoothstep(.46,.62,fbm(w*.55+4.))*uNight;
            vec2 slab=abs(fract(w*vec2(.21,.25)+vec2(.1,.5))-.5);
            float joint=smoothstep(.496,.4985,max(slab.x,slab.y))*uNight;
            vec3 conc=mix(vec3(.030,.043,.052),vec3(.052,.068,.078),c)*(.86+.28*c2)*uNight + mix(vec3(.60,.655,.68),vec3(.66,.71,.735),c)*uBooth + vec3(.05,.07,.08)*uDawn;
            conc*=1.-joint*.35;
            float occ=texture2D(uAo,vec2((w.x)/12.+.5,.5-w.y/3.5)).r;
            if(abs(w.x)>5.9||abs(w.y)>1.7)occ=1.;
            // pools of light under the roof tubes
            conc+=vec3(.05,.07,.085)*uNight*exp(-pow(w.y*.22,2.))*(.5+.5*cos(w.x*2.24))*exp(-abs(w.x)*.1);
            float gloss=mix(.10+.34*damp,.16,uBooth);
            // --- reflection: rippled when wet, stretched and softened when dry
            vec3 refl=vec3(0.);
            float spread=(1.-uWet)*.012;
            float j=h21(gl_FragCoord.xy*.37);
            for(int i=0;i<7;i++){
              float k=(float(i)+j)/7.;
              vec2 o=rip*vec2(.05,.085)*(.6+.4*k)+vec2(sin(k*9.+j*6.)*spread*.45,(k*2.-1.)*spread*1.5);
              refl+=texture2D(tDiffuse,clamp(uv+o,.001,.999)).rgb;
            }
            refl/=7.;
            vec3 deep=vec3(.004,.016,.024)*uNight+vec3(.012,.075,.105)*uDawn+vec3(.4,.5,.54)*uBooth;
            vec3 water=mix(deep,refl,clamp(fres*1.12+.05,0.,1.));
            // sun glitter
            vec3 H=normalize(v+SUN);
            water+=vec3(1.,.72,.44)*uDawn*pow(max(dot(normalize(vec3(rip.x*.42,1.,rip.y*.42)),H),0.),260.)*3.2;
            vec3 dry=conc*mix(.12,1.,occ)+refl*(gloss*.35+fres*(.35+gloss));
            // lamp streak on the floor
            float lz=vW.z-uLamp.z;
            dry+=conc*uLampI*.9/(1.+pow(w.x-uLamp.x,2.)*2.+lz*lz)*occ;
            vec3 col=mix(dry,water,smoothstep(.0,1.,uWet));
            // melt into the backdrop at the horizon
            vec3 hz=sky(normalize(vec3(-v.x,0.0,-v.z)));
            col=mix(col,hz,smoothstep(14.,mix(46.,90.,uDawn),dist));
            gl_FragColor=vec4(col,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            gl_FragColor.rgb+=(j-.5)/200.;
          }`,
      },
    });
    const m = r.material as THREE.ShaderMaterial;
    Object.assign(m.uniforms, look, { uNormals: { value: normals }, uAo: { value: ao } });
    r.rotation.x = -Math.PI / 2;
    return r;
  }, [normals, ao]);

  const applied = useRef('');
  useFrame(() => {
    const { level } = lookAt(live.smooth);
    mirror.position.y = level;
    const k = quality.current;
    const w = Math.round(Math.min(1100, size.width * k));
    const h = Math.round((w * size.height) / size.width);
    const key = `${w}x${h}`;
    if (applied.current !== key) {
      applied.current = key;
      mirror.getRenderTarget().setSize(w, h);
    }
  });
  useEffect(() => () => mirror.dispose(), [mirror]);
  return <primitive object={mirror} />;
}

/** Keel blocks and the hall's roof tubes. */
function Hall() {
  const tubes = useRef<THREE.InstancedMesh>(null);
  const { block, tube } = useMemo(
    () => ({
      block: new THREE.MeshStandardMaterial({ color: '#5d4a37', roughness: 0.9, envMapIntensity: 0.5 }),
      tube: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    }),
    [],
  );
  const blocks = useMemo(() => {
    const g = new THREE.BoxGeometry(0.1, 0.07, 0.62);
    const n = 12;
    const im = new THREE.InstancedMesh(g, block, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) im.setMatrixAt(i, m.makeTranslation(-3.6 + i * 0.6, FLOOR + 0.03, 0));
    return im;
  }, [block]);
  const roof = useMemo(() => {
    const n = 11;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.02, 5.2), tube, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) im.setMatrixAt(i, m.makeTranslation((i - 5) * 2.8, 2.75, -1.1));
    im.frustumCulled = false;
    return im;
  }, [tube]);
  useFrame(() => {
    const on = look.uNight.value * smoothstep(0.03, 0.13, live.smooth);
    const b = look.uBooth.value;
    roof.visible = on > 0.02;
    tube.color.setRGB(0.86, 0.95, 1).multiplyScalar(on * 1.0 + b);
    blocks.visible = look.uWet.value < 0.98;
  });
  return (
    <>
      <primitive object={blocks} />
      <primitive object={roof} ref={tubes} />
    </>
  );
}

const isStill = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('still');

function Rig({ reduced, quality }: { reduced: boolean; quality: { current: number } }) {
  const { camera, size, invalidate, gl, scene, setDpr } = useThree();
  const envs = useMemo(() => bakeEnvironments(gl), [gl]);
  const key = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const v = useRef({ cam: new THREE.Vector3(), tgt: new THREE.Vector3(), px: 0, py: 0, slow: 0, fast: 0, last: 0, env: -1 });
  const wide = size.width / size.height > 0.95;
  const still = useMemo(isStill, []);
  // what the phone's address bar can cover: the boat is framed in the rest
  const bar = useMemo(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar')) || 0, [size]);

  useEffect(() => {
    live.invalidate = invalidate;
    // opened halfway down (reload, back button): start there instead of flying through every chapter
    live.smooth = live.progress;
    wake(0.6);
    return () => void (live.invalidate = () => {});
  }, [invalidate]);
  useEffect(() => () => envs.forEach((e) => e.dispose()), [envs]);

  useFrame((state, dtRaw) => {
    const s = v.current;
    const dt = Math.min(dtRaw, 0.1);
    // critically damped follow: smooth on trackpads, wheels and touch alike
    live.smooth = reduced || still ? live.progress : THREE.MathUtils.damp(live.smooth, live.progress, 6, dt);
    if (Math.abs(live.smooth - live.progress) < 1e-5) live.smooth = live.progress;
    const p = live.smooth;
    lookAt(p);

    const free = smoothstep(0.76, 0.8, p);
    if (!live.dragging) live.orbitTarget *= 1 - Math.min(1, dt * (free ? 0 : 6));
    if (p < 0.74 || (p > 0.875 && p < 0.96)) live.orbitTarget *= 0.9;
    live.orbit = THREE.MathUtils.damp(live.orbit, live.orbitTarget, 7, dt);
    s.px = THREE.MathUtils.damp(s.px, live.px, 4, dt);
    s.py = THREE.MathUtils.damp(s.py, live.py, 4, dt);

    sample(wide ? WIDE : TALL, p, s.cam, s.tgt);
    const calm = reduced ? 0 : 1;
    s.cam.applyAxisAngle(UP, live.orbit * free + (live.pointer ? s.px * 0.035 * calm : 0));
    s.cam.y = Math.max(0.12, s.cam.y + (live.pointer ? -s.py * 0.1 * calm : 0));
    const c = camera as THREE.PerspectiveCamera;
    // hold the framing on narrow and ultra-wide windows
    const aspect = size.width / size.height;
    // short phones: in the paint hall the copy reaches higher, so the boat steps back and up
    const short = wide ? 0 : clamp((760 - (size.height - bar)) / 100) * smoothstep(0.7, 0.8, p) * (1 - smoothstep(0.87, 0.95, p));
    const fit = wide ? Math.max(1, 1.6 / aspect) : Math.max(1, 0.5 / aspect) * (1 + 0.14 * short);
    c.position.copy(s.cam).multiplyScalar(fit).add(s.tgt);
    c.position.y = Math.max(c.position.y, 0.14);
    c.lookAt(s.tgt);
    c.fov = wide ? 30 : 46;
    // frame the boat in the space the copy leaves free
    const intro = 1 - smoothstep(0.05, 0.14, p);
    const outro = smoothstep(0.9, 0.98, p);
    if (wide) c.setViewOffset(size.width, size.height, -size.width * (0.15 * (1 - intro) * (1 - outro) + 0.045 * smoothstep(0.7, 0.8, p) * (1 - outro) + 0.02 * intro), size.height * (0.12 * intro + 0.1 * outro), size.width, size.height);
    else c.setViewOffset(size.width, size.height, 0, size.height * (0.2 + 0.035 * short) + bar * 0.5, size.width, size.height);
    c.updateProjectionMatrix();

    // light
    const L = look.uLamp.value;
    const auto = Math.sin(state.clock.elapsedTime * 0.35) * 2.6 + 0.6;
    const lx = live.pointer ? s.px * 4.6 + 0.4 : reduced ? 1.6 : auto;
    L.x = THREE.MathUtils.damp(L.x, p > 0.24 && !live.pointer ? 3.0 : lx, 4, dt);
    L.y = 0.75 - (live.pointer ? s.py * 0.35 : 0);
    const e = p < 0.735 ? 0 : p < 0.892 ? 1 : 2;
    if (e !== s.env) {
      s.env = e;
      scene.environment = envs[e];
    }
    const dip = Math.min(smoothstep(0, 0.018, Math.abs(p - 0.735)), smoothstep(0, 0.018, Math.abs(p - 0.892)));
    const hall = smoothstep(0.05, 0.15, p);
    scene.environmentIntensity = dip * (e === 0 ? 0.42 + hall * 0.5 : e === 1 ? 0.86 : 0.95);
    if (key.current) {
      const k = key.current;
      if (e === 2) k.position.set(-8, 1.6, -5), k.color.set('#ffb27a'), (k.intensity = 3.2 * dip);
      else k.position.set(5, 9, 7), k.color.set('#e6f1f8'), (k.intensity = dip * (e === 1 ? 1.1 : 0.25 + 0.8 * hall));
    }
    if (hemi.current) hemi.current.intensity = dip * (e === 2 ? 0.7 : e === 1 ? 0.5 : 0.12);

    const water = look.uWet.value > 0.01 && !reduced;
    if (water) look.uTime.value += dt;
    const lampMoving = Math.abs(L.x - lx) > 0.01 && look.uLampI.value > 0.01;
    const settling = Math.abs(s.px - live.px) + Math.abs(s.py - live.py) > 0.002 || Math.abs(live.orbit - live.orbitTarget) > 0.0005;
    if (live.smooth !== live.progress || water || lampMoving || settling || performance.now() / 1000 < live.awakeUntil) invalidate();

    // adaptive: trade reflection size first, then pixel density, never below 1.25x on dense screens
    if (!still && document.visibilityState === 'visible') {
      const now = performance.now();
      const gap = now - s.last;
      s.last = now;
      if (gap > 24 && gap < 200) s.slow++;
      else if (gap <= 24) s.fast++;
      if (s.slow + s.fast > 70) {
        if (s.slow > s.fast) {
          if (quality.current > 0.3) quality.current *= 0.6;
          else setDpr(Math.min(window.devicePixelRatio || 1, 1.25));
        }
        s.slow = s.fast = 0;
      }
    }
  });
  return (
    <>
      <directionalLight ref={key} />
      <hemisphereLight ref={hemi} args={['#cfe4f0', '#0a1a24', 0.3]} />
    </>
  );
}
const UP = new THREE.Vector3(0, 1, 0);

function Ready() {
  const gl = useThree((s) => s.gl);
  const n = useRef(0);
  useFrame(() => {
    // two drawn frames: shaders are compiled and the boat is on screen before the curtain lifts
    if (n.current < 3 && ++n.current === 3) requestAnimationFrame(() => setState({ ready: true }));
    else if (n.current < 3) live.invalidate();
  });
  useEffect(() => {
    const lost = (e: Event) => e.preventDefault();
    gl.domElement.addEventListener('webglcontextlost', lost);
    wake(1);
    return () => gl.domElement.removeEventListener('webglcontextlost', lost);
  }, [gl]);
  return null;
}

export default function Scene({ reduced, active }: { reduced: boolean; active: boolean }) {
  const quality = useRef(0.6);
  // coming back up to the story after it was parked off screen
  useEffect(() => {
    if (active) wake(0.6);
  }, [active]);
  const small = typeof window !== 'undefined' && window.innerWidth < 760;
  const dpr = typeof window !== 'undefined' ? Math.min(small ? 1.75 : 2, Math.max(1, window.devicePixelRatio || 1)) : 1;
  return (
    <Canvas
      resize={{ scroll: false }}
      frameloop={active ? 'demand' : 'never'}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ position: [9.2, 0.62, 7.4], fov: 30, near: 0.3, far: 400 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1;
      }}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <Rig reduced={reduced} quality={quality} />
        <Backdrop />
        <Yacht />
        <Dock quality={quality} />
        <Hall />
        <Ready />
      </Suspense>
    </Canvas>
  );
}
