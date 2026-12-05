// Data-driven chapter engine: reads chapter.json (beats with frames, set, camera type, cast).
const CH = await (await fetch('chapter.json')).json();
export const FPS = 30, TOTAL = CH.total, DECK = 6;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const ramp = (f, a, b) => clamp((f - a) / (b - a));
const q = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
const hx = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const hexLerp = (a, b, t) => '#' + lerp3(hx(a), hx(b), t).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
// ---------- lights ----------
export const LIGHTS = {
  hall: { az: 160, el: 50, sky: '#ece0d0', ground: '#6e4f3a', hemi: 0.78, sun: '#ffe2b0', sunI: 0.2, fog: '#241612', fogNear: 18, fogFar: 70, skyTop: '#140e0c', skyHor: '#1c1210', sat: 1.12, vig: 0.34, shadowExt: 14, gain: '#fff0dc' },
  hallCold: { az: 160, el: 50, sky: '#9db0e6', ground: '#4a4660', hemi: 0.62, sun: '#9fb4ff', sunI: 0.2, fog: '#10141f', fogNear: 14, fogFar: 60, skyTop: '#0a0c14', skyHor: '#0e1018', sat: 0.9, vig: 0.42, shadowExt: 14, gain: '#e4ecff' },
  chamber: { az: 160, el: 50, sky: '#e8dccc', ground: '#5e4430', hemi: 0.71, sun: '#ffcf8a', sunI: 0.2, fog: '#1e1410', fogNear: 14, fogFar: 50, skyTop: '#120c0a', skyHor: '#18100c', sat: 1.12, vig: 0.4, shadowExt: 10, gain: '#ffeed8' },
  chamberRed: { az: 160, el: 50, sky: '#ff9a8a', ground: '#4a2020', hemi: 0.59, sun: '#ff7a5a', sunI: 0.2, fog: '#20080a', fogNear: 12, fogFar: 40, skyTop: '#120606', skyHor: '#180808', sat: 1.1, vig: 0.5, shadowExt: 10, gain: '#ffd2c0' },
  corridor: { az: 160, el: 50, sky: '#e8dccc', ground: '#5a4430', hemi: 0.71, sun: '#ffd89a', sunI: 0.2, fog: '#1c120e', fogNear: 10, fogFar: 46, skyTop: '#100a08', skyHor: '#160e0a', sat: 1.12, vig: 0.4, shadowExt: 12, gain: '#fff0dc' },
  night: { az: 40, el: 38, sky: '#5c6fa0', ground: '#222838', hemi: 0.8, sun: '#9db4ff', sunI: 1.3, fog: '#1a2036', fogNear: 25, fogFar: 160, skyTop: '#080b18', skyHor: '#26304a', sat: 0.95, vig: 0.4, shadowExt: 30, gain: '#e6ecff' },
  dusk: { az: 200, el: 20, sky: '#c8a8c8', ground: '#7c5a50', hemi: 1.7, sun: '#ffa868', sunI: 3.0, fog: '#c07a62', fogNear: 30, fogFar: 200, skyTop: '#4a3a70', skyHor: '#ff9e6a', sunDisc: '#ffe0b0', sunSize: 0.003, sat: 1.1, vig: 0.38, shadowExt: 20, gain: '#ffeadb' },
  bed: { az: 160, el: 50, sky: '#e4d6c4', ground: '#4e3a2c', hemi: 0.62, sun: '#ffcf8a', sunI: 0.2, fog: '#160e0c', fogNear: 12, fogFar: 44, skyTop: '#0e0908', skyHor: '#140c0a', sat: 1.05, vig: 0.5, shadowExt: 10, gain: '#ffe6cc' },
  cell: { az: 160, el: 50, sky: '#a8b8d8', ground: '#383c4a', hemi: 0.56, sun: '#b0c0ff', sunI: 0.2, fog: '#12151e', fogNear: 10, fogFar: 36, skyTop: '#0a0c12', skyHor: '#0e1118', sat: 0.9, vig: 0.5, shadowExt: 10, gain: '#e4ecff' },
  day: { az: 150, el: 55, sky: '#cfe6ff', ground: '#8a9a62', hemi: 1.15, sun: '#fff1d0', sunI: 2.2, fog: '#cfe4f6', fogNear: 50, fogFar: 320, skyTop: '#4a8fe0', skyHor: '#cfe6f8', sat: 1.1, vig: 0.28, shadowExt: 26, gain: '#fffaf0' },
  outback: { az: 150, el: 62, sky: '#ffe9c4', ground: '#b8944a', hemi: 1.2, sun: '#fff0c8', sunI: 2.4, fog: '#f2d9a4', fogNear: 40, fogFar: 260, skyTop: '#5b9ce0', skyHor: '#f6e2b8', sat: 1.15, vig: 0.3, shadowExt: 26, gain: '#fff2d8' },
  office: { az: 160, el: 50, sky: '#f0e8d8', ground: '#6a5a46', hemi: 0.9, sun: '#fff0d0', sunI: 0.3, fog: '#2a2018', fogNear: 14, fogFar: 50, skyTop: '#18120c', skyHor: '#20160e', sat: 1.08, vig: 0.36, shadowExt: 12, gain: '#fff4e0' },
  ash: { az: 150, el: 40, sky: '#c9c4c0', ground: '#55504c', hemi: 0.95, sun: '#e0d4c8', sunI: 0.8, fog: '#8a8480', fogNear: 14, fogFar: 120, skyTop: '#5a5654', skyHor: '#9a9490', sat: 0.55, vig: 0.5, shadowExt: 26, gain: '#e8e2dc' },
  mallDim: { az: 160, el: 50, sky: '#b8c8e8', ground: '#4a4a58', hemi: 0.7, sun: '#cfdcff', sunI: 0.25, fog: '#141824', fogNear: 14, fogFar: 56, skyTop: '#0c1018', skyHor: '#161c2a', sat: 0.92, vig: 0.42, shadowExt: 16, gain: '#e8f0ff' },
  mallWarm: { az: 160, el: 50, sky: '#e8dcc8', ground: '#5a4a3a', hemi: 0.82, sun: '#ffd89a', sunI: 0.3, fog: '#1c1612', fogNear: 14, fogFar: 56, skyTop: '#120e0a', skyHor: '#1c140e', sat: 1.08, vig: 0.38, shadowExt: 16, gain: '#fff0dc' },
  mallGray: { az: 150, el: 55, sky: '#d8e4f2', ground: '#8a94a4', hemi: 1.0, sun: '#e8f0ff', sunI: 0.9, fog: '#b8c6d6', fogNear: 14, fogFar: 70, skyTop: '#9aa8ba', skyHor: '#c8d4e2', sat: 0.8, vig: 0.34, shadowExt: 20, gain: '#f4f8ff' },
  snowDay: { az: 150, el: 40, sky: '#dfe8f4', ground: '#d8e0ec', hemi: 1.35, sun: '#f0f4ff', sunI: 0.9, fog: '#c4d0de', fogNear: 18, fogFar: 85, skyTop: '#a8b6c8', skyHor: '#d2dce8', sat: 0.78, vig: 0.3, shadowExt: 24, gain: '#f6faff' },
  gold: { az: 160, el: 50, sky: '#ffe2a0', ground: '#7a5a38', hemi: 0.87, sun: '#fff0c0', sunI: 0.2, fog: '#2a1c10', fogNear: 20, fogFar: 80, skyTop: '#18100a', skyHor: '#22160c', sat: 1.18, vig: 0.38, shadowExt: 14, gain: '#fff4dc' },
};
const SETS = { A: 0, B: 100, C: 200, D: 300, E: 400, G: 500, F: 600, K: 700, L: 800, N: 900, J: 1000, R: 1100, H: 1200, O: 1300, atrio: 1400, entrada: 1500, exterior: 1600, supermercado: 1700, deportes: 1800, comida: 1900, jugueteria: 2000, musica: 2100, jardineria: 2200 };
// point light per set: [pos, intensity, colour]
const PL = {
  atrio: [[1400, DECK + 5.6, -2], 34, '#a8c0ff'], entrada: [[1500, DECK + 4, 0], 30, '#cfe0ff'], exterior: [[1600, DECK + 3, 6], 0, '#fff'], supermercado: [[1700, DECK + 3.4, -1], 30, '#d8e4ff'], deportes: [[1800, DECK + 3.4, -1], 30, '#ffd8a0'], comida: [[1900, DECK + 3.5, -1], 30, '#ffd0a0'], jugueteria: [[2000, DECK + 3.4, -1], 30, '#ffc8c0'], musica: [[2100, DECK + 3.4, -1], 30, '#ffd8a0'], jardineria: [[2200, DECK + 3.4, -1], 30, '#d0f0c0'],
  A: [[0, DECK + 3.2, -14], 20, '#ffb060'], B: [[100, DECK + 4.2, -3], 38, '#ffb868'], C: [[200, DECK + 3.0, -1], 24, '#ffb060'],
  D: [[300, DECK + 3, 6], 0, '#9db4ff'], E: [[400, DECK + 4, 0], 0, '#ffb060'], G: [[500, DECK + 3.2, -1], 22, '#ffa850'], K: [[700, DECK + 3.2, -1], 26, '#ffa050'], L: [[800, DECK + 3.6, -2], 30, '#ffc070'], N: [[900, DECK + 3, 6], 0, '#fff'], J: [[1000, DECK + 3, -1], 22, '#ffe0a0'], R: [[1100, DECK + 2.4, -1], 14, '#ffe6b0'], H: [[1200, DECK + 3, 6], 0, '#fff'], O: [[1300, DECK + 3, 6], 0, '#fff'], F: [[600, DECK + 2.4, -1], 16, '#9fb4ff'],
};


