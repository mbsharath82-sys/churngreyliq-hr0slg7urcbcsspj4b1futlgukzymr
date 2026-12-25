/* Churnaut: the stage. One fixed canvas, one glass link, ten scenes.
   Units: 1 world unit = 1 CSS pixel at z = 0, so 3D and DOM share a ruler. */
(function () {
'use strict';
const CH = window.CH, { clamp, mix, ss, ease, M4, Spring, damp, shapes, art, S, st } = CH, root = document.documentElement;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
if (CH.calm) { CH.flat(); return; }
let X, gl; try { X = new CH.GLX($('#gl')); gl = X.gl; } catch (e) { CH.flat(); return; }

/* ---------- programs ---------- */
const P = {
  bg: X.prog(S.fsv, S.bg, 'bg'), text: X.prog(S.quadv, S.text, 'text'), page: X.prog(S.quadv, S.page, 'page'), field: X.prog(S.fieldv, S.field, 'field'),
  cards: X.prog(S.cardsv, S.cards, 'cards'), disc: X.prog(S.quadv, S.disc, 'disc'), reveal: X.prog(S.fsv, S.reveal, 'reveal'), tube: X.prog(S.tubev, S.tube, 'tube'),
  caustic: X.prog(S.fsv, S.caustic, 'caustic'), tubesh: X.prog(S.tubeshv, S.tubesh, 'tubesh'), down: X.prog(S.fsv, S.down, 'down'), up: X.prog(S.fsv, S.up, 'up'), copy: X.prog(S.fsv, S.copy, 'copy'), ui: X.prog(S.uiv, S.ui, 'ui'),
};
root.classList.remove('flat'); root.classList.add('gl'); if (!location.hash) root.classList.add('first');

/* ---------- scenes: pinned length (in screens), ground, how the next world arrives ---------- */
const SC = [
  { id: 'top', L: 1.15, G: 1, a: 0, in: -9, out: 0.34, next: 'mix' },
  { id: 'problem', L: 2.1, G: 1, a: 0.95, in: 0.3, out: 0.75, next: 'link' },
  { id: 'how', L: 5.7, G: 0, a: 0.95, in: 0.12, out: 0.4, next: 'flood' },
  { id: 'channels', L: 4.75, G: 1, a: 0.75, in: 0.2, out: 0.26, next: 'iris' },
  { id: 'compare', L: 1.75, G: 0, a: 0.9, in: 0.2, out: 0.3, next: 'mix' },
  { id: 'scout', L: 1.7, G: 0, a: 0.85, in: 0.2, out: 0.3, next: 'iris' },
  { id: 'setup', L: 1.8, G: 1, a: 0.85, in: 0.22, out: 0.3, next: 'mix' },
  { id: 'pricing', L: 1.8, G: 1, a: 0.9, in: 0.2, out: 0.3, next: 'flood' },
  { id: 'faq', L: 1.6, G: 0, a: 0.8, in: 0.22, out: 0.42, next: 'link' },
  { id: 'book', L: 0.9, G: 1, a: 0.9, in: 0.1, out: -9, next: null },
];
let acc = 0; SC.forEach((s, i) => { s.i = i; s.s = acc; acc += s.L; s.el = document.getElementById(s.id); s.stage = s.el.querySelector('.stage'); s.heads = []; });
const END = acc, BEATS = [0.95, 2.15, 3.55, 4.95], CHAN0 = 0.75, CHSTEP = 0.85;
const beatsEl = $$('.beat'), byId = id => SC.find(s => s.id === id);

/* ---------- state ---------- */
let W = 0, H = 0, VH = 0, D = 0, dpr = 1, mobile = false, T = 0, VP, VV, PP, quality = 1;
const R = {}, tx = {}, C = {}; let rt = null, keys = [];
const ptr = { x: 0, y: 0, nx: 0, ny: 0, sx: 0, sy: 0, on: false, mouse: false, down: false };
let g = 0, gv = 0, energy = 0, cut = null, raw = 0, lastY = -1;
const glass = new CH.Glass(); glass.scan();

const ratio = () => Math.min(devicePixelRatio || 1, mobile ? 1.75 : 2, Math.sqrt(4.1e6 / (W * H))) * quality;

/* ---------- render targets ---------- */
function targets() {
  if (rt) Object.values(rt).forEach(t => X.free(t));
  const w = X.canvas.width, h = X.canvas.height, d = k => [Math.max(2, w >> k), Math.max(2, h >> k)];
  rt = { ms: X.msaa(w, h, mobile ? 2 : 4), W: X.target(w, h), B: X.target(w, h), A: X.target(w, h), S: X.target(w, h), C: X.target(w, h), ca: X.target(...d(3)), d1: X.target(...d(1)), d2: X.target(...d(2)), d3: X.target(...d(3)), d4: X.target(...d(4)), d5: X.target(...d(5)), sm: X.target(...d(1)), u3: X.target(...d(3)), md: X.target(...d(2)), sh: X.target2(...d(2)), sh2: X.target2(...d(3)), sh3: X.target2(...d(4)), sh4: X.target2(...d(2)) };
  gl.bindFramebuffer(gl.FRAMEBUFFER, rt.d5.fbo); gl.clearColor(0.8, 0.8, 0.8, 1); gl.clear(gl.COLOR_BUFFER_BIT);
}
const cvsFree = k => { if (tx[k]) gl.deleteTexture(tx[k].tex || tx[k]); };
function putWord(k, str, px, o) { cvsFree(k); const w = art.word(str, px, o); tx[k] = { tex: X.fromCanvas(w.c), w: w.w, h: w.h, px }; }

/* ---------- display type: rasterised at device size so the glass can bend it ---------- */
function rasterHead(h, v) {
  const el = h.el, cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight), ls = parseFloat(cs.letterSpacing) || 0, lines = CH.lines(el, v), bh = fs * 1.34;
  const m = art.cv(2, 2).getContext('2d'); m.font = `660 ${fs}px ${art.DF}`; const maxW = h.max, ws = lines.map(l => art.widthOf(m, l, ls)); const w = Math.max(...ws.map(x => Math.min(x, maxW))) + fs * 0.12;
  const k = Math.min(dpr * 1.15, 4000 / w), c = art.cv(w * k, bh * lines.length * k), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
  const f = x; f.font = m.font; const mt = f.measureText('H'), asc = mt.fontBoundingBoxAscent || fs * 0.95, dsc = mt.fontBoundingBoxDescent || fs * 0.25;
  lines.forEach((l, i) => { const s = Math.min(1, maxW / ws[i]); x.setTransform(k * s, 0, 0, k, 0, k * (i * bh)); f.font = m.font; art.line(x, l, fs * 0.04 / s, fs * 1.02, ls); });
  if (h.tex[v]) gl.deleteTexture(h.tex[v]); h.tex[v] = X.fromCanvas(c); h.n[v] = lines.length; h.w[v] = w; h.fs = fs; h.lh = lh; h.bh = bh; h.base = (lh - (asc + dsc)) / 2 + asc - fs * 1.02;
}
function heads(only) {
  SC.forEach(s => { if (!s.heads.length) s.heads = [...s.stage.querySelectorAll('[data-gl]')].map(el => ({ el, tex: [], n: [], w: [], a: new Spring(0, 34, 11), beat: el.closest('.beat') })); s.heads.forEach(h => { const r = rel(h.el); h.r = r; h.max = Math.max(120, (h.beat && !mobile ? W * 0.5 : W) - r.x * (h.beat && !mobile ? 1 : 2)); rasterHead(h, 0); rasterHead(h, 1); }); });
}
const rel = el => { const a = el.getBoundingClientRect(), s = el.closest('[data-stage]').getBoundingClientRect(); return { x: a.left - s.left, y: a.top - s.top, w: a.width, h: a.height }; };
const ctr = r => ({ x: r.x + r.w / 2 - W / 2, y: H / 2 - (r.y + r.h / 2), w: r.w, h: r.h });

function words() {
  putWord('url1', 'yoursite.com/', 200); putWord('url2', '?c=7Kq9vR', 200);
  ['Email', 'LinkedIn', 'PDF decks', 'Newsletters', 'SMS'].forEach((w, i) => putWord('ch' + i, w, mobile ? 420 : 640, { max: 3600 }));
  ['HubSpot', 'Salesforce', 'Outreach', 'Pipedrive', 'Zoho', 'Webhooks'].forEach((w, i) => putWord('dr' + i, w, 260));
}
function personal() {
  putWord('nm', st.view ? 'Hello' : st.who.n, 300); putWord('hi', st.view ? 'No token' : 'This page is for', 100, { font: art.BF, weight: 500, ls: -0.01 }); putWord('nq', st.view ? 'stranger' : `at ${st.who.c}`, 100, { font: art.BF, weight: 500, ls: -0.01 });
  [`${st.who.n}, VP Sales`, st.who.c, 'Evaluating now'].forEach((s, i) => putWord('mq' + i, s, 300, { max: 3000 }));
  ['pg', 'you', 'base'].forEach(k => { if (k !== 'you' && tx[k]) return; cvsFree(k); tx[k] = X.fromCanvas(art.page(st.who, k === 'pg' ? 'any' : k)); });
  if (!tx.cb) tx.cb = X.fromCanvas(art.cardsBlank()); cvsFree('ch'); tx.ch = X.fromCanvas(art.cardHit(st.who));
}
function num() { putWord('num', String(st.score), 420, { ls: -0.05 }); }

/* ---------- layout ---------- */
function layout() {
  W = innerWidth; const lv = $('#gl').clientHeight || innerHeight; H = lv; VH = innerHeight; mobile = W < 760; D = 1.25 * Math.max(H, W * 0.62);
  dpr = ratio(); X.canvas.width = Math.round(W * dpr); X.canvas.height = Math.round(H * dpr);
  root.style.setProperty('--vh', VH + 'px'); root.style.setProperty('--u', (mobile ? Math.min(W / 70, VH / 105) : Math.min(W / 100, VH / 62.5)) + 'px');
  SC.forEach(s => { s.el.style.height = (s.L + 1) * VH + 'px'; s.el.style.marginTop = s.i ? -VH + 'px' : 0; });
  CH.paint(); targets(); heads();
  ['ph-url', 'ph-card', 'ph-page', 'ph-alert', 'ph-icon', 'ph-ring', 'ph-drum', 'ph-qm'].forEach(id => (R[id] = ctr(rel(document.getElementById(id)))));
  const n = D * 0.04, f = D * 14; PP = new Float32Array([2 * D / W, 0, 0, 0, 0, 2 * D / H, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
  { const p = $$('.pane .glass'); R.pane3 = ctr(rel(p[2])); R.panes = { gy: R.pane3.y, gh: R.pane3.h }; R.rows = p.map(e => { const c = ctr(rel(e)); return { gy: c.y, gh: c.h }; }); const b = R['ph-drum'], z = ctr(rel($('.drum .bar'))); R.bar = z; }
  curves(); glass.scan(); CH.thumbs(); lastY = -1;
}

/* ---------- the link's journey ---------- */
let LK, gapY = 0;
function curves() {
  let u = Math.min(H, W * 0.9); gapY = 0;
  if (mobile) { /* the hero link fills whatever room is left between headline and copy */ const a = rel($('#top h1')), b = rel($('#top .lead')), gap = b.y - a.y - a.h; u = Math.min(H, W, Math.max(W * 0.5, gap * 1.6)); gapY = H / 2 - (a.y + a.h + gap / 2); }
  LK = { w: u * 0.165, h: u * 0.31, r: u * 0.058 };
  C.link = shapes.stadium(LK.w, LK.h); C.gate = shapes.stadium(H * 0.2, H * 0.36);
  C.cursor = shapes.cursor(u * 0.21);
  const a = R['ph-url']; C.url = shapes.stadium(a.w / 2, a.h / 2);
  const b = R['ph-card']; C.card = shapes.rr(b.w / 2 + 16, b.h / 2 + 16, 46);
  const p = R['ph-page']; C.ring3 = shapes.stadium(p.w / 2 + (mobile ? 36 : 74), mobile ? 84 : 150);
  const l = R['ph-alert'], pad = mobile ? 26 : 52; C.bubble = shapesBubble(l.w / 2 + pad, l.h / 2 + pad);
  const s = R['ph-icon'].w / 2; C.mail = shapes.envelope(s * 1.04); C.msg = shapes.bubble(s * 0.98); C.pdf = shapes.doc(s); C.news = shapes.lines(s); C.sms = shapes.phone(s * 0.95);
  C.dot = shapes.circle(LK.r * 0.34); C.big = shapes.circle(R['ph-ring'].w / 2); C.q = shapes.question(R['ph-qm'].h * 0.62);
  C.halo = shapes.stadium(R.bar.w / 2, R.bar.h / 2); C.pane = shapes.rr(R.pane3.w / 2 + (mobile ? 5 : 12), R.pane3.h / 2 + (mobile ? 5 : 12), mobile ? 37 : 54); C.plan = C.card;
  curveKeys();
}
function shapesBubble(w, h) { const t = Math.min(w, h) * 0.32; const c = shapes.bubble(1); return (function () { const pts = []; return CH.bubbleBox ? CH.bubbleBox(w, h, t) : c; })(); }
function curveKeys() {
  const f = id => { const r = R[id]; return { x: r.x, y: r.y }; }, m = mobile, r0 = LK.r;
  const b = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, r: r0, bz: -190, sh: 1, liq: 0.075, px: 1, tk: 1, fol: 0, core: 0.34 };
  const k = (sec, t, o) => ({ g: byId(sec).s + t, ...b, ...o }), pg = f('ph-page'), u = Math.min(W, H);
  const hero = m ? { x: W * 0.185, y: gapY, z: 20 } : { x: W * 0.294, y: -H * 0.004, z: 50 };
  heroAt = { x: hero.x * 1.05 - (m ? W * 0.045 : 0), y: hero.y * 1.05 - LK.h * 0.12, dx: 0, dy: 0 };
  const cr = { rx: 0.26, ry: m ? -0.32 : -0.5 }, ry0 = R['ph-page'].h;
  const scanY = v => { const y = (0.5 - v) * ry0 * 1.12; return { x: pg.x + Math.sin(cr.ry) * Math.sin(cr.rx) * y * 0, y: pg.y + Math.cos(cr.rx) * y, z: Math.sin(cr.rx) * y }; };
  keys = [
    k('top', 0, { c: 'link', ...hero, rx: 0.12, ry: -0.42, rz: m ? -0.98 : -0.5, fol: 1 }),
    k('top', 0.3, { c: 'link', ...hero, rx: 0.12, ry: -0.42, rz: m ? -0.98 : -0.5, fol: 0.6 }),
    k('problem', 0.35, { c: 'cursor', x: W * (m ? 0.2 : 0.24), y: H * (m ? 0.02 : 0.14), z: 120, rx: -0.25, ry: -0.35, rz: 0.12, r: r0 * 0.62, bz: -420, sh: 0 }),
    k('problem', 0.8, { c: 'cursor', x: W * (m ? 0.1 : 0.12), y: H * (m ? -0.10 : -0.02), z: 40, rx: -0.45, ry: -0.2, rz: 0.05, r: r0 * 0.62, bz: -420, sh: 0 }),
    k('problem', 0.95, { c: 'cursor', x: W * (m ? 0.06 : 0.09), y: H * (m ? -0.15 : -0.07), z: -60, rx: -0.6, ry: -0.15, rz: 0.02, r: r0 * 0.58, bz: -420, sh: 0 }),
    k('problem', 1.42, { c: 'gate', x: 0, y: -H * 0.03, z: -900, rx: 0, ry: -0.5, rz: 0, r: r0 * 1.05, bz: -1500, sh: 0 }),
    k('problem', 1.75, { c: 'gate', x: 0, y: 0, z: -220, rx: 0, ry: -0.18, rz: 0, r: r0 * 1.05, bz: -700, sh: 0, px: 0.5 }),
    k('how', 0.02, { c: 'gate', x: 0, y: 0, z: D * 0.86, rx: 0, ry: 0, rz: 0.1, r: r0 * 1.05, bz: -700, sh: 0, px: 0 }),
    k('how', 0.03, { cut: 1, c: 'url', ...f('ph-url'), x: -W * 1.2, z: 0, rx: 0, ry: 0.9, rz: 0, r: r0 * 0.66 }),
    k('how', 0.62, { c: 'url', ...f('ph-url'), r: r0 * 0.66, ry: 0.05, px: 0.5 }),
    k('how', 1.25, { c: 'url', ...f('ph-url'), r: r0 * 0.66, ry: -0.05, px: 0.5 }),
    k('how', 1.85, { c: 'card', ...f('ph-card'), r: r0 * 0.5, px: 0.55, z: 20 }),
    k('how', 2.5, { c: 'card', ...f('ph-card'), r: r0 * 0.5, px: 0.55, z: 20 }),
    k('how', 3.0, { c: 'ring3', ...scanY(0.0), rx: cr.rx + 1.5708, ry: cr.ry, r: r0 * 0.46, bz: -160, px: 0.3, scan: 0 }),
    k('how', 3.95, { c: 'ring3', ...scanY(0.98), rx: cr.rx + 1.5708, ry: cr.ry, r: r0 * 0.46, bz: -160, px: 0.3, scan: 1 }),
    k('how', 4.6, { c: 'bubble', ...f('ph-alert'), r: r0 * 0.56, px: 0.6 }),
    k('how', 5.35, { c: 'bubble', ...f('ph-alert'), r: r0 * 0.56, px: 0.6 }),
  ];
  ['mail', 'msg', 'pdf', 'news', 'sms'].forEach((c, i) => {
    const o = { c, ...f('ph-icon'), r: r0 * (c === 'news' ? 0.62 : 0.8), rz: [-0.1, 0.08, -0.12, 0.1, -0.16][i], ry: [-0.45, 0.4, -0.5, 0.42, -0.4][i], rx: [0.2, -0.12, 0.12, 0.28, 0.1][i], bz: -240, sh: 0.9, px: 1.4 };
    keys.push(k('channels', CHAN0 + i * CHSTEP - 0.24, o), k('channels', CHAN0 + i * CHSTEP + 0.26, { ...o, ry: o.ry * 0.55, rz: o.rz * 0.4 }));
  });
  keys.push(
    k('compare', 0.42, { c: 'pane', ...f('pane3'), z: 0, r: r0 * 0.34, px: 0.12, sh: 0.4, bz: -60 }),
    k('compare', 1.5, { c: 'pane', ...f('pane3'), z: 0, r: r0 * 0.34, px: 0.12, sh: 0.4, bz: -60 }),
    k('scout', 0.4, { c: 'big', ...f('ph-ring'), r: r0 * 0.72, px: 0.8, bz: -80 }),
    k('scout', 1.42, { c: 'big', ...f('ph-ring'), r: r0 * 0.72, px: 0.8, bz: -80 }),
    k('setup', 0.45, { c: 'halo', ...f('bar'), z: 40, r: r0 * 0.62, bz: -120, px: 0.5, sh: 1 }),
    k('setup', 1.45, { c: 'halo', ...f('bar'), z: 40, r: r0 * 0.62, bz: -120, px: 0.5, sh: 1 }),
    k('pricing', 0.5, { c: 'plan', dyn: 1, z: 0, r: m ? 11 : 15, px: 0, bz: -60, liq: 0.16, sh: 1 }),
    k('pricing', 1.5, { c: 'plan', dyn: 1, z: 0, r: m ? 11 : 15, px: 0, bz: -60, liq: 0.16, sh: 1 }),
    k('faq', 0.4, { c: 'q', ...f('ph-qm'), r: r0 * 0.86, ry: -0.35, rx: 0.1, px: 1.3 }),
    k('faq', 1.12, { c: 'q', ...f('ph-qm'), r: r0 * 0.86, ry: 0.35, rx: 0.05, px: 1.3 }),
    k('faq', 1.34, { c: 'gate', x: 0, y: 0, z: -500, rx: 0, ry: 0.5, rz: 0.2, r: r0 * 1.05, bz: -900, sh: 0, px: 0.5 }),
    k('book', 0.12, { c: 'gate', x: 0, y: 0, z: D * 0.86, rx: 0, ry: 0, rz: 0, r: r0 * 1.05, bz: -900, sh: 0, px: 0 }),
    k('book', 0.13, { cut: 1, c: 'link', x: W * 0.8, y: H * 0.5, z: 0, rx: 0.4, ry: -1.6, rz: 0.4, fol: 0 }),
    k('book', 0.75, { c: 'link', x: W * (m ? 0.2 : 0.26), y: H * (m ? -0.14 : -0.13), z: 60, rx: 0.12, ry: -0.42, rz: -0.72, fol: 0.6 }),
  );
}
CH.bubbleBox = (w, h, t) => { /* speech bubble sized to a DOM box */
  const pts = [[-w, h], [w, h], [w, -h], [-w * 0.35, -h], [-w * 0.72, -h - t], [-w * 0.68, -h], [-w, -h]]; return CH.poly(pts, Math.min(56, h * 0.5)); };

const plan = { x: new Spring(0, 120, 17), y: new Spring(0, 120, 17), w: new Spring(200, 110, 14), h: new Spring(200, 110, 14) }, planEl = $$('.plan');
function planFrame(dt) {
  const r = ctr(rel(planEl[st.plan])), pad = mobile ? 9 : 17; plan.x.t = r.x; plan.y.t = r.y; plan.w.t = r.w / 2 + pad; plan.h.t = r.h / 2 + pad; if (!plan.ok) { for (const k of 'xywh') plan[k].snap(plan[k].t); plan.ok = 1; }
  for (const k of 'xywh') plan[k].step(dt); C.plan = shapes.rr(plan.w.v, plan.h.v, 46 + pad); keys.forEach(k => { if (k.dyn) { k.x = plan.x.v; k.y = plan.y.v; } });
}

/* tube instance: interpolates curve, pose and thickness between keys */
const N = CH.N; const main = { cur: new Float32Array(N * 4), tex: X.curveTex(N), u: 0 }, chainTex = X.curveTex(N);
let from = null, shown = false;
function pose(gx) {
  let i = 0; while (i < keys.length - 1 && keys[i + 1].g <= gx) i++; const a = keys[i], b = keys[i + 1] || a; let t = b === a || b.cut ? 0 : clamp((gx - a.g) / (b.g - a.g));
  const e = a.scan !== undefined && b.scan !== undefined ? t : ease.io(t), o = {}; for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz', 'r', 'bz', 'sh', 'liq', 'px', 'tk', 'fol', 'core']) o[k] = mix(a[k], b[k], a.c === 'gate' && b.c === 'gate' && k === 'z' ? ease.in(t) * 0.55 + t * 0.45 : e);
  const A = C[a.c], B = C[b.c], out = main.cur, tw = a.c === b.c ? 0 : Math.sin(Math.PI * t);
  for (let j = 0; j < N; j++) { const q = j * 4, w = Math.PI * 2 * j / N; out[q] = mix(A[q], B[q], e); out[q + 1] = mix(A[q + 1], B[q + 1], e); out[q + 2] = mix(A[q + 2], B[q + 2], e) + tw * LK.h * 0.34 * Math.sin(w * 2 + 1); out[q + 3] = 1 + tw * 0.12 * Math.sin(w * 3); }
  o.scan = a.scan !== undefined && b.scan !== undefined ? t : a.scan !== undefined && a.scan === 1 ? 1 : 0; return o;
}

/* ---------- worlds ---------- */
const mvp = m => M4.mul(VP, m), inkOf = G => mix(0.965, 0.045, G), blendOn = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); };
const FULL = [0, 0, 1, 1];
function quadText(t, m, x, y, w, h, uv, o) { X.use(P.text).set({ uMVP: mvp(m), uQ: [x, y, w, h], uUV: uv || FULL, uTex: t.tex || t, uSh: rt.sh4, uInk: o.ink, uA: o.a, uShA: o.sh ?? 0, uFx: o.fx || 0, uFy: o.fy || 0 }); X.draw(X.unitQuad); }
function drawHead(h, v, G) {
  const a = clamp(h.a.v, 0, 1.2); if (CH.still || a < 0.01 || !h.tex[v]) return; const n = h.n[v], r = h.r, ink = inkOf(G);
  for (let i = 0; i < n; i++) {
    const t = clamp(a * (1 + 0.22 * (n - 1)) - i * 0.22), e = ease.out(t); if (t <= 0) continue; const y = H / 2 - (r.y + i * h.lh + h.base + h.bh), x = r.x - h.fs * 0.04 - W / 2;
    const m = M4.trs(0, y - (1 - e) * h.lh * 0.7, -(1 - e) * 240, -(1 - e) * 1.1, 0, 0);
    quadText(h.tex[v], m, x, 0, h.w[v], h.bh, [0, 1 - (i + 1) / n, 1, 1 - i / n], { ink, a: ss(0, 0.6, t), sh: tubeSh });
  }
}
let ltx = 0, lty = 0, follow = 0, tubeSh = 0, heroAt = { x: 0, y: 0 };
const draws = {
  top(t, G, v, a, lens) { /* what waits on the other side of the link */
    if (!lens) return; const k = ss(1, 0.4, t), x = heroAt.x + heroAt.dx, y = heroAt.y + heroAt.dy, s = LK.w * (mobile ? 1.5 : 1.34), ink = inkOf(G), nm = tx.nm, q = tx.nq; if (!nm || k < 0.01) return; const w = Math.min(s, nm.w * 0.62), h = w * nm.h / nm.w, w2 = Math.min(s * 0.94, q.w * s / 900), h2 = w2 * q.h / q.w;
    const m = M4.trs(0, 0, -20); quadText(tx.hi, m, x - s * (mobile ? 0.36 : 0.5), y + h * 0.28 + 4, tx.hi.w * s / 900, tx.hi.h * s / 900, null, { ink, a: k * 0.7 }); quadText(nm, m, x - s * 0.5 - 6, y - h * 0.5, w, h, null, { ink, a: k }); quadText(q, m, x - s * 0.5, y - h * 0.44 - h2, w2, h2, null, { ink, a: k * 0.7 });
  },
  problem(t, G, v, a) {
    const k = clamp(a * 2.2) * ss(-0.5, -0.02, t); if (k < 0.01) return; gl.enable(gl.DEPTH_TEST); const pw = mobile ? 200 : 300, tap = ss(0.95, 1.0, t) * (1 - ss(1.0, 1.6, t));
    X.use(P.field).set({ uVP: VP, uM: M4.trs(0, -H * mix(0.56, 0.40, ss(-0.5, 0.6, t)), mix(300, 0, ss(-0.4, 0.8, t)), mix(-1.34, -1.13, ss(-0.5, 0.7, t)) + ptr.sy * 0.03, 0, ptr.sx * 0.05), uGrid: [mobile ? 9 : 17, 24], uGap: [pw * 1.2, pw * 1.52], uSz: [pw, pw * 1.31], uT: T, uAmp: mobile ? 50 : 78, uPick: -1, uTap: [W * 0.1, H * 0.62, tap], uTex: tx.pg, uTexB: tx.you, uFog: [D * 1.5, D * 5.2], uG: G, uA: k });
    X.draw(X.unitQuad, (mobile ? 9 : 17) * 24); gl.disable(gl.DEPTH_TEST);
  },
  how(t, G, v) {
    const ink = inkOf(G), a1 = ss(0.25, 0.6, t) * (1 - ss(1.22, 1.4, t)), a2 = t > 1.32 && t < 2.98 ? 1 : 0, a3 = t > 2.45 && t < 4.5 ? 1 : 0, up = (a, b, c, d) => -(1 - ease.out(clamp((t - a) / (b - a)))) * H * 1.15 + ease.in(clamp((t - c) / (d - c))) * H * 1.25;
    if (a1 > 0.01) {
      if (mobile) { const r = R['ph-url'], u1 = tx.url1, u2 = tx.url2, mw = r.w * 0.62, s1 = mw / u1.w, s2 = mw * 0.9 / u2.w, dk = ease.out(ss(0.5, 1.02, t)); quadText(u1, M4.trs(0, 0, -30), r.x - mw / 2, r.y + (1 - dk) * -u1.h * s1 * 0.4, u1.w * s1, u1.h * s1, null, { ink, a: a1 * 0.62 }); quadText(u2, M4.trs((1 - dk) * W * 0.8, 0, -30, 0, (1 - dk) * -0.9, 0), r.x - mw / 2, r.y - u2.h * s2 * 0.95, u2.w * s2, u2.h * s2, null, { ink, a: a1 * ss(0.5, 0.75, t) }); }
      else { const r = R['ph-url'], u1 = tx.url1, u2 = tx.url2, inn = r.w - r.h * 0.9, s = Math.min(inn / (u1.w + u2.w * 0.98), r.h * 0.62 / u1.h), tot = (u1.w + u2.w * 0.98) * s, x0 = r.x - tot / 2, dock = ease.out(ss(0.5, 1.02, t)), y = r.y - u1.h * s * 0.47;
      quadText(u1, M4.trs(0, 0, -60), x0 + (1 - dock) * u2.w * s * 0.5, y, u1.w * s, u1.h * s, null, { ink, a: a1 * 0.62 });
      quadText(u2, M4.trs((1 - dock) * W * 0.5, 0, -60 + (1 - dock) * 300, 0, (1 - dock) * -0.9, 0), x0 + u1.w * s * 0.98, y, u2.w * s, u2.h * s, null, { ink, a: a1 * ss(0.5, 0.75, t) }); }
    }
    if (a2 > 0.01) {
      gl.enable(gl.DEPTH_TEST); const r = R['ph-card'], n = 34, pick = 19, dy = up(1.32, 1.8, 2.5, 2.98), s = mix(0, pick, ease.io(ss(1.4, 2.12, t)));
      X.use(P.cards).set({ uVP: VP, uM: M4.trs(r.x, r.y + dy, 0, dy / H * -0.5, 0, 0), uSz: [r.w, r.h], uS: s, uCount: n, uSpread: r.h * 0.42, uTex: tx.cb, uTexB: tx.ch, uPick: pick, uG: G, uA: a2 }); X.draw(X.unitQuad, n); gl.disable(gl.DEPTH_TEST);
    }
    if (a3 > 0.01) {
      gl.enable(gl.DEPTH_TEST); const r = R['ph-page'], dy = up(2.45, 2.98, 3.95, 4.5), tw = dy / H, rx = 0.26 + tw * -0.4, ry = (mobile ? -0.32 : -0.5) + tw * 0.6, sc = pscan, pw = r.w, ph = r.h, ex = ss(2.75, 3.15, t) * (1 - ss(4.0, 4.4, t) * 0.8), M = z => M4.mul(M4.trs(r.x, r.y + dy, 0, rx, ry, 0), M4.trs(0, 0, z));
      const sV = 1 - (sc * 1.12 - 0.06), lit = mix(0.9, 1, G);
      X.use(P.page).set({ uMVP: mvp(M4.mul(M(-60), M4.trs(0, 0, 0))), uQ: [-pw / 2 - 40, -ph / 2 - 70, pw + 80, ph + 100], uUV: FULL, uSz: [pw + 80, ph + 100], uRad: 60, uSoft: 90, uA: a3 * mix(0.75, 0.35, G), uTex: tx.base, uTexB: tx.base }); gl.depthMask(false); X.draw(X.unitQuad); gl.depthMask(true);
      const quad = (x, y, w, h, z, rad, A, B, uv) => { X.use(P.page).set({ uMVP: mvp(M(z)), uQ: [x, y, w, h], uUV: uv, uSz: [w, h], uRad: rad, uSoft: 0, uA: a3, uTex: A, uTexB: B, uScan: sV, uLit: lit, uDim: 0.86, uEdge: 1 }); X.draw(X.unitQuad); };
      quad(-pw / 2, -ph / 2, pw, ph, 0, 26, tx.base, tx.base, FULL); const k = pw / art.PAGE.w;
      art.PAGE.parts.forEach((p, i) => { const z = 10 + ex * [120, 175, 70, 105][i] * (mobile ? 0.45 : 0.85), uv = [p.x / art.PAGE.w, 1 - (p.y + p.h) / art.PAGE.h, (p.x + p.w) / art.PAGE.w, 1 - p.y / art.PAGE.h]; quad(-pw / 2 + p.x * k, ph / 2 - (p.y + p.h) * k, p.w * k, p.h * k, z, 26 * k * 1.2, tx.pg, tx.you, uv); });
      gl.disable(gl.DEPTH_TEST);
    }
  },
  channels(t, G) {
    const p = chanPos(t), ink = inkOf(G), size = H * (mobile ? 0.23 : 0.52), y = R['ph-icon'].y + (mobile ? R['ph-icon'].h * 0.5 : 0);
    for (let i = 0; i < 5; i++) { const d = i - p; if (Math.abs(d) > 1.2) continue; const w = tx['ch' + i], mw = W * (mobile ? 1.12 : 1.02), s = Math.min(size / (w.px * 0.74), mw / w.w); const ww = w.w * s, hh = w.h * s;
      quadText(w, M4.trs(d * (W * 0.62 + ww * 0.5), y, -170 - Math.abs(d) * 300, 0, d * -0.9, 0), -ww / 2, -hh * 0.45, ww, hh, null, { ink, a: ss(-0.5, 0.35, t) * (1 - ss(0.75, 1.15, Math.abs(d))), sh: tubeSh }); }
  },
  compare(t, G, v, a, lens) {
    if (!R.panes) return; for (const r of mobile ? R.rows : [R.panes]) { const hh = r.gh * (mobile ? 0.27 : 0.235), rows = mobile ? 2 : 3;
    for (let q = 0; q < rows; q++) { const w = tx['mq' + q], s = hh / (w.px * 0.92), ww = w.w * s + hh * 0.5, dir = q % 2 ? -1 : 1, off = (((T * 26 + g * 300) * dir * (1 + q * 0.22) + q * 170) % ww + ww) % ww, y = r.gy + ((rows - 1) / 2 - q) * r.gh * (mobile ? 0.38 : 0.285) - w.h * s * 0.43;
      for (let k = -1; k < 9; k++) { const x = -W / 2 - off + k * ww; if (x > W / 2 + 60) break; if (x + ww < -W / 2 - 60) continue; quadText(w, IDM, x, y, w.w * s, w.h * s, null, { ink: inkOf(G), a: a * (lens ? 1 : mobile ? 0.045 : 0.10) }); } } }
  },
  scout(t, G, v, a) {
    const r = R['ph-ring'], k = ss(0.05, 0.42, t) * (1 - 0 * a); if (k < 0.01 || !tx.num) return; const s = r.w * 0.94 * mix(0.6, 1, k), n = tx.num, nh = s * 0.62, nw = Math.max(nh * n.w / n.h, 1), ew = s / nw, eh = s / nh;
    X.use(P.disc).set({ uMVP: mvp(M4.trs(r.x, r.y, -30, 0, 0, 0)), uQ: [-s / 2, -s / 2, s, s], uUV: [0.5 - ew / 2, 0.55 - eh / 2, 0.5 + ew / 2, 0.55 + eh / 2], uSz: [s, s], uT: T, uLv: lvl.v / 100, uSl: slosh.v, uEn: energy, uG: G, uA: k, uTex: n.tex }); X.draw(X.unitQuad);
  },
  setup(t, G, v, a) {
    const r = R['ph-drum'], k = ss(-0.1, 0.45, t) * a, rad = H * (mobile ? 0.155 : 0.34), n = 12, rot = drumRot; if (k < 0.01) return; const fs = R.bar.h * 0.46, mw = R.bar.w * 0.72;
    for (let i = 0; i < n; i++) { let th = (i / n) * Math.PI * 2 - rot; th = Math.atan2(Math.sin(th), Math.cos(th)); const c = Math.cos(th); if (c < -0.1) continue; const w = tx['dr' + (i % 6)], s = Math.min(fs / w.px, mw / w.w), hot = ss(0.9, 1, c);
      quadText(w, M4.trs(R.bar.x, R.bar.y + Math.sin(-th) * rad, (c - 1) * rad, th, 0, 0), -w.w * s / 2, -w.h * s * 0.44, w.w * s, w.h * s, null, { ink: inkOf(G), a: k * ss(-0.05, 0.7, c) * mix(0.34, 1, hot), sh: tubeSh }); }
  },
};
const chanPos = t => { const x = clamp((t - CHAN0) / CHSTEP, 0, 4), f = Math.floor(x), q = x - f; return f + ss(0.26, 0.76, q); };
let pscan = 0, drumRot = 0; const lvl = new Spring(0, 22, 6), slosh = new Spring(0, 40, 2.6);

