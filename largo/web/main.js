import * as THREE from './lib/three.module.js';
import * as T from './toon.js';
import * as P from './paint.js';
import { SHOTS, TOTAL, shotAt, camAt, dofAt, LIGHTS, lightFor, actorsAt, worldAt, fxAt } from './story.js';

const W = 1920, H = 1080;
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.08, 1500);
const rx = (a) => a * Math.PI / 180;

// ---------- materials ----------
const grad = (() => { const d = new Uint8Array([90, 90, 90, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 2, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
const texM = (c, rx_ = 1, ry_ = 1, color = '#ffffff') => toon({ map: P.tex(c, rx_, ry_), color });
const M = {
  plank: texM(P.planks(1), 1, 6), beam: texM(P.beam(2), 1, 2), beamDark: texM(P.beam(3, [28, 36, 30]), 1, 2),
  rot: texM(P.rotten(4), 1, 1), rotB: texM(P.rotten(14), 1, 1),
  stone: texM(P.stone(4), 1, 1), stoneMoss: texM(P.mossy(P.stone(4), 5, 1.2), 1, 1),
  grass: texM(P.grass(6), 40, 40), dirt: texM(P.dirt(7), 6, 30), plaster: texM(P.plaster(8), 1, 1), plaster2: texM(P.plaster(18, 28), 1, 1),
  roof: texM(P.roof(9), 2, 2), marble: texM(P.marble(10), 1, 1), marbleTop: toon({ color: '#ece2cf' }),
  trunk: toon({ color: '#6a4a32' }), cypress: toon({ color: '#3f6b36' }), pine: toon({ color: '#5c8a3c' }), bush: toon({ color: '#6c9a42' }),
  hill: toon({ color: '#7aa64c' }), hillFar: toon({ color: '#86ad60' }), mount: toon({ color: '#8fa7b8' }), snow: toon({ color: '#f4f6fa' }),
  iron: toon({ color: '#5c5a57' }), bronze: toon({ color: '#b08a4a' }), wood: toon({ color: '#7a5434' }), door: toon({ color: '#5a3a24' }),
  window: toon({ color: '#2b2430' }), red: toon({ color: '#b8282b' }),
};
M.banner = new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(P.banner()), alphaTest: 0.5, side: THREE.DoubleSide });
// helmet
const helmetIn = P.tex(P.helmetInside()); helmetIn.wrapS = helmetIn.wrapT = THREE.ClampToEdgeWrapping;
M.helmIn = new THREE.MeshToonMaterial({ gradientMap: grad, map: helmetIn, side: THREE.BackSide });
M.helmOut = toon({ color: '#8f8a7e' });

// ---------- ink / normal-depth contract ----------
const NOINK = 'noink'; // userData flag: never outlined (cards, fx, water handled specially)
const ndMat = new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, vD); }`,
  side: THREE.DoubleSide,
});
const cardNd = (map) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD; void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor=vec4(0.,0.,0.,vD); }`,
  side: THREE.DoubleSide,
});
const waterNd = new THREE.ShaderMaterial({
  vertexShader: `varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying float vD; void main(){ gl_FragColor=vec4(.5,1.,.5,vD); }`,
});

// ---------- helpers ----------
const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, opts = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = opts.cast ?? true; m.receiveShadow = true; parent.add(m); return m;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
/** box with world-scaled UVs per face (texel density 1 tile per `t` metres) */
const tbox = (w, h, d, t = 2) => {
  const g = box(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / t, uv.getY(i) * dims[f][1] / t); }
  return g;
};

