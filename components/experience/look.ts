import * as THREE from 'three';
import { smoothstep } from './store';

/** Waterline is y = 0; the dock floor sits just under the keel. */
export const FLOOR = -0.46;

/** Shared by the backdrop, the dock floor and the hull, so the horizon always matches. */
export const look = {
  uNight: { value: 1 },
  uBooth: { value: 0 },
  uDawn: { value: 0 },
  uTime: { value: 0 },
  uWet: { value: 1 },
  uLamp: { value: new THREE.Vector3(1, 0.7, 2.4) },
  uLampI: { value: 1 },
};

/** Lighting state for a scroll position: night dock → paint hall → daylight. */
export function lookAt(p: number) {
  const booth = smoothstep(0.715, 0.775, p) * (1 - smoothstep(0.875, 0.905, p));
  const dawn = smoothstep(0.9, 0.955, p);
  look.uBooth.value = booth;
  look.uDawn.value = dawn;
  look.uNight.value = Math.max(0, 1 - booth - dawn);
  // the dock drains on the way in and floods on the way out
  const drain = smoothstep(0.05, 0.155, p);
  const flood = smoothstep(0.88, 0.95, p);
  const level = FLOOR * drain * (1 - flood);
  look.uWet.value = Math.max(1 - smoothstep(0.1, 0.165, p), smoothstep(0.875, 0.89, p));
  look.uLampI.value = (1 - smoothstep(0.2, 0.27, p)) * 1 + smoothstep(0.2, 0.27, p) * (1 - smoothstep(0.69, 0.72, p)) * 0.55;
  return { level, booth, dawn };
}

export const SKY = /* glsl */ `
uniform float uNight, uBooth, uDawn;
const vec3 SUN = vec3(-0.8015, 0.052, -0.5957);
vec3 sky(vec3 d){
  float h = max(d.y, 0.);
  vec3 night = mix(vec3(.013,.034,.050), vec3(.0015,.0045,.008), smoothstep(0., .4, h));
  night += vec3(.022,.056,.078) * exp(-h*14.) * (.35 + .65*smoothstep(-.6,.9,-d.z));
  vec3 booth = mix(vec3(.66,.72,.75), vec3(.90,.93,.94), smoothstep(0., .5, h));
  vec3 dawn = mix(vec3(.93,.60,.41), vec3(.42,.60,.70), smoothstep(0., .22, h));
  dawn = mix(dawn, vec3(.10,.25,.38), smoothstep(.12, .75, h));
  float s = max(dot(normalize(vec3(d.x, h, d.z)), SUN), 0.);
  dawn += vec3(1.,.55,.26) * (pow(s, 6.)*.28 + pow(s, 60.)*.55 + pow(s, 900.)*.9) + vec3(1.,.86,.66) * smoothstep(.99982,.99992,s) * 7.;
  return night*uNight + booth*uBooth + dawn*uDawn;
}`;

export const NOISE = /* glsl */ `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

/** Three small light rigs baked once into reflection maps: no HDR download. */
export function bakeEnvironments(gl: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(gl);
  const size = 512;
  const bar = (s: THREE.Scene, w: number, h: number, pos: [number, number, number], c: THREE.ColorRepresentation, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  const dome = (s: THREE.Scene, frag: string) =>
    s.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(60, 48, 32),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { uNight: { value: 0 }, uBooth: { value: 0 }, uDawn: { value: 1 } },
          vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: `varying vec3 v;${SKY} void main(){vec3 d=normalize(v);${frag}}`,
        }),
      ),
    );

  const night = new THREE.Scene();
  dome(night, 'float h=d.y;vec3 c=mix(vec3(.035,.07,.095),vec3(.012,.022,.03),smoothstep(0.,.7,abs(h)));c+=vec3(.05,.10,.13)*exp(-abs(h)*9.);gl_FragColor=vec4(c,1.);');
  // hall tubes: long lines that draw the sheer of the hull, plus a cross-lit roof
  for (const z of [-16, 16]) {
    bar(night, 46, 0.5, [0, 3.2, z], '#dcecf5', 7);
    bar(night, 46, 0.16, [0, 0.9, z], '#cfe4f0', 2.6);
    // the same tubes seen in the damp floor: a hull side mirrors what lies below the horizon
    bar(night, 46, 0.5, [0, -3.0, z], '#a9cfe2', 1.5);
  }
  for (let i = -4; i <= 4; i++) bar(night, 0.5, 14, [i * 4.2, 13, 0], '#ffffff', 5.5);
  bar(night, 1.4, 9, [-24, 5, -5], '#ffb877', 5);
  bar(night, 1.4, 9, [24, 4, 9], '#9fd0ec', 4);

  const booth = new THREE.Scene();
  dome(booth, 'float h=d.y;vec3 c=mix(vec3(.62,.67,.70),vec3(.95,.97,.98),smoothstep(-.1,.8,h));c=mix(c,vec3(.36,.40,.43),smoothstep(0.,-.5,h));gl_FragColor=vec4(c,1.);');
  for (const z of [-14, 14]) {
    bar(booth, 44, 1.5, [0, 6.5, z], '#ffffff', 5);
    bar(booth, 44, 0.9, [0, 1.6, z * 1.2], '#1b2a33', 1);
    bar(booth, 44, 0.5, [0, 3.4, z], '#ffffff', 4);
    bar(booth, 60, 0.75, [0, -1.7, z], '#ffffff', 5);
    bar(booth, 60, 1.6, [0, -3.4, z], '#0d1c26', 1);
    bar(booth, 60, 0.35, [0, -5.2, z], '#ffffff', 3.4);
  }
  for (let i = -3; i <= 3; i++) bar(booth, 1.6, 12, [i * 5, 13, 0], '#ffffff', 4.5);

  const dawn = new THREE.Scene();
  dome(dawn, 'vec3 c=sky(vec3(d.x,max(d.y,0.),d.z));if(d.y<0.)c=mix(c*.42,vec3(.035,.10,.14),smoothstep(0.,-.3,d.y));gl_FragColor=vec4(c,1.);');
  // cloud bank behind the camera so the lit side has something to mirror
  bar(dawn, 50, 7, [18, 9, 30], '#ffd9b8', 1.9);
  bar(dawn, 60, 1.2, [10, 2.2, 32], '#ffe9d2', 2.2);

  const out = [night, booth, dawn].map((s) => {
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cam = new THREE.CubeCamera(0.1, 100, rt);
    cam.update(gl, s);
    const t = pmrem.fromCubemap(rt.texture).texture;
    rt.dispose();
    s.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    return t;
  });
  pmrem.dispose();
  return out;
}