/* draw a list of scenes into the multisampled buffer */
function world(list, view, o = {}) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms.fbo); gl.viewport(0, 0, rt.ms.w, rt.ms.h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  const G = view ? 1 - list[0].s.G : list[0].s.G, main_ = list[0].s;
  X.use(P.bg).set({ uRes: [W, H], uLt: [mix(ltx, -0.32, G) + ptr.sx * 0.1, mix(lty, 0.26, G) + ptr.sy * 0.07], uG: G, uDk: o.lens ? 0.115 : 0.29, uT: T, uCa: mobile ? 0.6 : 1, uShA: o.noSh ? 0 : tubeSh, uSh: rt.sh4, uCt: rt.ca }); X.draw(X.quad); blendOn();
  const v = view;
  for (const { s, a, t } of list) { if (draws[s.id]) draws[s.id](t, G, v, a, o.lens); s.heads.forEach(h => drawHead(h, v, G)); }
  return G;
}

/* ---------- frame ---------- */
let ready = false, prev = 0, slow = 0, frames = 0, tubeState = null; const L2 = [0.36, -0.46, -0.81];
function sceneAt(x) { let i = SC.length - 1; while (i > 0 && SC[i].s > x + 1e-4) i--; return i; }
const chain = () => ss(0.95, 0.0, g) + ss(byId('book').s + 0.2, byId('book').s + 0.5, g);