// ---------- sky ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, sunSize: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, hor, sunDir, sunCol; uniform float sunSize; varying vec3 vP;
    void main(){ float h = clamp(vP.y,0.,1.); vec3 c = mix(hor, top, pow(h, .55)); if(vP.y<0.) c = hor;
      float s = dot(normalize(vP), normalize(sunDir)); c += sunCol * (smoothstep(1.-sunSize, 1.-sunSize*.6, s) + .35*pow(max(s,0.), 24.)*step(.001,sunSize));
      gl_FragColor = vec4(c,1.); }`,
}));
sky.userData.sky = true; scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#ffffff', 40, 600);

// ---------- world: Tudor palace sets (each set lives at its own x offset) ----------
const DECK = 6;
const world = new THREE.Group(); scene.add(world); scene.add(camera);
const waterU = { t: { value: 0 }, deep: { value: new THREE.Color() }, shal: { value: new THREE.Color() }, glint: { value: new THREE.Color() } };
const clouds = [];
const GLOW = new THREE.MeshBasicMaterial({ color: '#ffd37a' }), MOON = new THREE.MeshBasicMaterial({ color: '#a9c2ff' }), FLAME = new THREE.MeshBasicMaterial({ color: '#ffb13a' });
Object.assign(M, { carpet: toon({ color: '#9c1f2a' }), gold: toon({ color: '#e0b13a' }), velvet: toon({ color: '#7a1530' }), cream: toon({ color: '#efe6cf' }),
  dark: toon({ color: '#2a2024' }), straw: toon({ color: '#d8b957' }), green: toon({ color: '#2f6b45' }), blue: toon({ color: '#2d4f8f' }), bedred: toon({ color: '#8a2a2a' }),
  ground: toon({ color: '#2c4a35' }), roofB: toon({ color: '#2b3556' }), bag: toon({ color: '#b89a62' }), black: toon({ color: '#17141a' }) });
M.plaster.color.set('#b4a494'); M.plaster2.color.set('#a89888'); M.stone.color.set('#bab2a8'); M.plank.color.set('#b49a7c'); M.marble.color.set('#c4bcb0');
M.gold.color.set('#d4a82e'); M.velvet.color.set('#661228'); M.carpet.color.set('#7c1f2a'); M.bedred.color.set('#6e2424'); M.wood.color.set('#6a4a30'); M.bag.color.set('#8a7048');
const flames = [];
const mkSet = (x) => { const g = new THREE.Group(); g.position.x = x; world.add(g); return g; };
const torch = (g, x, y, z) => {
  add(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 6), M.iron, x, y, z, g);
  const fl = add(new THREE.SphereGeometry(0.15, 8, 8), FLAME, x, y + 0.42, z, g, { cast: false }); fl.scale.y = 1.5; fl.userData.ndSkip = true; flames.push(fl);
};
const candle = (g, x, y, z) => {
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 8), M.cream, x, y + 0.14, z, g);
  const fl = add(new THREE.SphereGeometry(0.045, 8, 8), FLAME, x, y + 0.34, z, g, { cast: false }); fl.scale.y = 1.7; fl.userData.ndSkip = true; flames.push(fl);
};
const room = (g, w, d, h, wall, floor, z0 = 0, beams = true) => {
  add(tbox(w, 0.3, d, 2), floor, 0, DECK - 0.15, z0, g);
  add(tbox(w + 0.8, h, 0.4, 2.5), wall, 0, DECK + h / 2, z0 - d / 2, g);
  for (const s of [-1, 1]) add(tbox(0.4, h, d, 2.5), wall, s * (w / 2 + 0.2), DECK + h / 2, z0, g);
  if (beams) for (let z = z0 - d / 2 + 1.5; z < z0 + d / 2; z += 3) add(tbox(w, 0.3, 0.35, 2), M.beam, 0, DECK + h - 0.15, z, g);
  add(tbox(w, 0.5, d, 2), M.black, 0, DECK + h + 0.3, z0, g, { cast: true }); // ceiling slab (keeps sun out, hides sky)
};
const tapestry = (g, x, y, z, w, h, col, ry = 0) => {
  const t = new THREE.Group(); t.position.set(x, y, z); t.rotation.y = ry; g.add(t);
  add(box(w + 0.2, h + 0.2, 0.05), M.gold, 0, 0, 0, t); add(box(w, h, 0.07), col, 0, 0, 0.01, t);
  add(box(w * 0.5, h * 0.35, 0.09), M.gold, 0, 0, 0.02, t); return t;
};

// A) corridor with the little glowing door
const A = mkSet(0);
room(A, 6, 40, 4.6, M.plaster2, M.stone, -10);
for (let z = 6; z > -28; z -= 5) { for (const s of [-1, 1]) { add(tbox(0.5, 4.6, 0.6, 2), M.beam, s * 2.85, DECK + 2.3, z, A); torch(A, s * 2.55, DECK + 2.3, z + 0.1); } add(tbox(6, 0.5, 0.6, 2), M.beam, 0, DECK + 4.35, z, A); }
tapestry(A, -2.9, DECK + 2.2, -4, 1.8, 2.4, M.velvet, Math.PI / 2); tapestry(A, 2.9, DECK + 2.2, -14, 1.8, 2.4, M.green, -Math.PI / 2);
add(box(2.2, 3.0, 0.12), M.wood, 0, DECK + 1.5, -29.7, A); add(box(1.35, 2.15, 0.14), GLOW, 0, DECK + 1.15, -29.62, A);
const doorGlow = A.children[A.children.length - 1];

// B) throne hall
const B = mkSet(100);
room(B, 16, 24, 7.5, M.stone, M.marble, 0);
add(tbox(3.2, 0.05, 23, 1), M.carpet, 0, DECK + 0.03, 0, B, { cast: false });
add(tbox(8, 0.5, 4.5, 2), M.marbleTop, 0, DECK + 0.25, -9.6, B); add(tbox(6, 0.5, 3.2, 2), M.marbleTop, 0, DECK + 0.75, -10.2, B);
add(box(1.5, 0.7, 1.3), M.gold, 0, DECK + 1.35, -10.3, B); add(box(1.2, 0.2, 1.0), M.velvet, 0, DECK + 1.8, -10.25, B);
add(box(1.7, 3.4, 0.3), M.gold, 0, DECK + 2.9, -11.0, B); add(box(1.25, 2.5, 0.1), M.velvet, 0, DECK + 2.7, -10.82, B); for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.12, 8, 8), M.gold, sx * 0.8, DECK + 4.7, -11.0, B); add(new THREE.ConeGeometry(0.55, 0.9, 4), M.gold, 0, DECK + 5.05, -11.0, B).rotation.y = Math.PI / 4;
for (const s of [-1, 1]) add(box(0.25, 0.7, 1.2), M.gold, s * 0.85, DECK + 2.0, -10.35, B);
for (const s of [-1, 1]) for (const z of [-7, -1, 5]) { add(new THREE.CylinderGeometry(0.5, 0.55, 7.4, 12), M.marble, s * 5.6, DECK + 3.7, z, B); }
for (const s of [-1, 1]) for (const [i, z] of [-8, -3, 2, 7].entries()) add(box(0.06, 3.4, 1.3), i % 2 ? M.gold : M.red, s * 7.85, DECK + 3.8, z, B);
for (const s of [-1, 1]) add(box(0.7, 2.6, 0.1), GLOW, s * 4.5, DECK + 4.4, -11.7, B);
for (const s of [-1, 1]) { torch(B, s * 7.6, DECK + 2.6, -10.5); torch(B, s * 7.6, DECK + 2.6, 4); }

// C) the private chamber with the stool
const C = mkSet(200);
room(C, 7, 9, 4.4, M.plaster, M.plank, 0);
const stool = new THREE.Group(); stool.position.set(0, DECK, -1.6); C.add(stool);
add(tbox(0.9, 0.5, 0.65, 1), M.wood, 0, 0.25, 0, stool); add(box(0.98, 0.14, 0.72), M.velvet, 0, 0.57, 0, stool);
add(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 20), M.black, 0, 0.65, 0, stool, { cast: false });
for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.SphereGeometry(0.07, 8, 8), M.gold, sx * 0.44, 0.04, sz * 0.31, stool);
for (const sx of [-1, 1]) add(box(0.04, 0.05, 0.74), M.gold, sx * 0.495, 0.57, 0, stool);
tapestry(C, 0, DECK + 2.4, -4.4, 3.0, 2.6, M.green); tapestry(C, -3.45, DECK + 2.3, 0, 2.0, 2.4, M.velvet, Math.PI / 2);
add(box(0.1, 1.5, 0.9), MOON, 3.45, DECK + 2.6, 0.2, C);
add(tbox(1.5, 0.9, 0.8, 1), M.wood, -2.4, DECK + 0.45, -3.4, C); candle(C, -2.7, DECK + 0.9, -3.4); candle(C, 2.5, DECK + 0.0, -3.9);
for (const [x, z] of [[-2.1, -3.2], [-1.9, -3.5]]) add(new THREE.SphereGeometry(0.2, 10, 8), M.bag, x, DECK + 1.08, z, C).scale.y = 0.8;
for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12), M.gold, -2.7, DECK + 0.93 + i * 0.05 - 0.45 + 0.45, -3.0, C);
add(tbox(1.1, 0.6, 0.7, 1), M.dark, 2.4, DECK + 0.3, -3.7, C); add(box(1.12, 0.1, 0.72), M.gold, 2.4, DECK + 0.62, -3.7, C);
const crown3 = new THREE.Group(); crown3.position.set(200, DECK + 0.7, -1.6); crown3.visible = false; world.add(crown3);
{ const r = add(new THREE.TorusGeometry(0.24, 0.05, 8, 24), M.gold, 0, 0.05, 0, crown3); r.rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; add(new THREE.ConeGeometry(0.06, 0.2, 5), M.gold, Math.cos(a) * 0.24, 0.17, Math.sin(a) * 0.24, crown3); add(new THREE.SphereGeometry(0.035, 6, 6), M.red, Math.cos(a) * 0.24, 0.29, Math.sin(a) * 0.24, crown3); } }

// D) stormy night outside the palace
const D = mkSet(300);
add(box(120, 0.3, 400), M.ground, 0, DECK - 0.15, 0, D, { cast: false });
add(tbox(14, 0.04, 40, 3), M.dirt, 0, DECK + 0.02, 6, D, { cast: false });
add(tbox(70, 10, 4, 2), M.stone, 0, DECK + 5, -16, D);
for (let x = -34; x <= 34; x += 2.4) add(tbox(1.2, 1.2, 4, 2), M.stone, x, DECK + 10.6, -16, D);
for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(4.2, 4.6, 17, 14), M.stone, s * 26, DECK + 8.5, -15, D); add(new THREE.ConeGeometry(5.4, 6, 14), M.roofB, s * 26, DECK + 20, -15, D); }
add(tbox(12, 15, 7, 2), M.stone, 0, DECK + 7.5, -14.5, D); add(new THREE.ConeGeometry(8.6, 5, 4), M.roofB, 0, DECK + 17.5, -14.5, D).rotation.y = Math.PI / 4;
add(box(3.4, 5.5, 0.2), M.black, 0, DECK + 2.75, -10.95, D);
for (const [x, y] of [[-3, 9], [3, 9], [0, 12], [-26, 10], [26, 10], [-26, 14], [26, 14], [-14, 5.5], [14, 5.5]]) add(box(0.9, 1.5, 0.1), GLOW, x, DECK + y, x === 0 ? -10.9 : (Math.abs(x) > 20 ? -10.9 : -13.9), D);
{ const r = P.rng(5); for (let i = 0; i < 18; i++) { const x = (r() - 0.5) * 60, z = 10 + r() * 20; add(new THREE.CylinderGeometry(0.2, 0.3, 2, 6), M.trunk, x, DECK + 1, z, D); add(new THREE.SphereGeometry(1.6 + r(), 10, 8), M.pine, x, DECK + 3.2, z, D).scale.y = 1.3; } }

// E) scaffold in the tower courtyard
const E = mkSet(400);
add(box(120, 0.3, 90), M.stone, 0, DECK - 0.15, 0, E, { cast: false });
add(tbox(46, 15, 4, 2), M.stone, 0, DECK + 7.5, -15, E); add(tbox(4, 15, 40, 2), M.stone, -23, DECK + 7.5, 4, E); add(tbox(4, 15, 40, 2), M.stone, 23, DECK + 7.5, 4, E);
for (const x of [-12, -4, 4, 12]) add(box(1.1, 2, 0.2), M.window, x, DECK + 9, -12.9, E);
add(tbox(7, 1.4, 5, 1), M.plank, 0, DECK + 0.7, -4, E); for (let i = 0; i < 3; i++) add(tbox(2.4, 0.3, 0.6, 1), M.plank, 0, DECK + 0.15 + i * 0.35, -0.9 + i * -0.0, E, { cast: true }).position.z = -0.9 + i * 0.5 - 0.5;
add(tbox(1.1, 0.5, 0.8, 1), M.wood, 0.4, DECK + 1.65, -4.4, E);
for (const [x, z] of [[-3.3, -6.3], [3.3, -6.3], [-3.3, -1.7], [3.3, -1.7]]) add(tbox(0.2, 1.2, 0.2, 1), M.beam, x, DECK + 2.0, z, E);
for (let i = 0; i < 6; i++) add(box(1.4, 0.12, 0.7), M.straw, -2 + i * 0.8, DECK + 1.46, -4.2 + (i % 2) * 0.2, E, { cast: false });
const axe = new THREE.Group(); axe.position.set(400 + 1.7, DECK + 1.4, -4.4); axe.visible = false; world.add(axe);
add(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), M.wood, 0, 0.75, 0, axe); add(box(0.5, 0.34, 0.06), M.iron, 0.2, 1.42, 0, axe);
torch(E, -4.5, DECK + 2.0, -2); torch(E, 4.5, DECK + 2.0, -2);

// F) cold tower cell
const F = mkSet(600);
room(F, 5.5, 6.5, 3.8, M.stone, M.stone, 0, false);
add(box(1.1, 1.3, 0.1), GLOW, 0, DECK + 2.4, -3.2, F);
for (let i = -2; i <= 2; i++) add(box(0.07, 1.4, 0.1), M.iron, i * 0.24, DECK + 2.4, -3.1, F);
add(tbox(2.2, 0.4, 0.8, 1), M.wood, -1.7, DECK + 0.4, -2.5, F);
for (let i = 0; i < 7; i++) add(box(1.3, 0.1, 0.6), M.straw, 1.2 + (i % 2) * 0.2, DECK + 0.07 + (i > 3 ? 0.08 : 0), -2.6 + (i % 4) * 0.5, F, { cast: false });
torch(F, 2.3, DECK + 2.2, 0.5);

// G) the king's bedchamber
const Gs = mkSet(500);
room(Gs, 9, 10, 5, M.plaster, M.plank, 0);
add(tbox(3.4, 0.5, 4.4, 1), M.wood, 0, DECK + 0.25, -2.6, Gs); add(box(3.2, 0.3, 4.2), M.cream, 0, DECK + 0.65, -2.6, Gs);
add(box(3.3, 0.26, 2.2), M.bedred, 0, DECK + 0.9, -1.6, Gs); add(box(3.34, 0.1, 0.12), M.gold, 0, DECK + 1.0, -0.52, Gs);
add(box(3.4, 3.8, 0.3), M.wood, 0, DECK + 1.9, -4.75, Gs);
for (const sx of [-1, 1]) for (const sz of [-4.6, -0.5]) add(tbox(0.22, 3.6, 0.22, 1), M.wood, sx * 1.72, DECK + 1.8, sz, Gs);
add(box(3.9, 0.3, 4.9), M.bedred, 0, DECK + 3.7, -2.6, Gs);
for (const sx of [-1, 1]) add(box(0.07, 2.6, 4.4), M.bedred, sx * 1.9, DECK + 2.3, -2.6, Gs);
tapestry(Gs, 0, DECK + 2.8, -4.9, 2, 2, M.green); add(box(0.1, 1.6, 1.0), MOON, 4.45, DECK + 2.6, 0.5, Gs);
add(tbox(1.0, 0.7, 0.7, 1), M.wood, 3.2, DECK + 0.35, -3.6, Gs); candle(Gs, 3.2, DECK + 0.7, -3.6); candle(Gs, -3.3, DECK + 0.0, -3.6);

// H) the royal kitchen (x=700)
const K = mkSet(700);
room(K, 9, 10, 4.6, M.stone, M.stone, 0);
add(tbox(4.4, 3.2, 1.2, 1), M.stone, 0, DECK + 1.6, -4.4, K); add(box(2.2, 1.3, 0.1), M.black, 0, DECK + 0.9, -3.78, K); for (const fx_ of [-0.6, 0, 0.6]) { const fl_ = add(new THREE.SphereGeometry(0.17, 8, 8), FLAME, fx_, DECK + 0.45, -3.7, K, { cast: false }); fl_.scale.y = 1.6; fl_.userData.ndSkip = true; flames.push(fl_); }
{ add(new THREE.CylinderGeometry(0.6, 0.5, 0.8, 16), M.iron, 0, DECK + 1.1, -4.3, K); }
add(tbox(3.2, 0.9, 1.1, 1), M.wood, -2.4, DECK + 0.45, -2.2, K); add(tbox(3.2, 0.9, 1.1, 1), M.wood, 2.6, DECK + 0.45, -1.0, K);
for (const [x, z] of [[-3, -2.2], [-1.9, -2.2], [2.2, -1.0], [3.1, -1.0]]) add(new THREE.SphereGeometry(0.22, 10, 8), M.bag, x, DECK + 1.1, z, K).scale.y = 0.8;
torch(K, -4.3, DECK + 2.4, 0); torch(K, 4.3, DECK + 2.4, 0);
// banquet table inside the hall (toggled)
const banq = new THREE.Group(); banq.position.x = 103.2; banq.visible = false; world.add(banq);
add(tbox(1.6, 0.9, 12, 1), M.wood, 0, DECK + 0.45, 0, banq); add(box(1.7, 0.06, 12.2), M.cream, 0, DECK + 0.92, 0, banq);
for (let i = 0; i < 9; i++) { add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14), M.gold, (i % 2) * 0.3 - 0.15, DECK + 1.0, -5 + i * 1.2, banq); add(new THREE.SphereGeometry(0.12, 10, 8), i % 3 ? M.bag : M.bedred, (i % 2 ? -1 : 1) * 0.35, DECK + 1.12, -5.4 + i * 1.2, banq); }

// ===== NEW SETS: L Paris salon, N Paris plaza + tower, J office, R train, H city, O outback =====
Object.assign(M, { towerM: toon({ color: '#6e5c49' }), paper: toon({ color: '#f1ead6' }), khaki: toon({ color: '#8a8450' }), wheat: toon({ color: '#d9b54a' }), wheatD: toon({ color: '#b8923a' }), rubble: toon({ color: '#6a625c' }), ash: toon({ color: '#4a4642' }), tyre: toon({ color: '#1c1a1c' }), barn: toon({ color: '#9a2f2a' }), sand: toon({ color: '#c99a58' }), dgreen: toon({ color: '#3f6a4a' }) });
const rngN = P.rng(21);

// L) Paris hotel salon
const L = mkSet(800);
room(L, 10, 12, 4.8, M.cream, M.plank, 0, false);
add(tbox(5, 0.05, 8, 1), M.carpet, 0, DECK + 0.03, -1.5, L, { cast: false });
add(tbox(3.6, 0.14, 1.5, 1), M.wood, 0, DECK + 0.86, -4.2, L);
for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(tbox(0.14, 0.82, 0.14, 1), M.wood, sx * 1.65, DECK + 0.4, -4.2 + sz * 0.6, L);
for (let i = 0; i < 4; i++) add(box(0.5, 0.03, 0.36), M.paper, -1.2 + i * 0.8, DECK + 0.95 + i * 0.01, -4.0 + (i % 2) * 0.3, L, { cast: false });
add(box(2.4, 2.8, 0.1), GLOW, 0, DECK + 2.6, -5.72, L); for (const sx of [-1, 1]) add(box(0.7, 3.4, 0.22), M.velvet, sx * 1.75, DECK + 2.4, -5.62, L);
add(new THREE.CylinderGeometry(0.5, 0.35, 0.25, 10), M.iron, 0, DECK + 4.1, -2, L);
tapestry(L, -4.9, DECK + 2.4, -2, 1.8, 2.4, M.green, Math.PI / 2); tapestry(L, 4.9, DECK + 2.4, -2, 1.8, 2.4, M.blue, -Math.PI / 2);
for (const sx of [-1, 1]) { add(tbox(0.7, 0.5, 0.7, 1), M.velvet, sx * 2.6, DECK + 0.25, -1.0, L); add(tbox(0.7, 0.9, 0.12, 1), M.velvet, sx * 2.6, DECK + 0.75, -1.35, L); }
torch(L, -4.6, DECK + 2.2, -6); torch(L, 4.6, DECK + 2.2, -6);

// N) Paris plaza with the tower far behind
const N = mkSet(900);
add(box(160, 0.3, 160), M.hill, 0, DECK - 0.15, -10, N, { cast: false });
add(tbox(16, 0.04, 70, 3), M.stone, 0, DECK + 0.02, -10, N, { cast: false });
for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = add(box(0.7, 11, 0.7), M.towerM, sx * 2.8, DECK + 5.0, -24 + sz * 2.8, N); leg.rotation.z = sx * 0.2; leg.rotation.x = -sz * 0.2; }
add(box(6.2, 0.5, 6.2), M.towerM, 0, DECK + 10.2, -24, N);
for (let k = 0; k < 5; k++) for (const sz of [-1, 1]) add(box(5.0 - k * 0.5, 0.22, 0.22), M.towerM, 0, DECK + 1.6 + k * 1.9, -24 + sz * (2.45 - k * 0.2), N);
add(new THREE.CylinderGeometry(0.7, 2.3, 9, 4), M.towerM, 0, DECK + 15, -24, N).rotation.y = Math.PI / 4;
add(box(3.0, 0.4, 3.0), M.towerM, 0, DECK + 19.6, -24, N);
add(new THREE.CylinderGeometry(0.06, 0.55, 7, 4), M.towerM, 0, DECK + 23.3, -24, N).rotation.y = Math.PI / 4;
for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) { const w = 4 + rngN() * 2, h = 6 + rngN() * 4; add(tbox(w, h, 4, 2), i % 2 ? M.plaster : M.plaster2, sx * (11 + i * 0.6 + w / 2), DECK + h / 2, -2 - i * 6, N); add(box(w + 0.4, 1.4, 4.4), M.roofB, sx * (11 + i * 0.6 + w / 2), DECK + h + 0.7, -2 - i * 6, N); }
for (let i = 0; i < 12; i++) { const x = (i % 2 ? 1 : -1) * 7, z = 4 - i * 4.5; add(new THREE.CylinderGeometry(0.18, 0.24, 1.8, 6), M.trunk, x, DECK + 0.9, z, N); add(new THREE.SphereGeometry(1.3, 10, 8), M.bush, x, DECK + 2.6, z, N); }

// J) engineering office (Japan, 1945)
const J = mkSet(1000);
room(J, 8, 8, 3.6, M.cream, M.plank, 0, false);
for (const [x, z, ry] of [[-2, -3, 0], [2, -3, 0], [0, -0.5, 0]]) { add(tbox(2.0, 0.1, 1.0, 1), M.wood, x, DECK + 0.85, z, J); for (const a of [-0.85, 0.85]) add(tbox(0.1, 0.8, 0.8, 1), M.wood, x + a, DECK + 0.4, z, J); add(box(0.7, 0.02, 0.5), M.paper, x - 0.3, DECK + 0.92, z, J, { cast: false }); }
add(box(2.0, 1.5, 0.1), GLOW, -2.5, DECK + 2.2, -3.72, J); add(box(2.0, 1.5, 0.1), GLOW, 2.5, DECK + 2.2, -3.72, J); for (const sx of [-2.5, 2.5]) add(box(0.06, 1.5, 0.14), M.wood, sx, DECK + 2.2, -3.7, J);
add(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 20), M.cream, 0, DECK + 2.9, -3.74, J).rotation.x = Math.PI / 2; add(tbox(1.6, 2.4, 0.5, 1), M.wood, 3.6, DECK + 1.2, -2.0, J);
add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), M.cream, 0, DECK + 3.3, -1, J); add(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4), M.black, 0, DECK + 3.55, -1, J);

// R) train carriage
const R_ = mkSet(1100);
room(R_, 3.4, 12, 2.9, M.plank, M.plank, 0, false);
for (const sx of [-1, 1]) { add(tbox(0.7, 0.45, 10, 1), M.wood, sx * 1.2, DECK + 0.22, 0, R_); add(tbox(0.12, 0.6, 10, 1), M.wood, sx * 1.52, DECK + 0.75, 0, R_); for (let z = -4; z <= 4; z += 2) add(box(0.05, 0.9, 1.1), GLOW, sx * 1.66, DECK + 1.7, z, R_); }
add(tbox(0.9, 0.05, 0.9, 1), M.dark, 0, DECK + 2.8, -2, R_);

// H) city street (and its ruins, toggled)
const H_ = mkSet(1200);
add(box(160, 0.3, 160), M.dirt, 0, DECK - 0.15, -10, H_, { cast: false });
add(tbox(10, 0.04, 80, 3), M.stone, 0, DECK + 0.02, -10, H_, { cast: false });
const cityG = new THREE.Group(); cityG.position.x = 1200; world.add(cityG);
const ruinG = new THREE.Group(); ruinG.position.x = 1200; ruinG.visible = false; world.add(ruinG);
for (let i = 0; i < 10; i++) for (const sx of [-1, 1]) { const w = 4 + rngN() * 2, h = 4 + rngN() * 5, x = sx * (8 + w / 2 + rngN()), z = 2 - i * 6; add(tbox(w, h, 4.5, 2), i % 2 ? M.plaster : M.plaster2, x, DECK + h / 2, z, cityG); add(box(w + 0.5, 0.9, 5), M.roofB, x, DECK + h + 0.45, z, cityG); for (let k = 0; k < 2; k++) add(box(0.8, 1.0, 0.1), M.window, x - w * 0.22 + k * w * 0.44, DECK + h * 0.6, z + 2.3, cityG); }
for (let i = 0; i < 40; i++) { const sx = i % 2 ? 1 : -1, x = sx * (8 + rngN() * 14), z = 4 - rngN() * 60, w = 1.5 + rngN() * 3.5, h = 0.4 + rngN() * 2.6; const m = add(box(w, h, 1.5 + rngN() * 2), i % 3 ? M.rubble : M.ash, x, DECK + h / 2, z, ruinG); m.rotation.y = rngN() * 1.2; m.rotation.z = (rngN() - 0.5) * 0.3; }
for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1; add(box(0.5, 4 + rngN() * 3, 0.5), M.ash, sx * (7 + rngN() * 6), DECK + 2.6, -2 - i * 7, ruinG); }

// O) outback wheat field
const O = mkSet(1300);
add(box(104, 0.3, 104), M.sand, 0, DECK - 0.15, -20, O, { cast: false });
add(tbox(9, 0.04, 90, 3), M.dirt, 0, DECK + 0.02, -20, O, { cast: false });
for (let i = 0; i < 700; i++) { const x = (rngN() - 0.5) * 60, z = 12 - rngN() * 34; if (Math.abs(x) < 4.6 && z > -16) continue; const h = 0.5 + rngN() * 0.8; add(new THREE.ConeGeometry(0.28 + rngN() * 0.12, h, 5), i % 3 ? M.wheat : M.wheatD, x, DECK + h / 2, z, O, { cast: false }); }
for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) { add(box(0.12, 1.1, 0.12), M.wood, sx * 5.2, DECK + 0.55, 4 - i * 5, O); if (i) add(box(0.05, 0.06, 5), M.wood, sx * 5.2, DECK + 0.9, 4 - i * 5 + 2.5, O); }
for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1, x = sx * (30 + i * 9), z = -28 - i * 7; add(new THREE.SphereGeometry(10 + i, 12, 8), i % 2 ? M.hill : M.hillFar, x, DECK - 2, z, O).scale.y = 0.45; }
add(tbox(5, 3.2, 4, 2), M.barn, -9, DECK + 1.6, -16, O); add(new THREE.ConeGeometry(3.9, 1.8, 4), M.roofB, -9, DECK + 4.1, -16, O).rotation.y = Math.PI / 4;
for (const x of [-12, 11, 17]) { add(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 6), M.trunk, x, DECK + 1.1, -12, O); add(new THREE.SphereGeometry(1.7, 10, 8), M.dgreen, x, DECK + 3, -12, O).scale.y = 0.8; }
{ const hz = add(new THREE.CylinderGeometry(47, 47, 7, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#d8b878', side: THREE.BackSide, fog: false }), 0, DECK + 3, -20, O, { cast: false }); hz.userData.ndSkip = true; }
const truckG = new THREE.Group(); truckG.position.set(1300 + 4.2, DECK, -8.6); truckG.rotation.y = -0.35; world.add(truckG);
add(tbox(1.9, 0.9, 4.2, 1), M.dgreen, 0, 0.9, 0, truckG); add(tbox(1.9, 1.2, 1.5, 1), M.dgreen, 0, 1.6, 1.3, truckG); add(box(1.7, 0.6, 0.06), GLOW, 0, 1.8, 2.06, truckG);
for (const sx of [-1, 1]) for (const sz of [-1.3, 1.3]) { const w = add(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12), M.tyre, sx * 1.0, 0.45, sz, truckG); w.rotation.z = Math.PI / 2; }
const mgG = new THREE.Group(); mgG.position.set(1300 + 4.2, DECK + 1.9, -8.2); mgG.rotation.y = -0.35; world.add(mgG);
add(box(0.1, 0.1, 1.6), M.iron, 0, 1.0, 0.6, mgG); add(box(0.5, 0.25, 0.5), M.iron, 0, 1.0, -0.2, mgG); for (const sx of [-1, 0, 1]) add(box(0.05, 0.9, 0.05), M.iron, sx * 0.35, 0.5, 0.0 + (sx ? 0 : 0.35), mgG).rotation.z = sx * 0.3;

// ===== MALL SETS (x offsets): atrio 1400, entrada 1500, exterior 1600, super 1700, deportes 1800, comida 1900, jugueteria 2000, musica 2100, jardineria 2200 =====
Object.assign(M, { snowM: toon({ color: '#eef4fb' }), ice: toon({ color: '#a9d4ee' }), tile: toon({ color: '#cfc7bb' }), tile2: toon({ color: '#a8a095' }), shopA: toon({ color: '#c0392b' }), shopB: toon({ color: '#2d6cb5' }), shopC: toon({ color: '#2f8f5a' }), shopD: toon({ color: '#d4a020' }), shopE: toon({ color: '#7a3f9a' }), can: toon({ color: '#d9a441' }), teddy: toon({ color: '#9a6a3a' }), tentR: toon({ color: '#d9532b' }), tentG: toon({ color: '#3f9a5a' }), tentB: toon({ color: '#3a7bd0' }), bagY: toon({ color: '#e6c13a' }), mallWall: toon({ color: '#d8d0c4' }), glassS: new THREE.MeshBasicMaterial({ color: '#dcebfa' }), carA: toon({ color: '#a83232' }), carB: toon({ color: '#3a6a9a' }) });
const rM = P.rng(404);
const shopFront = (g, x, z, w, mat, s = 1) => { add(box(w, 3.4, 0.25), mat, x, DECK + 1.7, z, g); add(box(w * 0.72, 2.1, 0.1), M.window, x, DECK + 1.5, z + 0.15, g); add(box(w * 0.9, 0.6, 0.3), M.cream, x, DECK + 3.2, z + 0.1, g); };
const hall = (g, w, d, h) => { room(g, w, d, h, M.mallWall, M.tile, 0, false); for (let i = -Math.floor(w / 4); i <= Math.floor(w / 4); i++) add(tbox(0.12, 0.02, d, 1), M.tile2, i * 2, DECK + 0.01, 0, g, { cast: false }); };

// atrio
const MA = mkSet(1400);
hall(MA, 26, 22, 8);
for (let i = 0; i < 5; i++) shopFront(MA, -10 + i * 5, -10.6, 4.2, [M.shopA, M.shopB, M.shopC, M.shopD, M.shopE][i]);
for (const sx of [-1, 1]) for (const sz of [-4, 3]) { add(new THREE.CylinderGeometry(0.5, 0.55, 8, 12), M.marble, sx * 7.5, DECK + 4, sz, MA); }
add(new THREE.CylinderGeometry(2.2, 2.4, 0.6, 20), M.stone, 0, DECK + 0.3, -4.5, MA); add(new THREE.CylinderGeometry(1.9, 1.9, 0.5, 20), M.ice, 0, DECK + 0.62, -4.5, MA); add(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 8), M.ice, 0, DECK + 1.4, -4.5, MA);
for (const sx of [-1, 1]) { add(tbox(2.2, 0.5, 0.7, 1), M.wood, sx * 4.2, DECK + 0.25, 1.5, MA); add(new THREE.CylinderGeometry(0.5, 0.4, 0.8, 8), M.stone, sx * 10.5, DECK + 0.4, 3, MA); add(new THREE.SphereGeometry(0.7, 10, 8), M.dgreen, sx * 10.5, DECK + 1.3, 3, MA); }

// entrada
const ME = mkSet(1500);
room(ME, 14, 10, 6, M.mallWall, M.tile, 0, false);
add(box(14, 4.8, 0.12), M.glassS, 0, DECK + 2.6, -4.7, ME);
for (const x of [-6, -3, 0, 3, 6]) add(box(0.12, 5, 0.2), M.iron, x, DECK + 2.6, -4.6, ME);
add(box(14, 0.15, 0.25), M.iron, 0, DECK + 5.0, -4.6, ME);
for (let i = -3; i <= 3; i++) { const sn = add(new THREE.SphereGeometry(1.6 + rM(), 12, 8), M.snowM, i * 2.2, DECK + 0.4, -4.1 + rM() * 0.3, ME); sn.scale.set(1.5, 0.9 + rM() * 0.5, 0.7); }
const tunnelM = add(box(1.8, 2.0, 1), M.black, 0, DECK + 1.4, -4.0, ME); const tunnelGlow = add(box(0.15, 0.15, 0.1), M.glassS, 0, DECK + 1.7, -4.55, ME); tunnelGlow.visible = false;

// exterior
const MX = mkSet(1600);
add(box(200, 0.3, 200), M.snowM, 0, DECK - 0.15, -30, MX, { cast: false });
add(tbox(30, 0.04, 30, 4), M.tile2, 0, DECK + 0.02, -2, MX, { cast: false });
for (let i = 0; i < 9; i++) { const x = -26 + i * 6.5 + rM() * 2, z = -12 - rM() * 16; const car = add(new THREE.SphereGeometry(1.9, 12, 8), M.snowM, x, DECK + 0.3, z, MX); car.scale.set(1.5, 0.7, 0.9); if (i % 2) add(box(1.1, 0.5, 0.9), i % 4 === 1 ? M.carA : M.carB, x + 0.3, DECK + 1.2, z, MX); }
for (const x of [-12, 12]) { add(new THREE.CylinderGeometry(0.1, 0.12, 6, 6), M.iron, x, DECK + 3, -6, MX); add(box(0.8, 0.2, 0.4), M.glassS, x, DECK + 6, -6, MX); }
add(tbox(46, 9, 3, 2), M.mallWall, 0, DECK + 4.5, -22, MX); add(box(36, 4.5, 0.2), M.glassS, 0, DECK + 2.6, -20.4, MX);
for (let i = 0; i < 5; i++) add(box(5, 1.2, 0.3), [M.shopA, M.shopB, M.shopC, M.shopD, M.shopE][i], -16 + i * 8, DECK + 8.6, -20.4, MX);

// supermercado
const MS = mkSet(1700);
hall(MS, 12, 12, 4.6);
for (const z of [-4.4, -1.2, 2.0]) for (const sx of [-1, 1]) { add(tbox(0.5, 2.2, 3.4, 1), M.wood, sx * 2.6, DECK + 1.1, z, MS); for (let k = 0; k < 8; k++) add(box(0.3, 0.3, 0.3), [M.can, M.red, M.green, M.blue][k % 4], sx * 2.6, DECK + 0.4 + (k % 4) * 0.5, z - 1.3 + (k >> 2) * 1.5 + rM() * 0.3, MS); }
add(tbox(3, 1.0, 1.0, 1), M.wood, 0, DECK + 0.5, 4.2, MS); add(tbox(2, 1.2, 0.8, 1), M.iron, -4.4, DECK + 0.6, -5.2, MS);

// deportes
const MD = mkSet(1800);
hall(MD, 14, 11, 4.6);
for (const [x, z, m] of [[-3.8, -3.6, M.tentR], [0, -4.2, M.tentG], [3.8, -3.4, M.tentB]]) { add(new THREE.ConeGeometry(1.9, 2.0, 4), m, x, DECK + 1.0, z, MD).rotation.y = Math.PI / 4; add(box(0.8, 1.2, 0.05), M.black, x, DECK + 0.6, z + 1.35, MD); }
for (let i = 0; i < 5; i++) add(box(1.7, 0.2, 0.5), M.bagY, -5 + i * 2.4, DECK + 0.1, 1.5 + (i % 2) * 0.6, MD, { cast: false });
for (const sx of [-1, 1]) { add(tbox(0.4, 2.2, 5, 1), M.wood, sx * 6.4, DECK + 1.1, -1, MD); }

// comida
const MF = mkSet(1900);
hall(MF, 16, 11, 4.8);
for (let i = 0; i < 3; i++) { add(tbox(3.4, 1.0, 1.0, 1), M.wood, -5 + i * 5, DECK + 0.5, -4.6, MF); add(box(3.4, 0.9, 0.2), [M.shopD, M.shopA, M.shopC][i], -5 + i * 5, DECK + 3.3, -5.2, MF); }
for (const [x, z] of [[-4, 0], [0, 1.2], [4, 0], [-2, 3], [2, 3.2]]) { add(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 14), M.wood, x, DECK + 0.8, z, MF); add(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 6), M.iron, x, DECK + 0.4, z, MF); }
add(box(1.2, 0.8, 0.8), M.black, 6.4, DECK + 0.4, -2, MF);

// jugueteria
const MJ = mkSet(2000);
hall(MJ, 12, 11, 4.6);
for (const sx of [-1, 1]) { add(tbox(0.5, 2.6, 8, 1), M.wood, sx * 5.4, DECK + 1.3, -1.5, MJ); for (let k = 0; k < 12; k++) add(box(0.5, 0.5, 0.5), [M.shopA, M.shopB, M.shopD, M.shopC][k % 4], sx * 5.1, DECK + 0.5 + (k % 4) * 0.55, -4.5 + Math.floor(k / 4) * 2.2, MJ); }
for (let k = 0; k < 6; k++) { add(new THREE.SphereGeometry(0.4, 10, 8), M.teddy, -2.5 + k * 1.0, DECK + 0.4, -4.6 + (k % 2) * 0.5, MJ); add(new THREE.SphereGeometry(0.22, 10, 8), M.teddy, -2.5 + k * 1.0, DECK + 0.95, -4.6 + (k % 2) * 0.5, MJ); }
{ const tr = add(new THREE.TorusGeometry(1.6, 0.05, 6, 40), M.iron, 0, DECK + 0.05, 1.5, MJ); tr.rotation.x = Math.PI / 2; for (let k = 0; k < 3; k++) add(box(0.4, 0.3, 0.3), [M.shopA, M.shopB, M.shopD][k], Math.cos(k * 0.5) * 1.6, DECK + 0.2, 1.5 + Math.sin(k * 0.5) * 1.6, MJ); }

// musica
const MM = mkSet(2100);
hall(MM, 12, 11, 4.6);
for (let k = 0; k < 5; k++) { add(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), M.wood, -4 + k * 2, DECK + 2.6, -5.2, MM).rotation.x = Math.PI / 2; add(box(0.07, 1.0, 0.07), M.wood, -4 + k * 2, DECK + 2.0, -5.2, MM); }
add(tbox(2.6, 1.0, 1.0, 1), M.dark, 3.6, DECK + 0.5, -2.5, MM); add(box(2.6, 0.05, 0.5), M.cream, 3.6, DECK + 1.02, -2.2, MM);
for (const [x, z, r] of [[-3.4, -2.4, 0.5], [-2.4, -3.0, 0.4], [-4.2, -3.2, 0.35]]) add(new THREE.CylinderGeometry(r, r, 0.6, 14), M.red, x, DECK + 0.6, z, MM);
add(box(0.5, 0.35, 0.3), M.iron, 0.5, DECK + 0.9, -3.8, MM); add(tbox(1.6, 0.8, 0.9, 1), M.wood, 0.5, DECK + 0.4, -3.8, MM);

// jardineria
const MG = mkSet(2200);
hall(MG, 14, 11, 4.6);
for (let k = 0; k < 7; k++) { add(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), M.wood, -5 + k * 0.5, DECK + 1.0, -5.0, MG).rotation.z = 0.08; add(box(0.35, 0.4, 0.04), M.iron, -5 + k * 0.5 - 0.05, DECK + 0.1, -4.9, MG); }
for (let k = 0; k < 4; k++) { add(new THREE.CylinderGeometry(0.4, 0.3, 0.5, 10), M.tentR, 2 + k * 1.3, DECK + 0.25, -4.2, MG); add(new THREE.ConeGeometry(0.35, 0.6, 7), M.dgreen, 2 + k * 1.3, DECK + 0.8, -4.2, MG); }
for (const x of [-2, 0.6]) { add(box(0.9, 0.35, 0.6), M.iron, x, DECK + 0.45, 0.5, MG); add(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), M.tyre, x, DECK + 0.22, 0.9, MG).rotation.z = Math.PI / 2; }

// snowfall (camera-space) and tunnel progress hooks
const snowG = new THREE.Group(); camera.add(snowG); snowG.visible = false;
const SNOW = []; for (let i = 0; i < 260; i++) { const m = add(new THREE.SphereGeometry(0.035, 5, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0, 0, 0, snowG, { cast: false }); m.userData.ndSkip = true; m.userData.p = [(rM() - 0.5) * 14, rM() * 14, -2.5 - rM() * 14]; SNOW.push(m); }
const largoState = (S, f) => {
  snowG.visible = !!S.snow;
  if (S.snow) SNOW.forEach((m, i) => { const q_ = m.userData.p; m.position.set(q_[0] + Math.sin(f * 0.03 + i) * 0.4, 6 - ((q_[1] + f * (0.05 + (i % 5) * 0.012)) % 14), q_[2]); });
  const L = 0.4 + (S.tunnel || 0) * 4.2; tunnelM.scale.z = L; tunnelM.position.z = -4.55 + L / 2 - 0.4; tunnelGlow.visible = (S.tunnel || 0) > 0.95;
};

// rain (camera-space streaks)
const rainG = new THREE.Group(); camera.add(rainG); rainG.visible = false;
const RAIN = []; { const r = P.rng(77); for (let i = 0; i < 160; i++) { const m = add(box(0.012, 0.6, 0.012), new THREE.MeshBasicMaterial({ color: '#b7c9e6' }), 0, 0, 0, rainG, { cast: false }); m.userData.ndSkip = true; m.userData.p = [(r() - 0.5) * 9, r() * 14, -2.5 - r() * 10]; RAIN.push(m); } }
const pl = new THREE.PointLight('#ffb060', 0, 18, 1.4); scene.add(pl);


// ---------- helmet prop (3D) ----------
const helmet = new THREE.Group(); scene.add(helmet); helmet.visible = false;
{
  const inGeo = new THREE.SphereGeometry(0.98, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const uv = inGeo.attributes.uv, pos = inGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 - pos.getX(i) / 2.1, 0.5 - pos.getZ(i) / 2.1);
  add(inGeo, M.helmIn, 0, 0, 0, helmet);
  add(new THREE.SphereGeometry(1.0, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.helmOut, 0, 0, 0, helmet);
  const band = add(new THREE.TorusGeometry(1.0, 0.07, 8, 48), toon({ color: '#a88a4a' }), 0, 0.02, 0, helmet); band.rotation.x = Math.PI / 2;
  const crest = add(new THREE.CylinderGeometry(1.3, 1.3, 0.22, 32, 1, false, 0, Math.PI), toon({ color: '#8d4b3f' }), 0, 0.95, 0, helmet);
  crest.rotation.z = Math.PI / 2; crest.rotation.y = Math.PI / 2; crest.scale.set(1, 1, 0.6);
}

// ---------- cards ----------
const CW = 1200, CH = 2000, CM = 2.25; // canvas px, card height in metres (design 600x1000 -> 2.25 m)
const cardGeo = new THREE.PlaneGeometry(CM * 0.6, CM); cardGeo.translate(0, CM / 2 - CM * 0.025, 0);
const blobTex = P.tex(P.radial('20,14,30', 0.6));
class Card {
  constructor(scale = 1) {
    [this.c, this.g] = (() => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return [c, c.getContext('2d')]; })();
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.t, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, fog: true });
    this.mesh = new THREE.Mesh(cardGeo, this.mat); this.mesh.userData.nd = cardNd(this.t); this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.t, alphaTest: 0.5 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.userData.ndSkip = true; this.blob.renderOrder = 1;
    scene.add(this.mesh); scene.add(this.blob); this.key = ''; this.mesh.visible = this.blob.visible = false;
  }
  draw(key, fn) {
    if (key === this.key) return; this.key = key;
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH); g.setTransform(CW / 600, 0, 0, CH / 1000, 0, 0);
    const p = new T.Pen(g); fn(p); this.t.needsUpdate = true;
  }
}
const cards = []; const getCard = (i) => cards[i] || (cards[i] = new Card());

// ---------- render targets & post ----------
const rtColor = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const rtNd = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const rtInk = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const fs = (mat) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(fsGeo, mat)); return s; };
const inkU = { col: { value: rtColor.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, px: { value: 1.6 }, fogCol: { value: new THREE.Color() },
  sat: { value: 1.08 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.22 }, flash: { value: 0 } };
const inkScene = fs(new THREE.ShaderMaterial({ uniforms: inkU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D col, nd; uniform vec2 res; uniform float px, sat, vig, flash; uniform vec3 fogCol, lift, gain; varying vec2 vUv;
  float edgeAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); if (dot(c.rgb,c.rgb) < .01) return 0.; float d = c.a; vec3 n = c.rgb*2.-1.;
    float e = 0.; float rr = r * clamp(7./d, .62, 1.25);
    for (int i=0;i<16;i++){ float a = float(i)*.785398 + (i>7 ? .39 : 0.); float k = i>7 ? .5 : 1.;
      vec2 o = vec2(cos(a), sin(a))*rr*k/res; vec4 s = texture2D(nd, uv+o);
      float ds = s.a; bool card = dot(s.rgb,s.rgb) < .01;
      if (card && ds > 0.) continue;            // character cards: never outlined by the world ink
      if (card) ds = 1e4;                        // sky
      vec3 ns = s.rgb*2.-1.;
      e = max(e, smoothstep(.006, .02, (ds - d)/d));                           // depth jump, near side only
      if (!card && abs(ds-d)/d < .06) e = max(e, smoothstep(.88, .72, dot(n, ns)) * .9); // crease
    }
    return e * (1. - smoothstep(140., 520., d)*.8);
  }
  void main(){
    vec3 c = texture2D(col, vUv).rgb;
    float e = edgeAt(vUv, px);
    c = mix(c, vec3(.012,.01,.014), e);
    if (flash < -0.5) c = vec3(e);
    float l = dot(c, vec3(.299,.587,.114)); c = mix(vec3(l), c, sat);
    c = c*gain + lift;
    vec2 q = vUv-.5; c *= 1. - vig*dot(q*vec2(1.,.75), q*vec2(1.,.75))*2.2;
    c = mix(c, vec3(1.), flash);
    gl_FragColor = vec4(c,1.); }` }));