const DEFLIGHT = { atrio: 'mallDim', entrada: 'mallGray', exterior: 'snowDay', supermercado: 'mallDim', deportes: 'mallWarm', comida: 'mallWarm', jugueteria: 'mallWarm', musica: 'mallWarm', jardineria: 'mallDim', A: 'corridor', B: 'hall', C: 'chamber', D: 'night', E: 'dusk', G: 'bed', F: 'cell', K: 'chamber', L: 'hall', N: 'day', J: 'office', R: 'office', H: 'day', O: 'outback' };

// ---------- auto-direction from the script ----------
const NAMES = [['mateo', /\bMateo\b|\byo\b|\bme\b|\bmi\b|\bmis\b|\bconmigo\b/i], ['lia', /Lía|reponedora/i], ['beto', /Beto|repartidor/i], ['rosa', /Rosa/i], ['paco', /Paco|maniquí/i]];
const EXPR = [[/frío|tirit|nariz|congel|hielo/i, 'nervous'], [/hambre|golos|comida|galleta|pizza|chocolate|comer/i, 'lick'], [/miedo|ruido|oscur|silencio|callado|solo/i, 'nervous'], [/ganó|feliz|rescat|salv|gracias|cumple|fiesta|bailar|música|reímos|risa|gané/i, 'laugh'], [/chocó|tos|humo|dolor|mal/i, 'pained'], [/!|¡|de repente|sirena|motor|luz/i, 'shock'], [/spoiler|Paco/i, 'grin'], [/por fin|logr|libres|vivos|sol/i, 'smile']];
const WARM = new Set(['deportes', 'exterior', 'entrada']);
const SLOT = { mateo: 0, lia: 1, beto: 2, rosa: 3, paco: 4 };
const clampN = (x) => Math.max(0, Math.min(1, x));
const perPlaceIdx = {};
CH.beats.forEach((b, i) => {
  b.set = b.place; const txt = b.text;
  const mention = NAMES.filter(([, re]) => re.test(txt)).map(([n]) => n);
  const group = /éramos|todos|juntos|nosotros|nos |cuatro|equipo/i.test(txt);
  let who = group ? ['mateo', 'lia', 'beto', 'rosa', 'paco'] : ['mateo', ...mention.filter((n) => n !== 'mateo')];
  if (b.place === 'exterior') who = [];
  if (b.place === 'atrio' && !group && who.length === 1 && /maniquí|oscuridad/i.test(txt)) who = ['mateo', 'paco'];
  who = [...new Set(who)].sort((u, v) => SLOT[u] - SLOT[v]);
  let expr = 'neutral'; for (const [re, e] of EXPR) if (re.test(txt)) { expr = e; break; }
  const n = who.length, W = WARM.has(b.place) || b.day >= 25 ? 'W' : '';
  b.cast = who.map((w, k) => { const x = (k - (n - 1) / 2) * 1.9, z = -2.4 + (k % 2) * 0.6; const ex = w === 'paco' ? 'neutral' : (w === 'mateo' ? expr : (/ganó|feliz|gané|risa|reímos|bailar/i.test(txt) ? 'laugh' : 'smile')); return [w + (w === 'paco' ? '' : W), ex, w === 'mateo' && /señal|mira|mirando/i.test(txt) ? 'point' : 'hang', w === 'paco' ? 'cross' : 'hang', x, z, { talk: w === 'mateo' }]; });
  const k = perPlaceIdx[b.place] = (perPlaceIdx[b.place] ?? -1) + 1;
  b.cam = b.place === 'exterior' ? 'wide' : ['two', 'close', 'two', 'wide', 'close'][k % 5];
  if (b.cam === 'close' && n === 0) b.cam = 'wide';
  b.focus = 0; b.snow = b.place === 'exterior' || b.place === 'entrada' || (b.place === 'atrio' && b.day <= 2);
  b.tunnel = b.place === 'entrada' ? clampN((b.day - 12) / 9) : 0;
  if (i > 0 && CH.beats[i - 1].day !== b.day) b.flash = true;
});
export const SHOTS = CH.beats;
export const shotAt = (f) => CH.beats.find((b) => f >= b.a && f <= b.b) || CH.beats[CH.beats.length - 1];
export const lightFor = (S, f) => {
  const L = { ...LIGHTS[S.light || DEFLIGHT[S.set]] };
  if (f > TOTAL - 26) L.gain = hexLerp(L.gain || '#ffffff', '#000000', smooth(ramp(f, TOTAL - 26, TOTAL - 1)));
  return L;
};
const camKeys = (b) => {
  const x0 = SETS[b.set], c = b.cast.map((e) => [x0 + e[4], e[5]]);
  const cx = c.length ? c.reduce((s, p) => s + p[0], 0) / c.length : x0, cz = c.length ? c.reduce((s, p) => s + p[1], 0) / c.length : -3;
  const t = b.cam || 'two';
  if (t === 'close' && c.length) { const [tx, tz] = c[b.focus || 0]; return { look: [tx, DECK + 1.75, tz], p0: [tx + 0.1, DECK + 1.85, tz + 3.0], p1: [tx, DECK + 1.8, tz + 2.2], f0: 32, f1: 26, ci: 8 }; }
  if (t === 'prop') { const [tx, ty, tz] = b.prop; return { look: [x0 + tx, DECK + ty, tz], p0: [x0 + tx + 0.5, DECK + ty + 0.7, tz + 3.0], p1: [x0 + tx + 0.2, DECK + ty + 0.5, tz + 1.8], f0: 40, f1: 32, ci: 10 }; }
  if (t === 'up') { const tz = b.tz ?? -22; return { look: [x0 + (b.tx ?? 0), DECK + (b.ty ?? 13), tz], p0: [x0, DECK + 1.2, tz + 40], p1: [x0, DECK + 2.0, tz + 36], f0: 46, f1: 42, ci: 3 }; }
  if (t === 'wide' || !c.length) return { look: [x0, DECK + 1.4, cz], p0: [x0, DECK + 2.4, cz + 8.5], p1: [x0, DECK + 2.0, cz + 7.0], f0: 50, f1: 46, ci: 5 };
  return { look: [cx, DECK + 1.5, cz], p0: [cx - 0.2, DECK + 1.7, cz + 5.4], p1: [cx + 0.2, DECK + 1.7, cz + 4.3], f0: 46, f1: 42, ci: 7 };
};
export const camAt = (f) => {
  const b = shotAt(f), k = camKeys(b), t = smooth((f - b.a) / Math.max(1, b.b - b.a));
  return { pos: lerp3(k.p0, k.p1, t), look: k.look, fov: lerp(k.f0, k.f1, t), roll: b.cam === 'prop' ? lerp(2, -2, t) : 0, flash: b.flash ? Math.max(0, 1 - (f - b.a) / 9) : 0, shadowAt: k.look };
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const dofAt = (f) => { const b = shotAt(f), C = camAt(f), k = camKeys(b); return { focus: dist(C.pos, k.look), cinf: k.ci, near: 1 }; };
export const worldAt = (f) => {
  const b = shotAt(f), p = PL[b.set];
  return { snow: !!b.snow, tunnel: b.tunnel || 0, rain: !!b.rain, crownStool: !!b.crownStool, axe: !!b.axe, banquet: !!b.banquet, ruins: !!b.ruins, truck: b.set === 'O', helmet: null, pl: p[0].slice(), plI: p[1], plC: p[2] };
};
const blinkAt = (f, seed) => { const per = 38 + (seed * 17) % 31, ph = (f + seed * 13) % per; return ph < 2 ? 0.5 : ph < 4 ? 1 : 0; };
const R = (T, who, o, pos, extra = {}) => ({ key: who + JSON.stringify(o), draw: (p) => T.romanFront(p, who, o), x: pos[0], y: pos[1], z: pos[2], ...extra });
export const actorsAt = (f, T) => {
  const b = shotAt(f), x0 = SETS[b.set], out = [];
  const tint = (b.light || DEFLIGHT[b.set]) === 'dusk' ? '#ffd8c0' : (b.light || DEFLIGHT[b.set]) === 'night' ? '#cdd8ff' : '#ffffff';
  const sorted = b.cast.map((e, i) => [e, i]).sort((u, v) => u[0][5] - v[0][5]);
  sorted.forEach(([e, i], k) => {
    const [who, expr, L, R_, x, z, o = {}] = e, seed = 5 + (i * 7 + who.length * 3) % 40;
    const sp = (f - b.a);
    const talk = o.talk ? q(Math.abs(Math.sin(f * 0.5)) * 0.012, 3) : 0;
    const op = { seed, expr, L, R: R_, blink: blinkAt(f, seed), look: o.look ?? q(Math.sin(f * 0.04 + i) * 0.5, 1), bob: q(Math.round((0.004 * Math.sin(f * 0.1 + seed) + talk) / 0.002) * 0.002, 3), headTilt: q(Math.round(1.4 * Math.sin(f * 0.07 + seed) * 2) / 2, 1), facing: o.facing ?? 0, tilt: o.tilt ?? 0 };
    if (o.wave) op.wv = q(f * 0.4, 1);
    if (who.startsWith('emu')) {
      const ep = { seed, expr, look: op.look, blink: op.blink, step: o.run ? q((f * 0.045 + seed) % 1, 2) : 0, sway: q(f * 0.12 + seed, 1), facing: 0 };
      const rx_ = o.run ? q(Math.sin((f - b.a) * 0.06 + seed) * (o.run), 2) : 0;
      out.push({ key: 'emu' + JSON.stringify(ep), draw: (pp) => T.emuFront(pp, ep), x: x0 + x + rx_, y: DECK + (o.y || 0), z, s: o.s || 0.95, flip: !!o.flip, order: 2 + k, tint, alpha: o.alpha });
      return;
    }
    out.push(R(T, who, op, [x0 + x, DECK + (o.y || 0), z], { order: 2 + k, tint, alpha: o.alpha }));
  });
  return out;
};
export const fxAt = (f, T) => [];