function frame(now) {
  requestAnimationFrame(frame); if (!ready || document.hidden) { prev = now; return; }
  let dt = Math.min(0.05, (now - prev) / 1000 || 0.016); prev = now; T += dt;
  /* scroll */
  raw = clamp(scrollY / VH, 0, END); const g0 = g; g = damp(g, raw, mobile ? 14 : 8.5, dt); if (Math.abs(g - raw) < 0.0004) g = raw; gv = (g - g0) / Math.max(dt, 0.001); energy = damp(energy, clamp(Math.abs(gv) * 0.35 + Math.hypot(ptr.vx || 0, ptr.vy || 0) * 0.0004, 0, 1), 5, dt);
  const px = ptr.sx; ptr.sx = damp(ptr.sx, ptr.on ? ptr.nx : Math.sin(T * 0.31) * 0.35, 5, dt); ptr.sy = damp(ptr.sy, ptr.on ? ptr.ny : Math.cos(T * 0.27) * 0.3, 5, dt); ptr.vx = (ptr.sx - px) / dt * 100;
  slosh.t = 0; slosh.vel += (ptr.sx - px) * 5 + gv * dt * 1.4; slosh.v = clamp(slosh.v, -0.35, 0.35); slosh.step(dt); lvl.t = st.score; lvl.step(dt);
  VV = M4.mul(M4.trs(0, 0, -D), M4.trs(0, 0, 0, -ptr.sy * 0.022, ptr.sx * 0.03, 0)); VP = M4.mul(PP, VV);

  /* which scenes, and how they meet */
  const i = sceneAt(g), s = SC[i], t = g - s.s, tn = s.L - t; let A = { s, t, a: 1 }, list = [A], rev = null;
  const bIn = i > 0 && t < 0.5 ? SC[i - 1] : null;
  if (s.next && tn < 0.5) { const n = SC[i + 1], w = ss(-0.5, 0.5, -tn) ; meet(s, n, w, t, -tn); }
  else if (bIn) { const w = ss(-0.5, 0.5, t); meet(bIn, s, w, bIn.L + t, t); }
  function meet(p, n, w, tp, tnn) {
    if (p.next === 'link' && tnn >= 0.028) { list = [{ s: n, t: tnn, a: 1 }]; return; }
    if (p.next === 'mix') list = w < 0.5 ? [{ s: p, t: tp, a: 1 - ss(0.05, 0.6, w) }, { s: n, t: tnn, a: ss(0.3, 0.9, w) }] : [{ s: n, t: tnn, a: ss(0.3, 0.9, w) }, { s: p, t: tp, a: 1 - ss(0.05, 0.6, w) }];
    else rev = { p: { s: p, t: tp, a: 1 }, n: { s: n, t: tnn, a: 1 }, w, k: p.next };
  }
  /* DOM state */
  SC.forEach(q => { const u = g - q.s, on = u > q.in && u < q.L - q.out && !(cut && cut.move && cut.t < 0.42); if (q.on !== on) { q.on = on; q.stage.classList.toggle('in', on); } q.heads.forEach(h => { h.a.t = on && (!h.beat || h.beat.classList.contains('in')) && !(st.veil && mobile) ? 1 : 0; h.a.step(h.a.t ? dt : dt * 2.4); if (h.a.v < 0) h.a.v = 0; }); });
  const cu = SC[sceneAt(g + 0.12)]; CH.setCur(cu.id);
  if (cu.id === 'how') { const u = g - cu.s, b = u < 1.42 ? 0 : u < 2.72 ? 1 : u < 4.36 ? 2 : 3; beatsEl.forEach((e, k) => e.classList.toggle('in', k === b)); CH.setBeat(b); }
  if (cu.id === 'channels') CH.setChan(Math.round(chanPos(g - cu.s)));
  { const st6 = Math.PI / 6, q = ((g - byId('setup').s - 0.2) * 3.6 + drum.off) / st6 * 0.6, fl = Math.floor(q); drumRot = damp(drumRot, (fl + ss(0.25, 0.75, q - fl)) * st6, 9, dt); }
  if (Math.abs(g - byId('pricing').s - 0.9) < 1.3) planFrame(dt);

  /* tube */
  const o = pose(g); pscan = o.scan; if (from) { from.t += dt / 0.95; const e = ease.io(clamp(from.t)); if (from.t >= 1) from = null; else { for (const k in from.o) if (typeof o[k] === 'number') o[k] = mix(from.o[k], o[k], e); const c = main.cur, f = from.c; for (let j = 0; j < c.length; j++) c[j] = mix(f[j], c[j], e); } }
  follow = damp(follow, ptr.on ? 1 : 0.25, 3, dt); const hx = o.fol * follow * ptr.sx * W * (mobile ? 0.05 : ptr.sx < 0 ? 0.035 : 0.06), hy = o.fol * follow * ptr.sy * H * 0.06; heroAt.dx = hx * 0.8; heroAt.dy = hy * 0.8; const spin = Math.sin(T * 0.5) * 0.06 * o.px;
  const Mm = M4.trs(o.x + hx, o.y + hy + Math.sin(T * 0.7) * 5 * o.px, o.z, o.rx - ptr.sy * 0.16 * o.px + spin * 0.6, o.ry + ptr.sx * 0.24 * o.px + spin, o.rz + Math.sin(T * 0.37) * 0.03 * o.px); tubeState = { o, Mm };
  let len = 0; { const c = main.cur; for (let j = 0; j < N; j++) { const q = j * 4, w = ((j + 1) % N) * 4; len += Math.hypot(c[q] - c[w], c[q + 1] - c[w + 1], c[q + 2] - c[w + 2]); } } main.u = (main.u + dt * (120 + energy * 900) / len) % 1; X.putCurve(main.tex, main.cur, N);
  const ch = chain(), tubes = []; if (ch > 0.01) { X.putCurve(chainTex, C.link, N); const e = (1 - ch) * H * 1.6, up = 2 * LK.h - LK.r * 2.12, sw = Math.sin(T * 0.6) * 0.07 + ptr.sx * 0.1; [3, 2, 1].forEach(n => tubes.push({ tex: chainTex, r: LK.r, bz: o.bz, M: M4.mul(Mm, M4.mul(M4.trs(0, up * n + e * (0.4 + n * 0.3), 0, 0, (n % 2 ? 1.12 : 0) + sw * n, 0), M4.trs(0, 0, 0))), len: 1, tk: 0, liq: o.liq, core: o.core, keep: n === 3 })); }
  const fq = byId('faq').s, dq = ss(fq + 0.25, fq + 0.5, g) * (1 - ss(fq + 1.1, fq + 1.3, g)); if (dq > 0.01) { X.putCurve(chainTex, C.dot, N); const qs = R['ph-qm'].h * 0.62; tubes.push({ tex: chainTex, r: LK.r * 0.62 * dq, bz: o.bz, M: M4.mul(Mm, M4.trs(0, -qs * 0.90 - (1 - dq) * H * 0.4, 0)), len: 1, tk: 0, liq: 0.05, core: 0 }); }
  tubes.push({ tex: main.tex, r: o.r, bz: o.bz, M: Mm, len, tk: o.tk, liq: o.liq, core: o.core });
  /* soft shadow and caustic of the glass on the ground */
  tubeSh = o.sh; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  if (o.sh > 0.01) {
    X.bind(rt.sh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); X.use(P.tubesh);
    for (const q of tubes) { X.set({ uCurve: q.tex, uM: q.M, uV: VV, uP: PP, uT: T, uLiq: q.liq, uEn: energy, uN: N, uL: L2, uZp: Math.min(o.bz, -40) }); gl.colorMask(true, false, false, false); X.set({ uR: q.r }); X.draw(tubeMesh); gl.colorMask(false, true, false, false); X.set({ uR: q.r * 0.42 }); X.draw(tubeMesh); }
    gl.colorMask(true, true, true, true); pass(P.down, rt.sh, rt.sh2); pass(P.down, rt.sh2, rt.sh3); pass(P.up, rt.sh3, rt.sh2); pass(P.up, rt.sh2, rt.sh4);
  }

  X.bind(rt.ca); X.use(P.caustic).set({ uRes: [W, H], uT: T }); X.draw(X.quad);
  /* worlds: B is whatever the glass can see that you can't */
  const v = st.view; let useB = false; const lensOn = lens.r.v > 18 && !rev && !cut, fullB = (cu.id === 'compare') && !rev && !cut;
  if (rev) {
    {
      world([rev.n], v, { noSh: rev.k === 'link' }); X.resolve(rt.ms, rt.B); world([rev.p], v); X.resolve(rt.ms, rt.A);
      if (rev.k === 'link') { const Mv = M4.mul(VV, Mm); drawReveal(rt.A, rt.B, { mode: 0, inv: M4.inv(Mv), st: [H * 0.2, H * 0.36], all: rev.w }); }
      else if (rev.k === 'flood') drawReveal(rt.A, rt.B, { mode: 1, lv: rev.w, c: [1, 0, 0, 0] });
      else { const q = rev.p.s.id === 'scout' ? R['ph-ring'] : R['ph-icon'], b = rev.p.s.id === 'scout' ? q.w * 0.47 : 0, e = ease.in(rev.w) * 0.7 + rev.w * 0.3; drawReveal(rt.A, rt.B, { mode: 2, c: [W / 2 + q.x, H / 2 + q.y, mix(b * ss(0, 0.05, rev.w), Math.hypot(W, H) * 1.05, e), 1 - rev.w] }); }
    }
  } else if (g < SC[0].L && ss(1, 0.2, g) > 0 && i === 0) {
    const k = D / (D - 60), cx = W / 2 + (o.x + hx) * k, cy = H / 2 + (o.y + hy) * k, q = (LK.h + LK.r) * k * 1.12, L = lensOn ? lens.r.v + 60 : 0, x0 = Math.min(cx - q, lensOn ? lens.x.v - L : 1e5), x1 = Math.max(cx + q, lensOn ? lens.x.v + L : -1e5), y0 = Math.min(cy - q, lensOn ? H - lens.y.v - L : 1e5), y1 = Math.max(cy + q, lensOn ? H - lens.y.v + L : -1e5);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, x0 * dpr) | 0, Math.max(0, y0 * dpr) | 0, Math.max(1, (x1 - Math.max(0, x0)) * dpr) | 0, Math.max(1, (y1 - Math.max(0, y0)) * dpr) | 0); inverse(list, v); X.resolve(rt.ms, rt.B); gl.disable(gl.SCISSOR_TEST); world(list, v); X.resolve(rt.ms, rt.A); drawReveal(rt.A, rt.B, { mode: 0, inv: M4.inv(M4.mul(VV, Mm)), st: [LK.w, LK.h] }); useB = true;
  } else {
    if (lensOn || fullB) { if (!fullB) { gl.enable(gl.SCISSOR_TEST); const q = lens.r.v + 60; gl.scissor(Math.max(0, (lens.x.v - q) * dpr) | 0, Math.max(0, (H - lens.y.v - q) * dpr) | 0, (q * 2 * dpr) | 0, (q * 2 * dpr) | 0); } inverse(list, v); X.resolve(rt.ms, rt.B); gl.disable(gl.SCISSOR_TEST); useB = true; }
    world(list, v);
  }
  if (cut) { X.resolve(rt.ms, rt.C); drawReveal(rt.S, rt.C, { mode: 2, c: [cut.x, H - cut.y, ease.io(clamp(cut.t)) * Math.hypot(W, H) * 1.15, 1 - clamp(cut.t)] }); cut.t += dt / 1.05; if (cut.t >= 1) cut = null; }
  X.resolve(rt.ms, rt.W);

  const GA = v ? 1 - s.G : s.G; const groundAt = (x, y) => { if (cut) return cutG(x, y); if (!rev) return GA; const a = v ? 1 - rev.p.s.G : rev.p.s.G, b = v ? 1 - rev.n.s.G : rev.n.s.G; return where(rev, x, y) ? b : a; };
  const tx0 = W / 2 + (o.x + hx) * D / (D - Math.min(o.z, D * 0.8)), ty0 = H / 2 - (o.y + hy) * D / (D - Math.min(o.z, D * 0.8)); tGt = groundAt(tx0, ty0); tG = damp(tG, tGt, 9, dt); ltx = damp(ltx, clamp((tx0 - W / 2) / H, -0.8, 0.8), 4, dt); lty = damp(lty, clamp((H / 2 - ty0) / H, -0.4, 0.4), 4, dt);
  /* glass tubes, back to front, each refracting everything already drawn */
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
  for (const q of tubes) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms.fbo); gl.viewport(0, 0, rt.ms.w, rt.ms.h); gl.disable(gl.BLEND);
    X.use(P.tube).set({ uCurve: q.tex, uM: q.M, uV: VV, uP: PP, uR: q.r, uT: T, uLiq: q.liq, uEn: energy, uN: N, uW: rt.W, uG: tG, uBz: q.bz - D, uTok: main.u, uLen: q.len, uTokOn: q.tk, uA: 1, uCore: q.core, uLs: [ptr.sx, ptr.sy] }); X.draw(tubeMesh); if (q.keep) continue; X.resolve(rt.ms, rt.W);
  }
  gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  if (wantSnap) { X.resolve(rt.ms, rt.S); const f = wantSnap; wantSnap = null; f(); }

  /* blur chain */
  pass(P.down, rt.W, rt.d1); pass(P.down, rt.d1, rt.d2); pass(P.down, rt.d2, rt.d3); pass(P.down, rt.d3, rt.d4); pass(P.down, rt.d4, rt.d5); pass(P.up, rt.d4, rt.u3); pass(P.up, rt.u3, rt.md); pass(P.up, rt.d2, rt.sm);

  /* interface */
  SC.forEach(q => { const G = v ? 1 - q.G : q.G; if (q.gg !== G) { q.gg = G; q.stage.classList.toggle('dk', !G); q.stage.classList.toggle('lt', !!G); } });
  const nd = !(cut && !cut.move ? (st.view ? 1 - s.G : s.G) : groundAt(W / 2, 42)); if (nav.d !== nd) { nav.d = nd; if (cut && !cut.move) ripple(cut.x, cut.y); nav.classList.toggle('dk', nd); $('#menu').classList.toggle('dk', nd); $('#dlg').classList.toggle('dk', nd); }
  glass.step(dt, groundAt, energy); lensStep(dt); if (CH.still) { glass.n = CH.still(glass) || 0; } X.bind(null); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); veilA = damp(veilA, st.veil ? 0.92 : 0, 9, dt); X.use(P.copy).set({ uTex: rt.W, uMd: rt.md, uVeil: veilA }); X.draw(X.quad);
  if (glass.n) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); /* each pixel of glass is shaded once, however many bodies overlap */ X.use(P.ui).set({ uBx: glass.box, uRes: [W, H], uW: rt.W, uB: useB ? rt.B : rt.W, uSm: rt.sm, uMd: rt.md, uDpr: X.canvas.height / H, uT: T, uVeil: veilA, uN: glass.n, uP1: glass.a[0], uP2: glass.a[1], uP3: glass.a[2], uP4: glass.a[3], uLs: [ptr.sx, ptr.sy] }); X.draw(X.quad01, glass.n); gl.depthFunc(gl.LEQUAL); gl.disable(gl.DEPTH_TEST); }
  wet(); perf(dt); if (!shown) { shown = true; root.classList.add('ready'); root.classList.remove('first'); }
}
/* world B: inverted ground, recipient's copy */
function inverse(list, v) { const f = list.map(q => ({ ...q, s: { ...q.s, G: q.s.G } })); st.view = 1 - v; try { const s0 = st.view; world(f, s0, { lens: true }); } finally { st.view = v; } }
function pass(p, a, b) { X.bind(b); X.use(p).set({ uTex: a, uPx: p === P.down ? [0.5 / b.w, 0.5 / b.h] : [0.5 / a.w, 0.5 / a.h] }); X.draw(X.quad); }
function drawReveal(a, b, o) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms.fbo); gl.viewport(0, 0, rt.ms.w, rt.ms.h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  X.use(P.reveal).set({ uA: a, uB: b, uRes: [W, H], uMode: o.mode, uT: T, uW: mobile ? 34 : 54, uLv: o.lv || 0, uC: o.c || [0, 0, 0, 0], uInv: o.inv || IDM, uD: D, uSt: o.st || [1, 1] }); X.draw(X.quad);
}
const IDM = M4.trs(0, 0, 0);
function where(rev, x, y) { if (rev.k === 'flood') return y > (1 - rev.w) * (H + 140) - 70; if (rev.k === 'link') return rev.w > 0.62; const q = rev.p.s.id === 'scout' ? R['ph-ring'] : R['ph-icon'], e = ease.in(rev.w) * 0.7 + rev.w * 0.3; return Math.hypot(x - W / 2 - q.x, y - (H / 2 - q.y)) < Math.hypot(W, H) * 1.05 * e; }
let veilA = 0, cutG = () => 1, tG = 1, tGt = 1;

