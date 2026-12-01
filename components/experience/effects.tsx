'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { dotCanvas, waterline } from './hull';

type Spawn = (p: THREE.Vector3, v: THREE.Vector3) => void;

/**
 * Small CPU particle system. `rate` returns particles/second for this frame (0 = idle);
 * `spawn` sets the start position and velocity in the parent's space.
 */
export function Emitter({
  count,
  rate,
  spawn,
  color,
  size,
  life,
  drag = 1.2,
  gravity = -0.25,
  opacity = 0.6,
}: {
  count: number;
  rate: () => number;
  spawn: Spawn;
  color: () => THREE.Color;
  size: number;
  life: number;
  drag?: number;
  gravity?: number;
  opacity?: number;
}) {
  const sim = useMemo(() => {
    const pos = new Float32Array(count * 3).fill(9999);
    const vel = new Float32Array(count * 3);
    const age = new Float32Array(count).fill(life + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = new THREE.CanvasTexture(dotCanvas());
    const mat = new THREE.PointsMaterial({ size, map: tex, transparent: true, depthWrite: false, opacity, sizeAttenuation: true });
    return { pos, vel, age, geo, mat, next: 0, carry: 0 };
  }, [count, life, size, opacity]);
  const p = useRef(new THREE.Vector3());
  const v = useRef(new THREE.Vector3());

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = sim;
    s.mat.color.copy(color());
    s.carry += rate() * dt;
    while (s.carry >= 1) {
      s.carry -= 1;
      const i = s.next;
      s.next = (s.next + 1) % count;
      spawn(p.current, v.current);
      s.pos[i * 3] = p.current.x;
      s.pos[i * 3 + 1] = p.current.y;
      s.pos[i * 3 + 2] = p.current.z;
      s.vel[i * 3] = v.current.x;
      s.vel[i * 3 + 1] = v.current.y;
      s.vel[i * 3 + 2] = v.current.z;
      s.age[i] = 0;
    }
    const k = Math.exp(-drag * dt);
    let alive = false;
    for (let i = 0; i < count; i++) {
      if (s.age[i] > life) continue;
      alive = true;
      s.age[i] += dt;
      if (s.age[i] > life) {
        s.pos[i * 3 + 1] = 9999;
        continue;
      }
      s.vel[i * 3] *= k;
      s.vel[i * 3 + 1] = s.vel[i * 3 + 1] * k + gravity * dt;
      s.vel[i * 3 + 2] *= k;
      s.pos[i * 3] += s.vel[i * 3] * dt;
      s.pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt;
      s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
    }
    s.geo.attributes.position.needsUpdate = alive;
  });

  return <points geometry={sim.geo} material={sim.mat} frustumCulled={false} />;
}

/** Foam collar where the hull meets the water: noisy, moving, fades outward. */
export function Foam({ visible }: { visible: () => number }) {
  const { geo, mat } = useMemo(() => {
    const wl = waterline(0.0, 120);
    const inner = 0.0;
    const outer = 0.32;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const ring: THREE.Vector2[] = [...wl, ...wl.slice().reverse().map((p) => new THREE.Vector2(p.x, -p.y))];
    // stern closes across the transom
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[(i - 1 + n) % n];
      const b = ring[(i + 1) % n];
      const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
      let nrm = new THREE.Vector2(t.y, -t.x);
      if (nrm.dot(ring[i]) < 0) nrm = nrm.negate();
      for (const [k, d] of [
        [0, inner],
        [1, outer],
      ] as const) {
        pos.push(ring[i].x + nrm.x * d, 0, ring[i].y + nrm.y * d);
        uv.push(i / n, k);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      const b = ((i + 1) % n) * 2;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { t: { value: 0 }, a: { value: 1 } },
      vertexShader: 'varying vec2 vUv;varying vec3 wp;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float t;uniform float a;varying vec2 vUv;varying vec3 wp;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){float s=0.,m=.5;for(int i=0;i<5;i++){s+=m*n(p);p*=2.03;m*=.5;}return s;}
        void main(){
          float edge=1.-vUv.y;
          float f=fbm(wp.xz*3.2+vec2(t*.35,-t*.22))*.65+fbm(wp.xz*9.+vec2(-t*.6,t*.4))*.35;
          float foam=smoothstep(.42,.75,f*edge*1.35+edge*.35);
          float alpha=foam*pow(edge,1.6)*a*.85;
          gl_FragColor=vec4(vec3(.86,.9,.92),alpha);
          #include <colorspace_fragment>
        }`,
    });
    return { geo: g, mat: m };
  }, []);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    mat.uniforms.t.value = state.clock.elapsedTime;
    const v = visible();
    mat.uniforms.a.value = v;
    if (mesh.current) {
      mesh.current.visible = v > 0.01;
      // keep the collar on the water plane while the boat bobs
      const parent = mesh.current.parent;
      if (parent) mesh.current.position.y = -parent.position.y + 0.035;
    }
  });
  return <mesh ref={mesh} geometry={geo} material={mat} renderOrder={2} />;
}
