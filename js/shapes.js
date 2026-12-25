/* Churnaut: closed curves for the glass tube, and canvas-drawn artwork. */
(function () {
'use strict';
const CH = window.CH, N = 192;

/* round the corners of a polygon, then resample it to N evenly spaced points */
function curve(pts, rad, opt = {}) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], z = b[2] || 0;
    const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...v1) || 1, l2 = Math.hypot(...v2) || 1;
    const r = Math.min(b[3] ?? rad, l1 * 0.499, l2 * 0.499), K = 10;
    const p = [b[0] + (v1[0] / l1) * r, b[1] + (v1[1] / l1) * r], q = [b[0] + (v2[0] / l2) * r, b[1] + (v2[1] / l2) * r];
    for (let k = 0; k <= K; k++) { /* superelliptic corner: weighted quadratic */
      const t = k / K, u = 1 - t, w = 1.15, d = u * u + 2 * u * t * w + t * t;
      out.push([(u * u * p[0] + 2 * u * t * w * b[0] + t * t * q[0]) / d, (u * u * p[1] + 2 * u * t * w * b[1] + t * t * q[1]) / d, z]);
    }
  }
  return finish(out, opt);
}
function finish(out, { smooth = 1, start = Math.PI / 2, keep = false } = {}) {
  let area = 0; const m = out.length;
  for (let i = 0; i < m; i++) { const a = out[i], b = out[(i + 1) % m]; area += a[0] * b[1] - b[0] * a[1]; }
  if (!keep && area > 0) out.reverse();
  const len = [0]; for (let i = 0; i < m; i++) { const a = out[i], b = out[(i + 1) % m]; len.push(len[i] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
  const L = len[m]; let P = [], j = 0;
  for (let i = 0; i < N; i++) { const s = (i / N) * L; while (len[j + 1] < s) j++; const t = (s - len[j]) / (len[j + 1] - len[j] || 1), a = out[j % m], b = out[(j + 1) % m]; P.push([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t)); }
  while (smooth-- > 0) P = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N]; return [0, 1, 2].map(k => p[k] * 0.5 + (a[k] + b[k]) * 0.25); });
  if (!keep) { let best = 0, bd = 9; P.forEach((p, i) => { let d = Math.abs(Math.atan2(p[1], p[0]) - start); if (d < bd) { bd = d; best = i; } }); P = P.slice(best).concat(P.slice(0, best)); }
  const A = new Float32Array(N * 4); P.forEach((p, i) => { A[i * 4] = p[0]; A[i * 4 + 1] = p[1]; A[i * 4 + 2] = p[2]; A[i * 4 + 3] = 1; });
  return A;
}
const rr = (w, h, r) => curve([[-w, h], [w, h], [w, -h], [-w, -h]], Math.min(r, w, h));
/* arcs, for true stadium ends */
function stadium(w, h) {
  const r = Math.min(w, h), out = [], K = 40, dx = w - r, dy = h - r;
  const arc = (cx, cy, a0) => { for (let k = 0; k <= K; k++) { const a = a0 - (k / K) * Math.PI / 2; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]); } };
  arc(dx, dy, Math.PI / 2); arc(dx, -dy, 0); arc(-dx, -dy, -Math.PI / 2); arc(-dx, dy, -Math.PI);
  return finish(out, { smooth: 0 });
}
const shapes = {
  stadium, rr,
  circle: r => stadium(r, r),
  envelope: s => { const w = s, h = s * 0.66, z = s * 0.1; return curve([[-w, h, 0], [w, h, z * 0.4], [0, -h * 0.14, z], [-w, h, z * 0.4], [w, h, 0], [w, -h, 0], [-w, -h, 0]], s * 0.13, { keep: true, smooth: 2 }); },
  bubble: s => { const w = s, h = s * 0.62; return curve([[-w, h], [w, h], [w, -h * 0.72], [-w * 0.28, -h * 0.72], [-w * 0.72, -h * 1.28, 0, s * 0.05], [-w * 0.66, -h * 0.72, 0, s * 0.05], [-w, -h * 0.72]], s * 0.3); },
  doc: s => { const w = s * 0.7, h = s * 0.92, f = s * 0.42; return curve([[w - f, h, 0], [-w, h, 0], [-w, -h, 0], [w, -h, 0], [w, h - f, 0], [w - f, h, s * 0.02], [w - f, h - f, s * 0.09], [w, h - f, s * 0.05]], s * 0.1, { keep: true, smooth: 2 }); },
  lines: s => { const w = s * 0.95, h = s * 0.74, q = []; for (let i = 0; i < 5; i++) { const y = h - (i / 4) * 2 * h, e = i % 2 ? -1 : 1; q.push([-w * e, y, 0], [w * e, y, 0]); } q.push([w * 1.0, -h, -s * 0.34], [-w, h, -s * 0.34]); return curve(q, h * 0.25, { keep: true, smooth: 1 }); },
  phone: s => { const w = s * 0.56, h = s * 1.02, n = s * 0.2, d = s * 0.12; return curve([[-w, h, 0, s * 0.2], [-n, h, 0, s * 0.05], [-n * 0.8, h - d, 0, s * 0.05], [n * 0.8, h - d, 0, s * 0.05], [n, h, 0, s * 0.05], [w, h, 0, s * 0.2], [w, -h, 0, s * 0.2], [-w, -h, 0, s * 0.2]], s * 0.2, { smooth: 1 }); },
  cursor: s => curve([[-0.5, 0.95], [0.62, -0.1], [0.12, -0.16], [0.4, -0.78], [0.1, -0.92], [-0.18, -0.3], [-0.5, -0.62]].map(p => [p[0] * s, p[1] * s, 0]), s * 0.09, { smooth: 2 }),
  question: s => {
    const f = [], K = 60; for (let k = 0; k <= K; k++) { const a = Math.PI * 1.02 - (k / K) * Math.PI * 1.42; f.push([Math.cos(a) * s * 0.5, s * 0.42 + Math.sin(a) * s * 0.5]); }
    f.push([s * 0.02, -s * 0.12], [0, -s * 0.34], [0, -s * 0.46]);
    const e = s * 0.03, nr = f.map((p, i) => { const a = f[Math.max(0, i - 1)], b = f[Math.min(f.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * e, (b[0] - a[0]) / l * e]; }), L = f.map((p, i) => [p[0] + nr[i][0], p[1] + nr[i][1], 0]), Q = f.map((p, i) => [p[0] - nr[i][0], p[1] - nr[i][1], 0]).reverse();
    /* even steps along each side, then a fan of points round each end so the ends read as round glass */
    const CAP = 16, SIDE = N / 2 - CAP, even = P => { const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); let j = 0, S = Array.from({ length: SIDE }, (_, i) => { const t = (i / (SIDE - 1)) * d[d.length - 1]; while (j < P.length - 2 && d[j + 1] < t) j++; const u = (t - d[j]) / (d[j + 1] - d[j] || 1); return [0, 1, 2].map(k => P[j][k] + (P[j + 1][k] - P[j][k]) * u); });
      for (let n = 0; n < 40; n++) S = S.map((p, i) => i && i < SIDE - 1 ? p.map((v, k) => v * 0.5 + (S[i - 1][k] + S[i + 1][k]) * 0.25) : p); return S; };
    const fan = (p, n) => { const a0 = Math.atan2(n[1], n[0]); return Array.from({ length: CAP }, (_, i) => { const a = a0 - ((i + 1) / (CAP + 1)) * Math.PI; return [p[0] + Math.cos(a) * e, p[1] + Math.sin(a) * e, 0]; }); };
    const last = f.length - 1, P = [...even(L), ...fan(f[last], nr[last]), ...even(Q), ...fan(f[0], [-nr[0][0], -nr[0][1]])], A = new Float32Array(N * 4); P.forEach((p, i) => A.set([p[0], p[1], p[2], 1], i * 4)); return A;
  },
};

