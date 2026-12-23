'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Mist } from './mist';
import { NOISE, look } from './look';
import { LAYER_RANGE, PAINTS, PAINT_FROM, REPAIR_RANGE, clamp, getState, live, smoothstep, wake } from './store';

/** Superyacht mesh: deduplicated, re-oriented, with ambient occlusion baked per vertex. */
export const MODEL_URL = '/models/yacht.glb';
useGLTF.preload(MODEL_URL);

export const HULL_WHITE = '#f1f3f2';
/** Quay scrape on the starboard bow. */
export const SPOT = new THREE.Vector2(2.28, 0.292);

const STERN = -5.4;
/** Where each coat ends once the cutaway is open, bow at +x. */
const CUT_TO = [1.15, 0.05, -1.1, -2.3];
const ease = (k: number) => 1 - Math.pow(1 - k, 3);

export function cutOf(i: number, p: number) {
  const r = clamp((p - LAYER_RANGE[0]) / (LAYER_RANGE[1] - LAYER_RANGE[0]));
  const close = 1 - smoothstep(LAYER_RANGE[1] + 0.012, LAYER_RANGE[1] + 0.06, p);
  const k = clamp(r * 4.6 - i * 1.05) * close;
  return STERN + (CUT_TO[i] - STERN) * ease(k);
}

const VERT_HEAD = 'attribute vec4 aAo;varying float vAo;varying vec3 vW;varying vec3 vP;\n';
const VERT_BODY = '#include <project_vertex>\nvAo=aAo.r;vP=transformed;vW=(modelMatrix*vec4(transformed,1.)).xyz;';
const FRAG_HEAD = /* glsl */ `
varying float vAo;varying vec3 vW;varying vec3 vP;
uniform vec3 uLamp;uniform float uLampI;uniform float uGloss;uniform float uNight;
${NOISE}
// a vertical inspection tube, mirrored analytically in the gloss
vec3 lampLight(vec3 N, vec3 V, vec3 albedo, float gloss){
  vec3 L = uLamp - vW; float d2 = dot(L,L);
  float dif = max(dot(N, L)/sqrt(d2), 0.) / (.5 + d2) * 1.5;
  vec3 R = reflect(V, N);
  float t = (uLamp.z*sign(vW.z) - vW.z)/R.z;
  vec3 H = vW + R*max(t, 0.);
  float band = t > 0. ? smoothstep(.34,.02,abs(H.x-uLamp.x))*smoothstep(2.6,.6,abs(H.y-uLamp.y)) : 0.;
  float halo = t > 0. ? exp(-abs(H.x-uLamp.x)*1.5)*.12*smoothstep(3.,.4,abs(H.y-uLamp.y)) : 0.;
  float F = .10 + .9*pow(1.-max(dot(-V,N),0.),4.);
  return vec3(.86,.95,1.)*uLampI*(albedo*dif + (band+halo)*gloss*F*2.4);
}
`;
const FRAG_AO = /* glsl */ `#include <aomap_fragment>
  float occ = vAo*vAo*(3.-2.*vAo);
  reflectedLight.indirectDiffuse *= occ;
  reflectedLight.indirectSpecular *= mix(occ, 1., .15);
  reflectedLight.directDiffuse *= mix(.35, 1., occ);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= smoothstep(.08,.6,vAo);
  #endif`;
const FRAG_OUT = /* glsl */ `
  outgoingLight += lampLight(inverseTransformDirection(normal, viewMatrix), normalize(vW-cameraPosition), diffuseColor.rgb*(1.-metalnessFactor), uGloss*glossK)*occ;
  #include <opaque_fragment>`;

function finish<T extends THREE.MeshStandardMaterial>(m: T, gloss: number, hull?: { uniforms: Record<string, THREE.IUniform>; head: string; color: string; rough: string; normal: string; coat: string }) {
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, look, { uGloss: { value: gloss } }, hull?.uniforms);
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}${hull?.head ?? ''}`);
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\nfloat glossK=1.;\n${hull?.color ?? ''}`);
    if (hull) {
      f = f
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${hull.rough}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${hull.normal}`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${hull.coat}`);
    }
    f = f.replace('#include <aomap_fragment>', FRAG_AO).replace('#include <opaque_fragment>', FRAG_OUT);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (hull ? 'hull' : 'trim');
  return m;
}