/* text on filled glass flips as the liquid passes it */
const wetEls = planEl.map(p => ({ p, ls: [...p.querySelectorAll('h3,.amt,.btn:not([data-g=btn]),.res,li')] }));
planEl.forEach(p => { const b = p._g; b.lv = +p.dataset.lv; b.fill.snap(0); });
function wet() { const on = SC[7].on; wetEls.forEach(({ p, ls }, i) => { const b = p._g; if (on && b.key !== W + 'x' + H) { b.key = W + 'x' + H; const r = p.getBoundingClientRect(), li = p.querySelectorAll('li'); b.lv = i === 2 ? 1 : (r.bottom - li[i ? 0 : 2].getBoundingClientRect().top + (i ? 14 : 0)) / r.height; if (i < 2) b.lv = Math.min(b.lv, (r.bottom - p.querySelector('.res').getBoundingClientRect().bottom - 12) / r.height); } b.fill.t = on ? b.lv : 0; b.sl.vel += (slosh.vel * 0.02) + ((b.hov ? Math.sin(T * 3) * 0.02 : 0)); b.sl.v = clamp(b.sl.v, -0.1, 0.1); const r = p.getBoundingClientRect(), y = r.bottom - b.fill.v * r.height; if (on || b.on.v > 0.02) ls.forEach(l => { const q = l.getBoundingClientRect(); l.classList.toggle('wet', q.top + q.height * 0.5 > y); }); }); }