/* ---------- canvas helpers ---------- */
const DF = "'Anybody Wide'", BF = "'Host Grotesk'";
function cv(w, h) { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c; }
/* letter-spacing by hand: ctx.letterSpacing is not universal */
function line(x, str, px, py, ls = 0, align = 'left') {
  const w = x.measureText(str).width + ls * str.length; let ox = align === 'center' ? px - w / 2 : align === 'right' ? px - w : px;
  if (!ls) { x.fillText(str, ox, py); return w; }
  for (let i = 0; i < str.length; i++) x.fillText(str[i], ox + x.measureText(str.slice(0, i + 1)).width - x.measureText(str[i]).width + ls * i, py);
  return w;
}
const widthOf = (x, str, ls = 0) => x.measureText(str).width + ls * str.length;
function box(x, a, b, w, h, r) { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); x.fill(); }
const G = v => { const k = Math.round(v * 255); return `rgb(${k},${k},${k})`; };

/* one word, white on black, for giant type */
function word(str, px, { ls = -0.035, font = DF, weight = 660, max = 4000 } = {}) {
  const t = cv(2, 2).getContext('2d'); t.font = `${weight} ${px}px ${font}`; let w = widthOf(t, str, ls * px) + px * 0.16; let k = Math.min(1, max / w);
  const c = cv(w * k, px * 1.3 * k), x = c.getContext('2d'); x.scale(k, k); x.fillStyle = '#000'; x.fillRect(0, 0, w + 9, px * 2); x.fillStyle = '#fff'; x.font = t.font; x.textBaseline = 'alphabetic';
  line(x, str, px * 0.08, px * 0.98, ls * px); return { c, w, h: px * 1.3 };
}