/** One material carries every hull state: topcoat, spray pass, five-coat cutaway and the bow repair. */
function hullMaterial() {
  const u = {
    uOld: { value: new THREE.Color(HULL_WHITE) },
    uNew: { value: new THREE.Color(HULL_WHITE) },
    uSweep: { value: 99 },
    uCut: { value: [STERN, STERN, STERN, STERN] },
    uRepair: { value: 0 },
    uRepairOn: { value: 0 },
    uSpot: { value: SPOT },
  };
  const head = /* glsl */ `
uniform vec3 uOld,uNew;uniform float uSweep,uRepair,uRepairOn;uniform float uCut[4];uniform vec2 uSpot;
struct Coat{vec3 c;float r;float m;float k;float h;};
Coat blend(Coat a, Coat b, float t){return Coat(mix(a.c,b.c,t),mix(a.r,b.r,t),mix(a.m,b.m,t),mix(a.k,b.k,t),mix(a.h,b.h,t));}
Coat steel(vec3 p){
  float n=fbm(p.xy*vec2(5.,9.)), g=mix(.5,vn(p.xy*190.),smoothstep(.0055,.0018,fwidth(p.x)));
  float px=abs(fract(p.x*.95+.2)-.5)*2., py=abs(fract((p.y+.12)*2.1)-.5)*2.;
  float weld=max(smoothstep(.968,.985,px),smoothstep(.935,.965,py));
  vec3 c=mix(vec3(.30,.33,.35),vec3(.52,.55,.57),n)*(.88+.24*g);
  c=mix(c,vec3(.42,.33,.24),weld*.55*n);
  return Coat(c,.42+.22*g,.86,0.,weld*.004+g*.0006);
}
Coat epoxy(vec3 p){float n=fbm(p.xy*vec2(7.,3.));return Coat(mix(vec3(.022,.135,.115),vec3(.04,.19,.165),n),.4,0.,.25,.0008*vn(p.xy*70.));}
Coat fairing(vec3 p){
  float n=fbm(p.xy*vec2(4.,8.)+3.);float s=mix(.5,sin((p.x*.75+p.y*1.2)*260.+n*9.)*.5+.5,smoothstep(.0055,.0018,fwidth(p.x)));
  return Coat(mix(vec3(.60,.40,.215),vec3(.76,.56,.34),n)*(.95+.07*s),.92,0.,0.,.0009*s);
}
Coat primer(vec3 p){return Coat(vec3(.235,.29,.325)*(.94+.1*fbm(p.xy*14.)),.68,0.,0.,0.);}
Coat top(vec3 c){return Coat(c,.22,0.,1.,0.);}
`;
  const color = /* glsl */ `
  float fine=smoothstep(.0055,.0018,fwidth(vP.x)+fwidth(vP.y)*.4);
  float edgeN=(vn(vP.xy*26.)-.5)*.09+(vn(vP.xy*90.)-.5)*.05;
  float sprayed=smoothstep(.16,-.16,vP.x-uSweep+edgeN*1.6);
  Coat ct=top(mix(uOld,uNew,sprayed));
  // the wet edge is a touch glossier than the cured film behind it
  ct.r=mix(ct.r,.34,smoothstep(.5,0.,abs(vP.x-uSweep))*step(-90.,-abs(uSweep)));
  float sx=vP.x+(vP.y-.3)*.62, lip=0.;
  if(uCut[0]>${(STERN + 0.01).toFixed(2)}){
    Coat cs[4];cs[0]=primer(vP);cs[1]=fairing(vP);cs[2]=epoxy(vP);cs[3]=steel(vP);
    for(int i=0;i<4;i++){
      float d=uCut[i]-sx;
      float t=smoothstep(-.004,.004,d);
      ct=blend(ct,cs[i],t);
      lip+=smoothstep(-.03,.0,d)*.006*(1.-t)-t*.006;
      ct.c*=1.-.5*t*exp(-max(d,0.)*34.);
      ct.c+=.16*smoothstep(.022,0.,abs(d+.012))*(1.-t);
    }
    ct.h+=lip;
  }
  if(uRepairOn>.001&&vP.z>0.){
    vec2 q=(vP.xy-uSpot)/vec2(.2,.078);
    if(abs(q.x)<2.&&abs(q.y)<2.){
      float r=uRepair, n=fbm(q*2.6+3.), nf=vn(vP.xy*140.);
      float dist=length(q*vec2(.92,1.))+(n-.5)*.42+(nf-.5)*.02;
      Coat base=ct;
      // 0 · scrape: dragged gouges through to rusted steel
      float ax=smoothstep(1.25,.5,abs(q.x+.1));
      float gl=q.y+.22*sin(q.x*1.7+.5);
      float streak=vn(vec2(q.x*1.6,gl*15.))*.65+vn(vec2(q.x*5.,gl*42.))*.35;
      float gouge=smoothstep(.36,.62,streak*ax*smoothstep(.62,.08,abs(gl))*1.35);
      float scuff=smoothstep(.2,.55,streak*ax*smoothstep(1.,.2,abs(gl)));
      float before=1.-smoothstep(.75,1.25,r);
      Coat rust=steel(vP);rust.c=mix(rust.c*.7,vec3(.26,.085,.03),smoothstep(.4,.75,n+nf*.25));rust.m=.3;rust.r=.8;
      Coat dirty=primer(vP);dirty.c*=.8;
      ct=blend(ct,dirty,scuff*before*.85);
      ct=blend(ct,rust,gouge*before);
      ct.h-=gouge*before*.008;
      // 1 · ground back to bright metal, every coat feathered into rings
      float R=1.2*smoothstep(.7,1.55,r);
      if(R>.01){
        float e=.03;
        Coat dull=base;dull.r=.6;dull.k=0.;dull.c*=.96;
        Coat g=blend(base,dull,smoothstep(e,-e,dist-R));
        g=blend(g,primer(vP),smoothstep(e,-e,dist-R*.88));
        g=blend(g,fairing(vP),smoothstep(e,-e,dist-R*.76));
        g=blend(g,epoxy(vP),smoothstep(e,-e,dist-R*.64));
        Coat st=steel(vP);st.c*=1.55+.2*sin((vP.x*.5+vP.y)*420.+n*14.);st.r=.46;st.m=.5;
        g=blend(g,st,smoothstep(e,-e,dist-R*.54));
        // 2 · epoxy, then filler laid proud of the surface
        float ep=smoothstep(1.62,1.95,r);
        g=blend(g,epoxy(vP),smoothstep(.03,-.03,dist-.86)*smoothstep(-.1,.1,ep*2.6-1.3-q.x+(vn(vec2(q.x*3.,q.y*16.))-.5)*.5));
        float fi=smoothstep(2.0,2.5,r), flat_=smoothstep(2.7,3.15,r);
        Coat fl=fairing(vP);
        float lump=fbm(vec2(q.x*2.,q.y*11.));
        fl.c*=mix(.82+.3*lump,1.,flat_);fl.h+=lump*.012*(1.-flat_);
        g=blend(g,fl,smoothstep(.04,-.04,dist-.98*fi)*step(.01,fi));
        // 3 · masked with tape, sealed with primer
        vec2 b=abs(q)-vec2(1.42,1.36);float bx=max(b.x*1.9,b.y);
        float pr=smoothstep(3.1,3.4,r);
        g=blend(g,primer(vP),smoothstep(.02,-.02,bx)*smoothstep(-.12,.12,pr*3.4-1.7-q.x+(nf-.5)*.3));
        // 4 · topcoat sprayed left to right, tape pulled
        float fp=smoothstep(3.5,3.85,r);
        g=blend(g,base,smoothstep(-.14,.14,fp*3.6-1.8-q.x+(nf-.5)*.35));
        float tape=smoothstep(.012,-.012,abs(bx-.055)-.055)*smoothstep(2.85,2.95,r)*(1.-smoothstep(3.9,3.97,r));
        Coat tp=Coat(vec3(.02,.28,.40),.75,0.,0.,.004);
        g=blend(g,tp,tape);
        ct=blend(ct,g,1.);
      }
      ct=blend(base,ct,uRepairOn);
    }
  }
  // boot top and draught line live in the mesh; the coat only needs its own colour here
  diffuseColor.rgb=ct.c;
  glossK=ct.k;`;
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1 });
  finish(m, 1, {
    uniforms: u,
    head,
    color,
    rough: 'roughnessFactor=ct.r;metalnessFactor=ct.m;',
    normal: /* glsl */ `
  { vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);
    float hx=dFdx(ct.h),hy=dFdy(ct.h);
    vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);
    normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2)*1.6*fine); }`,
    coat: 'material.clearcoat*=ct.k;',
  });
  return { m, u };
}