const dofU = { src: { value: rtInk.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 5 }, cinf: { value: 0 }, near: { value: 1 } };
const dofScene = fs(new THREE.ShaderMaterial({ uniforms: dofU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D src, nd; uniform vec2 res; uniform float focus, cinf, near; varying vec2 vUv;
  float coc(vec2 uv){ float d = texture2D(nd, uv).a; if (d <= 0.) d = 2000.; float k = 1. - focus/d; return k > 0. ? cinf*k : min(-k*cinf*near, cinf*1.4); }
  void main(){
    float c0 = coc(vUv);
    if (cinf < .5 || c0 < .6) { gl_FragColor = linearToOutputTexel(vec4(texture2D(src, vUv).rgb, 1.)); return; }
    vec3 acc = vec3(0.); float wsum = 0.;
    for (int i=0;i<48;i++){ float fi = float(i); float r = sqrt((fi+.5)/48.); float a = fi*2.39996;
      vec2 o = vec2(cos(a), sin(a))*r*c0/res; float cs = coc(vUv+o);
      float w = smoothstep(r*c0-1.5, r*c0+.5, cs + .5);
      acc += texture2D(src, vUv+o).rgb*w; wsum += w; }
    gl_FragColor = linearToOutputTexel(vec4(acc/max(wsum,1e-3), 1.)); }` }));
// final copy with sRGB handled by the renderer output (we render to screen with linear->sRGB in the shader chunk)
dofScene.children[0].material.toneMapped = false;

// ---------- per-frame state ----------
const tmpV = new THREE.Vector3();
function applyLight(L, f) {
  hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemi;
  sun.color.set(L.sun); sun.intensity = L.sunI;
  scene.fog.color.set(L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
  skyU.top.value.set(L.skyTop); skyU.hor.value.set(L.skyHor); skyU.sunCol.value.set(L.sunDisc || '#000'); skyU.sunSize.value = L.sunSize || 0;
  inkU.sat.value = L.sat; inkU.gain.value.set(L.gain || '#ffffff'); inkU.lift.value.set(L.lift || '#000000');
  waterU.deep.value.set(L.waterDeep); waterU.shal.value.set(L.waterShal); waterU.glint.value.set(L.glint);
}
function placeSun(L, focus) {
  // sun direction from azimuth/elevation in world space
  const az = rx(L.az), el = rx(L.el); tmpV.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  skyU.sunDir.value.copy(tmpV);
  sun.position.copy(focus).addScaledVector(tmpV, 80); sun.target.position.copy(focus);
  const ext = L.shadowExt || 30, sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
}

function worldState(S, f) {
  flames.forEach((fl, i) => fl.scale.set(1 + 0.15 * Math.sin(f * 0.7 + i * 2.1), 1.5 + 0.35 * Math.sin(f * 0.9 + i * 1.3), 1));
  crown3.visible = !!S.crownStool; banq.visible = !!S.banquet; axe.visible = !!S.axe;
  rainG.visible = !!S.rain; largoState(S, f); cityG.visible = !S.ruins; ruinG.visible = !!S.ruins;
  if (S.rain) RAIN.forEach((m, i) => { const q_ = m.userData.p; m.position.set(q_[0], 6 - ((q_[1] + f * (0.55 + (i % 5) * 0.06)) % 14), q_[2]); m.rotation.z = 0.12; });
  if (S.pl) { pl.position.set(...S.pl); pl.intensity = S.plI ?? 30; pl.color.set(S.plC || '#ffb060'); } else pl.intensity = 0;
  doorGlow.scale.set(1 + 0.04 * Math.sin(f * 0.2), 1 + 0.04 * Math.sin(f * 0.2), 1);
  waterU.t.value = f / 30;
}

function drawActors(list, cam) {
  cards.forEach((c) => { c.mesh.visible = c.blob.visible = false; });
  list.forEach((a, i) => {
    const c = getCard(i);
    c.draw(a.key, a.draw);
    c.mesh.visible = true; c.mesh.position.set(a.x, a.y, a.z);
    const s = a.s || 1; c.mesh.scale.set(s * (a.flip ? -1 : 1), s, s);
    c.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z - a.z) + (a.yaw || 0), a.roll || 0);
    c.mat.color.set(a.tint || '#ffffff'); c.mat.opacity = a.alpha ?? 1;
    c.mesh.castShadow = a.shadow !== false;
    c.mesh.renderOrder = a.order || 2;
    if (a.blob !== false && a.y < DECK + 0.5) { c.blob.visible = true; c.blob.position.set(a.x, (a.ground ?? DECK) + 0.02, a.z); c.blob.scale.set(0.95 * s, 0.6 * s, 1); }
  });
}

const helmetState = (h) => {
  helmet.visible = !!h; if (!h) return;
  helmet.position.set(h.x, h.y, h.z); helmet.rotation.set(h.rx || 0, h.ry || 0, h.rz || 0); helmet.scale.setScalar(h.s || 0.17);
};

const swapForNd = (on) => {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (on) {
      o.userData.mat0 = o.material;
      if (o.userData.ndSkip) { o.userData.vis0 = o.visible; o.visible = false; return; }
      if (o === sky || o.userData.sky) { o.userData.vis0 = o.visible; o.visible = false; return; }
      o.material = o.userData.nd || ndMat;
    } else {
      o.material = o.userData.mat0; if (o.userData.vis0 !== undefined) { o.visible = o.userData.vis0; delete o.userData.vis0; }
    }
  });
};

window.renderFrame = (f) => {
  const S = shotAt(f), L = lightFor(S, f), C = camAt(f);
  applyLight(L, f);
  camera.position.set(...C.pos); camera.up.set(0, 1, 0); camera.lookAt(...C.look); camera.rotateZ(rx(C.roll || 0));
  camera.fov = C.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const W_ = worldAt(f); worldState(W_, f);
  placeSun(L, new THREE.Vector3(...(C.shadowAt || C.look)));
  drawActors([...actorsAt(f, T), ...fxAt(f, T)], camera);
  helmetState(W_.helmet);
  sky.position.copy(camera.position);
  for (const c of clouds) c.quaternion.copy(camera.quaternion);
  // pass A: colour
  renderer.setRenderTarget(rtColor); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
  // pass B: normal + depth
  const fog = scene.fog; scene.fog = null; const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.shadowMap.autoUpdate = false;
  swapForNd(true); renderer.setRenderTarget(rtNd); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); swapForNd(false);
  scene.fog = fog; renderer.shadowMap.enabled = sm; renderer.shadowMap.autoUpdate = true;
  if (window.DEBUG_ND) { const dm = new THREE.MeshBasicMaterial({ map: rtNd.texture }); const ds = fs(dm); renderer.setRenderTarget(null); renderer.render(ds, fsCam); return true; }
  // ink + grade
  const D = dofAt(f);
  inkU.px.value = 2.5; inkU.flash.value = window.DEBUG_E ? -1 : (C.flash || 0); inkU.vig.value = L.vig ?? 0.22;
  renderer.setRenderTarget(rtInk); renderer.render(inkScene, fsCam);
  // lens
  dofU.focus.value = D.focus; dofU.cinf.value = D.cinf; dofU.near.value = D.near ?? 1;
  renderer.setRenderTarget(null); renderer.render(dofScene, fsCam);
  return true;
};
window.TOTAL = TOTAL;
window.ready = true;