/* the demo website. Same boxes in both versions, so nothing shifts */
const PAGE = { w: 1024, h: 1340, parts: [
  { k: 'hero', x: 64, y: 150, w: 896, h: 400 }, { k: 'cta', x: 64, y: 580, w: 380, h: 104 },
  { k: 'logos', x: 64, y: 730, w: 896, h: 130 }, { k: 'case', x: 64, y: 900, w: 896, h: 376 }] };
function page(who, kind) {
  const c = cv(PAGE.w, PAGE.h), x = c.getContext('2d'), per = kind === 'you'; x.fillStyle = G(per ? 1 : 0.92); x.fillRect(0, 0, c.width, c.height);
  const ink = per ? 0.03 : 0.42, mid = per ? 0.45 : 0.68, pale = per ? 0.9 : 0.82;
  x.fillStyle = G(ink); x.beginPath(); x.arc(92, 78, 22, 0, 7); x.fill(); x.fillStyle = G(mid);[150, 250, 350].forEach(a => box(x, a, 70, 74, 14, 7)); x.fillStyle = G(ink); box(x, 822, 50, 138, 54, 27);
  if (kind === 'base') { x.strokeStyle = G(0.6); x.lineWidth = 3; x.setLineDash([10, 10]); PAGE.parts.forEach(p => { x.beginPath(); x.roundRect ? x.roundRect(p.x, p.y, p.w, p.h, 24) : x.rect(p.x, p.y, p.w, p.h); x.stroke(); }); return c; }
  const T = (s, a, b, px, w = 640, f = DF, max = 860) => { x.font = `${w} ${px}px ${f}`; const m = widthOf(x, s, f === DF ? -px * 0.03 : 0); if (m > max) { px *= max / m; x.font = `${w} ${px}px ${f}`; } line(x, s, a, b, f === DF ? -px * 0.03 : 0); };
  x.fillStyle = G(ink);
  const L = per ? [who.c + ', stop', 'losing warm', 'replies.'] : ['The platform', 'for modern', 'teams.'];
  L.forEach((s, i) => T(s, 84, 262 + i * 112, 108));
  x.fillStyle = G(ink); box(x, 64, 580, 380, 104, 52); x.fillStyle = G(per ? 1 : 0.92); T(per ? 'Book with Sam' : 'Learn more', 112, 645, 38, 600, BF, 300);
  if (per) { x.fillStyle = G(ink); T('For B2B sales teams', 84, 806, 36, 600, BF, 330); for (let i = 0; i < 4; i++) { const a = 470 + i * 128; x.fillStyle = G(ink); if (i === 0) { x.beginPath(); x.arc(a + 40, 794, 36, 0, 7); x.fill(); } if (i === 1) { x.beginPath(); x.moveTo(a + 40, 756); x.lineTo(a + 82, 830); x.lineTo(a - 2, 830); x.fill(); } if (i === 2) box(x, a + 4, 758, 72, 72, 16); if (i === 3) { x.lineWidth = 20; x.strokeStyle = G(ink); x.beginPath(); x.arc(a + 40, 794, 28, 0, 7); x.stroke(); } } }
  else for (let i = 0; i < 5; i++) { x.fillStyle = G(0.74); box(x, 84 + i * 176, 772, 132, 46, 23); }
  x.fillStyle = G(per ? 0.05 : pale); box(x, 64, 900, 896, 376, 34);
  if (per) { x.fillStyle = G(1); T('How a sales team', 112, 1010, 64, 620, DF, 760); T('your size replies', 112, 1080, 64, 620, DF, 760); T('while it’s warm', 112, 1150, 64, 620, DF, 760); x.fillStyle = G(0.6); T('Case study, 3 min', 112, 1222, 32, 500, BF); }
  else { x.fillStyle = G(0.68); box(x, 112, 960, 420, 34, 17); box(x, 112, 1020, 560, 22, 11); box(x, 112, 1062, 500, 22, 11); box(x, 112, 1104, 530, 22, 11); x.fillStyle = G(0.74); box(x, 720, 950, 190, 276, 24); }
  return c;
}
/* CRM cards: four anonymous rows of bars, and the one that matches */
function cardsBlank() {
  const w = 768, h = 400, c = cv(w, h * 4), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h * 4); x.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { const y = i * h; box(x, 40, y + 44, 240 + ((i * 67) % 150), 40, 20); x.globalAlpha = 0.6; box(x, 40, y + 108, 170 + ((i * 41) % 90), 20, 10); x.globalAlpha = 0.45; for (let k = 0; k < 3; k++) { box(x, 40, y + 214 + k * 50, 96, 16, 8); box(x, 260, y + 214 + k * 50, 190 + ((i * 53 + k * 71) % 210), 16, 8); } x.globalAlpha = 1; }
  return c;
}
function cardHit(who) {
  const w = 1152, h = 600, c = cv(w, h), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff';
  let px = 92; x.font = `650 ${px}px ${DF}`; while (widthOf(x, who.n + ', VP Sales', -px * 0.03) > w - 120 && px > 40) { px -= 4; x.font = `650 ${px}px ${DF}`; }
  line(x, who.n + ', VP Sales', 60, 142, -px * 0.03); x.font = `500 44px ${BF}`; x.globalAlpha = 0.75; x.fillText(who.c, 60, 208); x.globalAlpha = 1;
  [['Token', '7Kq9vR'], ['Deal stage', 'Evaluating'], ['Account owner', 'Sam']].forEach(([a, b], i) => { const y = 344 + i * 82; x.globalAlpha = 0.25; x.fillRect(60, y - 54, w - 120, 2); x.globalAlpha = 0.7; x.font = `500 38px ${BF}`; x.fillText(a, 60, y); x.globalAlpha = 1; x.font = `600 40px ${BF}`; x.fillText(b, 420, y); });
  return c;
}
CH.shapes = shapes; CH.poly = curve; CH.art = { cv, line, widthOf, word, page, PAGE, cardsBlank, cardHit, DF, BF }; CH.N = N;
})();