function useYacht() {
  const gltf = useGLTF(MODEL_URL);
  return useMemo(() => {
    const out: Record<string, THREE.BufferGeometry> = {};
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.geometry;
      const g = new THREE.BufferGeometry();
      const toFloat = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
        const arr = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) {
          arr[i * 3] = a.getX(i);
          arr[i * 3 + 1] = a.getY(i);
          arr[i * 3 + 2] = a.getZ(i);
        }
        return new THREE.BufferAttribute(arr, 3);
      };
      g.setAttribute('position', toFloat(src.attributes.position as THREE.BufferAttribute));
      g.setAttribute('normal', toFloat(src.attributes.normal as THREE.BufferAttribute));
      g.setIndex(src.index);
      g.applyMatrix4(m.matrixWorld);
      g.setAttribute('aAo', src.attributes.color);
      const mat = m.material as THREE.Material;
      out[mat.name || m.name] = g;
    });
    return out;
  }, [gltf]);
}

/** Current spray front, read by the mist. */
export const spray = { x: 99, active: false };

export function Yacht() {
  const geos = useYacht();
  const { hull, trim } = useMemo(() => {
    const phys = (o: THREE.MeshPhysicalMaterialParameters, gloss: number) => finish(new THREE.MeshPhysicalMaterial(o), gloss);
    return {
      hull: hullMaterial(),
      trim: {
        underwater: phys({ color: '#10242f', roughness: 0.6 }, 0.12),
        boot: phys({ color: '#0b1a24', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }, 1),
        white: phys({ color: '#f2f4f3', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }, 0.8),
        glass: phys({ color: '#03080c', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.5 }, 1.3),
        steel: phys({ color: '#dfe5e9', metalness: 1, roughness: 0.14, envMapIntensity: 1.4 }, 1),
        teak: phys({ color: '#a37a50', roughness: 0.7 }, 0.1),
        pool: phys({ color: '#4fb9cb', roughness: 0.05, clearcoat: 1 }, 1),
        accent: phys({ color: '#8f2a22', roughness: 0.5 }, 0.2),
        soft: phys({ color: '#d9d4cb', roughness: 0.9 }, 0),
        dark: phys({ color: '#0c1319', roughness: 0.45 }, 0.3),
      } as Record<string, THREE.Material>,
    };
  }, []);

  const sweep = useRef({ t0: 0, dur: 0, active: false, nonce: -1 });

  useFrame((state) => {
    const p = live.smooth;
    const u = hull.u;
    for (let i = 0; i < 4; i++) u.uCut.value[i] = cutOf(i, p);
    const r = clamp((p - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));
    u.uRepair.value = r * 4;
    // the scrape only exists while the story is about it
    u.uRepairOn.value = smoothstep(0.19, 0.24, p) * (r < 1 ? 1 : 0);

    const s = getState();
    const sw = sweep.current;
    const now = state.clock.elapsedTime;
    if (p < PAINT_FROM) {
      // delivered white in every earlier chapter, on the way down and on the way back up;
      // crossing into the paint hall again always sprays the chosen colour
      if (sw.nonce !== -1) {
        u.uNew.value.copy(WHITE);
        u.uOld.value.copy(WHITE);
        sw.active = false;
        sw.nonce = -1;
      }
    } else if (s.paintNonce !== sw.nonce) {
      sw.nonce = s.paintNonce;
      const target = new THREE.Color(PAINTS[s.paint].hex);
      if (!target.equals(u.uNew.value)) {
        u.uOld.value.copy(u.uNew.value);
        u.uNew.value.copy(target);
        sw.t0 = now;
        sw.dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2.2;
        sw.active = true;
      }
    }
    if (sw.active) {
      wake(1.2);
      const k = sw.dur ? clamp((now - sw.t0) / sw.dur) : 1;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      spray.x = -4.9 + 10 * e;
      spray.active = k < 1;
      u.uSweep.value = k < 1 ? spray.x : 99;
      if (k >= 1) sw.active = false;
    } else {
      u.uSweep.value = 99;
      spray.active = false;
    }
  });

  return (
    <group>
      {geos.paint && <mesh geometry={geos.paint} material={hull.m} />}
      {Object.entries(trim).map(([k, m]) => (geos[k] ? <mesh key={k} geometry={geos[k]} material={m} /> : null))}
      <Mist color={() => hull.u.uNew.value} />
    </group>
  );
}
const WHITE = new THREE.Color(HULL_WHITE);
