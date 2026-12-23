'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SPOT, spray } from './yacht';
import { REPAIR_RANGE, clamp, live, wake } from './store';

const N = 700;
const LIFE = 1.1;

/** Overspray behind the paint front and dust from the grinder. One small pool, idle unless something is being worked. */
export function Mist({ color }: { color: () => THREE.Color }) {
  const s = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.4, 'rgba(255,255,255,.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3).fill(999);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, size: 0.1, opacity: 0.2 });
    return { geo, pos, mat, vel: new Float32Array(N * 3), age: new Float32Array(N).fill(LIFE + 1), next: 0, carry: 0, alive: false };
  }, []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const r = clamp((live.smooth - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0])) * 4;
    const dust = r > 0.8 && r < 1.5;
    const rate = spray.active ? 520 : dust ? 150 : 0;
    if (!rate && !s.alive) return;
    if (dust) wake(1.2);
    s.mat.color.copy(spray.active ? color() : new THREE.Color('#c9d2d6')).lerp(new THREE.Color('#ffffff'), 0.4);
    s.mat.size = spray.active ? 0.13 : 0.02;
    s.mat.opacity = spray.active ? 0.13 : 0.5;
    s.carry += rate * dt;
    while (s.carry >= 1) {
      s.carry--;
      const i = s.next;
      s.next = (i + 1) % N;
      const j = i * 3;
      s.age[i] = 0;
      if (spray.active) {
        const side = Math.random() > 0.35 ? 1 : -1;
        const half = 0.72 * Math.min(1, Math.sqrt(Math.max(0, (4.4 - spray.x) / 3.4))) * (spray.x < -4 ? 0.9 : 1);
        s.pos[j] = spray.x + (Math.random() - 0.5) * 0.2;
        s.pos[j + 1] = 0.05 + Math.random() * 0.5;
        s.pos[j + 2] = side * (half + 0.05);
        s.vel[j] = (Math.random() - 0.6) * 0.4;
        s.vel[j + 1] = (Math.random() - 0.3) * 0.25;
        s.vel[j + 2] = side * (0.15 + Math.random() * 0.3);
      } else {
        s.pos[j] = SPOT.x + (Math.random() - 0.5) * 0.2;
        s.pos[j + 1] = SPOT.y + (Math.random() - 0.5) * 0.1;
        s.pos[j + 2] = 0.56 + Math.random() * 0.04;
        s.vel[j] = -0.2 - Math.random() * 0.5;
        s.vel[j + 1] = (Math.random() - 0.4) * 0.4;
        s.vel[j + 2] = 0.2 + Math.random() * 0.5;
      }
    }
    const k = Math.exp(-1.8 * dt);
    s.alive = false;
    for (let i = 0; i < N; i++) {
      if (s.age[i] > LIFE) continue;
      s.alive = true;
      s.age[i] += dt;
      const j = i * 3;
      if (s.age[i] > LIFE) {
        s.pos[j] = 999;
        continue;
      }
      s.vel[j] *= k;
      s.vel[j + 1] = s.vel[j + 1] * k - 0.12 * dt;
      s.vel[j + 2] *= k;
      s.pos[j] += s.vel[j] * dt;
      s.pos[j + 1] += s.vel[j + 1] * dt;
      s.pos[j + 2] += s.vel[j + 2] * dt;
    }
    s.geo.attributes.position.needsUpdate = true;
  });
  return <points geometry={s.geo} material={s.mat} frustumCulled={false} />;
}
