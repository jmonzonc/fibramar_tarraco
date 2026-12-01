'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { L, sheerY, sheerZ, loftGeometry, loftCap, nameCanvas, type Section } from './hull';

const X_AFT = -3.45;
const X_FWD = 1.95;
const SIDE_DECK = 0.2;
const HOUSE_H = 0.95;

const uOf = (x: number) => Math.min(1, Math.max(0, x / L + 0.5));

/** Main deckhouse: rounded, tumblehomed, with a raked windscreen sweeping down to the foredeck. */
export const house = (x: number): Section => {
  const u = uOf(x);
  const hw = Math.max(0.05, sheerZ(u) - SIDE_DECK);
  const fwd = x > 0.35 ? Math.pow(Math.max(0, (X_FWD - x) / (X_FWD - 0.35)), 0.72) : 1;
  const aftRound = x < X_AFT + 0.25 ? 0.92 + 0.08 * ((x - X_AFT) / 0.25) : 1;
  return { y: sheerY(u) + 0.005, h: Math.max(0.015, HOUSE_H * fwd * aftRound), hw: hw * (0.97 + 0.03 * fwd), top: hw * 0.84, n: 6 };
};

export function useTopworks(mobile: boolean) {
  return useMemo(() => {
    const nx = mobile ? 70 : 140;
    const nt = mobile ? 40 : 80;
    const body = loftGeometry(house, X_AFT, X_FWD, nx, nt);
    const cap = loftCap(house, X_AFT, -1);
    // glass: wrapped side windows (both sides) + raked windscreen
    const sideP = loftGeometry(house, X_AFT, X_FWD, 60, 14, { xRange: [-3.1, 0.85], tRange: [0.03, 0.19], offset: 0.006 });
    const sideS = loftGeometry(house, X_AFT, X_FWD, 60, 14, { xRange: [-3.1, 0.85], tRange: [0.81, 0.97], offset: 0.006 });
    const screen = loftGeometry(house, X_AFT, X_FWD, 40, 40, { xRange: [0.42, 1.5], tRange: [0.12, 0.88], offset: 0.006 });
    const aftGlass = loftCap(house, X_AFT, -1, 0.72, 0.03);
    aftGlass.translate(-0.004, 0, 0);

    // hardtop: plan shape extruded upward, with generous fillets
    const s0 = house(-1.6);
    const roofY = s0.y + s0.h;
    const w = s0.top + 0.08;
    const plan = new THREE.Shape();
    plan.moveTo(-3.35, -w + 0.25);
    plan.quadraticCurveTo(-3.35, -w, -3.1, -w);
    plan.lineTo(-0.9, -w);
    plan.bezierCurveTo(-0.2, -w, 0.1, -w * 0.6, 0.15, 0);
    plan.bezierCurveTo(0.1, w * 0.6, -0.2, w, -0.9, w);
    plan.lineTo(-3.1, w);
    plan.quadraticCurveTo(-3.35, w, -3.35, w - 0.25);
    plan.closePath();
    const hardtop = new THREE.ExtrudeGeometry(plan, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.05, bevelSegments: 6, curveSegments: 40 });
    hardtop.rotateX(-Math.PI / 2);
    hardtop.translate(0, roofY + 0.66, 0);

    const name = new THREE.CanvasTexture(nameCanvas('FIBRAMAR', 'TARRAGONA'));
    name.colorSpace = THREE.SRGBColorSpace;
    name.anisotropy = 8;

    return { body, cap, sideP, sideS, screen, aftGlass, hardtop, roofY, w, name };
  }, [mobile]);
}

export function Topworks({
  mobile,
  mats,
}: {
  mobile: boolean;
  mats: { white: THREE.Material; glass: THREE.Material; steel: THREE.Material; teak: THREE.Material; cushion: THREE.Material; dark: THREE.Material };
}) {
  const g = useTopworks(mobile);
  const struts: [number, number][] = [
    [-0.55, g.w - 0.16],
    [-0.55, -(g.w - 0.16)],
    [-3.0, g.w - 0.16],
    [-3.0, -(g.w - 0.16)],
  ];
  return (
    <group>
      <mesh geometry={g.body} material={mats.white} />
      <mesh geometry={g.cap} material={mats.white} />
      <mesh geometry={g.sideP} material={mats.glass} />
      <mesh geometry={g.sideS} material={mats.glass} />
      <mesh geometry={g.screen} material={mats.glass} />
      <mesh geometry={g.aftGlass} material={mats.glass} />
      <mesh geometry={g.hardtop} material={mats.white} />
      {struts.map(([x, z], i) => (
        <mesh key={i} position={[x, g.roofY + 0.34, z]} rotation={[0, 0, x > -1 ? -0.18 : 0.1]} material={mats.steel}>
          <cylinderGeometry args={[0.028, 0.034, 0.68, 16]} />
        </mesh>
      ))}
      {/* flybridge helm and seating */}
      <RoundedBox args={[0.5, 0.32, 0.9]} radius={0.06} smoothness={4} position={[-0.95, g.roofY + 0.16, 0.35]} material={mats.white} />
      <RoundedBox args={[0.9, 0.2, 1.6]} radius={0.07} smoothness={4} position={[-2.45, g.roofY + 0.1, 0]} material={mats.cushion} />
      <RoundedBox args={[0.18, 0.36, 1.6]} radius={0.06} smoothness={4} position={[-2.95, g.roofY + 0.28, 0]} material={mats.cushion} />
      {/* radar and antennas */}
      <group position={[-1.6, g.roofY + 0.78, 0]}>
        <mesh material={mats.white} position={[0, 0.09, 0]}>
          <cylinderGeometry args={[0.2, 0.23, 0.16, 40]} />
        </mesh>
        <mesh material={mats.white} position={[0, 0.2, 0]}>
          <sphereGeometry args={[0.2, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh material={mats.steel} position={[-0.55, 0.32, 0.5]} rotation={[0, 0, 0.08]}>
          <cylinderGeometry args={[0.008, 0.012, 0.65, 8]} />
        </mesh>
        <mesh material={mats.steel} position={[-0.55, 0.32, -0.5]} rotation={[0, 0, 0.08]}>
          <cylinderGeometry args={[0.008, 0.012, 0.65, 8]} />
        </mesh>
      </group>
      {/* transom name, applied lettering */}
      <mesh position={[-L / 2 - 0.004, 0.42, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.5, 0.375]} />
        <meshStandardMaterial map={g.name} transparent roughness={0.25} metalness={0.4} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}