/* ---------- cursor lens: shows the other version of whatever it passes over ---------- */
const lens = { x: new Spring(0, 240, 24), y: new Spring(0, 240, 24), r: new Spring(0, 130, 15), tx: new Spring(0, 90, 15), ty: new Spring(0, 90, 15), hot: 0 };
function lensStep(dt) {
  if (!ptr.mouse) return; const over = ptr.on && !st.veil; let hot = 0; if (over && !cut) for (const s of SC) if (s.on) for (const h of s.heads) if (h.a.v > 0.6) { const r = h.r; if (ptr.x > r.x - 20 && ptr.x < r.x + h.w[st.view] + 20 && ptr.y > r.y - 20 && ptr.y < r.y + r.h + 20) hot = 1; }
  lens.hot = hot; lens.x.t = ptr.x; lens.y.t = ptr.y; lens.tx.t = ptr.x; lens.ty.t = ptr.y; lens.r.t = !over ? 0 : hot ? Math.min(92, H * 0.1) : ptr.link ? 5 : 13; for (const k of ['x', 'y', 'r', 'tx', 'ty']) lens[k].step(dt); const r = lens.r.v; if (r < 1) return;
  const big = clamp((r - 20) / 50), en = clamp((Math.abs(lens.x.vel) + Math.abs(lens.y.vel)) / 1500, 0, 1.2);
  glass.put(lens.x.v, lens.y.v, r, r, r, { bv: mix(12, 34, big), ro: 0, ti: 0, dp: mix(16, 40, big), k: 26, l: 1, kind: big > 0.02 && !cut ? 3 : 0 }, { en: en * 0.9 });
  if (r < 30) glass.put(lens.tx.v, lens.ty.v, r * 0.62, r * 0.62, r, { bv: 8, ro: 0, ti: 0, dp: 12, k: 26, l: 1 }, {});
}

