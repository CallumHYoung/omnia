// Bright things spill light: draws the scene to a texture, blurs what's bright and lays it back over, then tones it for a screen.
// Keeps the picture's alpha, because a web video sits behind the page and shows through a hole.
import * as THREE from '../lobby/vendor/three.js';

const LEVELS = 6;
export function buildGlow(renderer) {
  const make = (extra = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...extra });
  const full = make({ depthBuffer: true, samples: 4 }), small = Array.from({ length: LEVELS }, () => make()), blur = Array.from({ length: LEVELS }, () => make());
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  sheet.frustumCulled = false; scene.add(sheet);
  const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader });
  const u = { map: { value: null }, more: { value: null }, step1: { value: new THREE.Vector2() }, first: { value: 0 }, strength: { value: 0.9 }, exposure: { value: 1 }, time: { value: 0 } };
  const down = pass(u, `uniform sampler2D map; uniform vec2 step1; uniform float first; varying vec2 at;
    vec3 tap(vec2 o){ vec4 t = texture2D(map, at + o * step1); vec3 c = min(t.rgb, vec3(24.)); if (first > .5) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(.55, 1.6, m); c /= 1. + m * .08; } return c; }
    void main(){ gl_FragColor = vec4(tap(vec2(0.)) * .25 + (tap(vec2(1.)) + tap(vec2(-1.)) + tap(vec2(1., -1.)) + tap(vec2(-1., 1.))) * .125 + (tap(vec2(2., 0.)) + tap(vec2(-2., 0.)) + tap(vec2(0., 2.)) + tap(vec2(0., -2.))) * .0625, 1.); }`);
  const up = pass(u, `uniform sampler2D map, more; uniform vec2 step1; varying vec2 at;
    void main(){ vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(more, at + vec2(x, y) * step1).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.; gl_FragColor = vec4(texture2D(map, at).rgb + c * .92, 1.); }`);
  const last = pass(u, `uniform sampler2D map, more; uniform float strength, exposure, time; varying vec2 at;
    vec3 film(vec3 x){ x *= .72; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main(){ vec4 t = texture2D(map, at); vec3 c = t.rgb + texture2D(more, at).rgb * strength * .15;
      float v = length((at - .5) * vec2(1., .8)); c *= exposure * (1. - v * v * .55);
      float bright = max(c.r, max(c.g, c.b)); c = mix(c, vec3(bright), smoothstep(2.5, 12., bright) * .7); // very bright light burns to white
      c = film(c); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
      gl_FragColor = vec4(c, clamp(t.a, 0., 1.)); }`);
  const draw = (material, to) => { sheet.material = material; renderer.setRenderTarget(to); renderer.render(scene, camera); };
  let w = 0, h = 0;
  return {
    u,
    resize(width, height) {
      if (width === w && height === h) return;
      w = width; h = height; full.setSize(w, h);
      for (let i = 0, a = w, b = h; i < LEVELS; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); small[i].setSize(a, b); blur[i].setSize(a, b); }
    },
    render(world, view, time) {
      renderer.setRenderTarget(full); renderer.clear(); renderer.render(world, view);
      for (let i = 0; i < LEVELS; i++) { const from = i ? small[i - 1] : full; u.map.value = from.texture; u.first.value = i ? 0 : 1; u.step1.value.set(1 / from.width, 1 / from.height); draw(down, small[i]); }
      let more = small[LEVELS - 1];
      for (let i = LEVELS - 2; i >= 0; i--) { u.map.value = small[i].texture; u.more.value = more.texture; u.step1.value.set(1 / more.width, 1 / more.height); draw(up, blur[i]); more = blur[i]; }
      u.map.value = full.texture; u.more.value = more.texture; u.time.value = time % 10; draw(last, null);
    },
  };
}
