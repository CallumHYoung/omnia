// The dome: one picture wrapped all the way round and overhead, and a wet floor that mirrors it. Each room brings its own
// `sky`, a small program that says what colour the dome is in any direction. A video, when there is one, fills the front and
// folds out around you in mirrors.
import * as THREE from '../lobby/vendor/three.js';
import { NOISE } from './rig.js';

export const RADIUS = 64;
const COMMON = `
  uniform float time, beat, bar, kick, low, mid, high, energy, build, drop, brk, black, filmOn, filmAspect, flash;
  uniform vec3 colA, colB, colC; uniform sampler2D film;
  #define TAU 6.2831853
  ${NOISE}
  mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
  float hash3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float bump(float x, float w){ return exp(-x * x / (w * w)); }
  vec3 hue(float t){ return .5 + .5 * cos(TAU * (t + vec3(0., .33, .67))); }`;
const WRAP = `
  vec3 dome(vec3 d){
    vec3 c = sky(d);
    if (filmOn > .001) {
      float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
      float wide = 1.9, tall = wide / filmAspect; if (tall > 1.25) { wide *= 1.25 / tall; tall = 1.25; }
      vec2 q = vec2(az / wide + .5, (el - .06) / tall), cell = floor(q), f = fract(q);
      f = mix(f, 1. - f, mod(cell, 2.));
      float front = step(abs(q.x - .5), .5) * step(abs(q.y - .5), .5);
      vec2 out1 = max(abs(q - .5) - .5, 0.); float away = length(out1 * vec2(1., .8));
      vec2 g = f + (1. - front) * vec2(sin(q.y * 9. + time), cos(q.x * 7. - time)) * .015 * energy;
      vec3 v = texture2D(film, clamp(g, .004, .996)).rgb; v = mix(v / 12.92, pow((v + .055) / 1.055, vec3(2.4)), step(.04045, v));
      float seam = smoothstep(.3, 1.4, el);                       // the mirrors melt into the room's own sky overhead
      vec3 around = v * (.5 + .5 * kick * energy) * exp(-away * .55) * (1. - seam * .7) + c * (.16 + .5 * seam);
      c = mix(c, mix(around, v * 1.15, front), filmOn);
    }
    return (c + flash * (.5 * colC + .5)) * (1. - black * .985);
  }`;

export function buildDome(scene, shared, sky, ground) {
  const uniforms = { ...shared };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 64, 40), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: `varying vec3 w; ${COMMON} ${sky} ${WRAP}
      void main(){ gl_FragColor = vec4(dome(normalize(w - vec3(0., 1., 0.))), 1.); }`,
  }));
  dome.renderOrder = -10; dome.frustumCulled = false;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(RADIUS - 1, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: `varying vec3 w; ${COMMON} ${sky} ${WRAP}
      ${ground}
      void main(){
        vec3 look = normalize(w - cameraPosition); float r = length(w.xz);
        vec2 wet = (vec2(noise(w.xz * 1.7 + time * .1), noise(w.xz * 1.7 + 40. - time * .1)) - .5) * .07 + (vec2(noise(w.xz * 9.), noise(w.xz * 9. + 7.)) - .5) * .018;
        vec3 up = reflect(look, normalize(vec3(wet.x, 1., wet.y)));
        vec3 d = normalize(w + up * ${RADIUS.toFixed(1)}); d.y = max(d.y, .01);
        float shine = mix(.1, .75, pow(1. - max(0., -look.y), 3.)) * (.55 + .45 * noise(w.xz * .6));
        gl_FragColor = vec4(dome(d) * shine + ground(w.xz, r) * (1. - black), 1.);
      }`,
  }));
  scene.add(dome, floor);
  return { dome, floor };
}