/* ---------- moving between places ---------- */
let wantSnap = null;
/* freeze the current frame, change something, let the new world pour out of `el` */
CH.cut = (fn, el) => { const r = el ? el.getBoundingClientRect() : { left: W / 2, top: H / 2, width: 0, height: 0 }; wantSnap = () => { const before = { v: st.view, g }; from = { t: 0, o: { ...tubeState.o }, c: main.cur.slice() }; const x = r.left + r.width / 2, y = r.top + r.height / 2, gOld = SC[sceneAt(before.g)]; fn(); const gA = before.v ? 1 - gOld.G : gOld.G; const move = Math.abs(before.g - g) > 0.01; cut = { t: 0, x, y, move }; if (!move) ripple(x, y); cutG = (px, py) => { const s = SC[sceneAt(g)], b = st.view ? 1 - s.G : s.G; return cut && Math.hypot(px - x, py - y) < ease.io(clamp(cut.t)) * Math.hypot(W, H) * 1.15 ? b : gA; }; }; };
/* ink changes colour as the wavefront reaches each line of text */
function ripple(x, y) {
  const R0 = Math.hypot(W, H) * 1.15, q = 'p,li,h3,dt,dd,label,.btn,button,code,footer>*', els = SC.filter(s => s.on).flatMap(s => [...s.stage.querySelectorAll(q)]).filter(e => !e.parentElement.closest(q)).concat([...document.querySelectorAll('.logo,.rail a,.view span,.cta,.burger')]);
  els.forEach(e => { const r = e.getBoundingClientRect(), k = clamp(Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y) / R0), t = k < 0.5 ? Math.cbrt(k / 4) : 1 - Math.cbrt((1 - k) * 2) / 2; e.style.transition = `color .12s linear ${t * 1.05}s,background-color .12s linear ${t * 1.05}s`; });
  setTimeout(() => els.forEach(e => (e.style.transition = '')), 1300);
}
const jump = v => { scrollTo({ top: v * VH, behavior: 'instant' }); g = raw = v; };
CH.goto = (id, el) => { const s = byId(id); if (!s) return; const v = s.s + s.a; if (Math.abs(v - g) < 0.05) return; CH.cut(() => { jump(v); SC.forEach(q => q.heads.forEach(h => { if (q !== s) h.a.snap(0); })); }, el); const h = s.stage.querySelector('h1,h2'); if (h) { h.tabIndex = -1; h.style.outline = 'none'; setTimeout(() => h.focus({ preventScroll: true }), 60); } };
const glide = v => scrollTo({ top: v * VH, behavior: 'smooth' });
CH.bus.addEventListener('beat', e => glide(byId('how').s + BEATS[e.detail])); CH.bus.addEventListener('chan', e => glide(byId('channels').s + CHAN0 + e.detail * CHSTEP));
/* keyboard users: focusing something off-stage brings its scene on */
document.addEventListener('focusin', e => { const s = SC.find(q => q.el.contains(e.target)); if (s && !s.on && !st.veil && ready && e.target.matches('a,button,input')) { const v = s.s + s.a; jump(v); } });

/* ---------- input ---------- */
addEventListener('pointermove', e => { ptr.on = true; ptr.mouse = e.pointerType === 'mouse'; ptr.x = e.clientX; ptr.y = e.clientY; ptr.nx = (e.clientX / W) * 2 - 1; ptr.ny = 1 - (e.clientY / H) * 2; ptr.link = !!(e.target.closest && e.target.closest('a,button,input,label')); }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => (ptr.on = false)); addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') ptr.on = false; });
const drum = { off: 0 }; { const el = $('#ph-drum'); let y = null; el.style.touchAction = 'pan-y'; el.addEventListener('wheel', () => {}, { passive: true }); el.addEventListener('pointerdown', e => { y = e.clientY; }); addEventListener('pointermove', e => { if (y !== null && ptr.mouse) { drum.off += (y - e.clientY) / 160; y = e.clientY; } }); addEventListener('pointerup', () => (y = null)); }
CH.bus.addEventListener('text', () => { if (!ready) return; clearTimeout(CH._tt); heads(); personal(); });
CH.bus.addEventListener('score', () => { if (ready) num(); });
let rz, lw = 0, lh = 0; addEventListener('resize', () => { if (innerWidth === lw && Math.abs(innerHeight - lh) < 130) return; clearTimeout(rz); rz = setTimeout(relayout, 120); });
function relayout() { const k = scrollY / (VH || innerHeight); lw = innerWidth; lh = innerHeight; plan.ok = 0; layout(); jump(clamp(k, 0, END)); SC.forEach(s => (s.on = undefined)); words(); personal(); num(); }
X.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; CH.goto = CH.cut = null; CH.flat(); });

/* ---------- quality: drop resolution before dropping frames ---------- */
function perf(dt) { if (CH.hold) return; frames++; if (frames < 40) return; slow = slow * 0.95 + (dt > 0.024 ? 0.05 : 0); if (slow > 0.55 && quality > 0.55) { quality *= 0.82; slow = 0; frames = 0; dpr = ratio(); X.canvas.width = Math.round(W * dpr); X.canvas.height = Math.round(H * dpr); targets(); } }

/* ---------- boot ---------- */
const U = 256, VR = 28, tubeMesh = (() => { const v = [], ix = []; for (let a = 0; a <= N; a++) for (let b = 0; b <= VR; b++) v.push(a / N, b / VR); for (let a = 0; a < N; a++) for (let b = 0; b < VR; b++) { const p = a * (VR + 1) + b, q = p + VR + 1; ix.push(p, p + 1, q, q, p + 1, q + 1); } return X.mesh(v, 2, ix); })();
X.quad01 = X.unitQuad; const nav = $('#nav'); CH.dbg = { SC, get g() { return g; }, X, rt: () => rt, glass, lens, ptr, get tube() { return tubeState; }, keys: () => keys, get dpr() { return dpr; } };
async function boot() {
  try { await Promise.all([document.fonts.load(`660 80px 'Anybody Wide'`), document.fonts.load(`600 20px 'Host Grotesk'`), document.fonts.load(`700 20px 'Anybody Flex'`)]); } catch {}
  try {
    lw = innerWidth; lh = innerHeight; layout(); words(); personal(); num();
    const id = location.hash.slice(1); if (id && document.readyState !== 'complete') await new Promise(r => addEventListener('load', () => setTimeout(r, 30), { once: true }));
    const s = id && byId(id); if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; jump(s ? s.s + s.a : 0); if (!s) SC[0].heads.forEach(h => h.a.snap(1));
    ready = true; requestAnimationFrame(t => { prev = t; frame(t); });
  } catch (e) { console.error(e); ready = false; CH.goto = CH.cut = null; CH.flat(); }
}
boot();
})();
