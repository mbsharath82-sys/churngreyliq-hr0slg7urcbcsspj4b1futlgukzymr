/* Churnaut: liquid glass interface.
   Any element with data-g becomes a body of glass. The DOM only says where it should be;
   springs decide how the liquid gets there. */
(function () {
'use strict';
const { Spring, clamp, mix, damp } = window.CH;
/* bevel, roughness, tint, depth, merge distance, layer, fill, kind */
const PRE = {
  panel: { bv: 26, ro: 0.86, ti: 0.5, dp: 30, k: 0.01, l: 0 },
  slab: { bv: 34, ro: 0.62, ti: 0.36, dp: 44, k: 0.01, l: 0 },
  pill: { bv: 17, ro: 0.44, ti: 0.3, dp: 26, k: 26, l: 0 },
  field: { bv: 13, ro: 0.5, ti: 0.12, dp: 18, k: 0.01, l: 1 },
  btn: { bv: 15, ro: 0.3, ti: 0, dp: 20, k: 22, l: 1, fill: 1 },
  btn2: { bv: 15, ro: 0.3, ti: 0.22, dp: 24, k: 22, l: 1 },
  thumb: { bv: 14, ro: 0, ti: 0.16, dp: 20, k: 20, l: 1 },
  faq: { bv: 22, ro: 0.8, ti: 0.42, dp: 30, k: 30, l: 0 },
  lens: { bv: 38, ro: 0, ti: 0.03, dp: 34, k: 0.01, l: 0, kind: 3 },
  reed: { bv: 30, ro: 0.4, ti: 0.1, dp: 20, k: 0.01, l: 0, kind: 1 },
  block: { bv: 30, ro: 0, ti: 0, dp: 10, k: 0.01, l: 0, kind: 2 },
  rod: { bv: 16, ro: 0.2, ti: 0.14, dp: 26, k: 26, l: 0 },
};
const MAX = 28;

class Body {
  constructor(el) {
    this.el = el; this.p = { ...PRE[el.dataset.g] }; this.stage = el.closest('[data-stage]'); this.radius = null;
    this.x = new Spring(0, 260, 25); this.y = new Spring(0, 260, 25); this.w = new Spring(0, 230, 21); this.h = new Spring(0, 230, 21);
    this.on = new Spring(0, 90, 15); this.sq = new Spring(0, 320, 14); this.fill = new Spring(this.p.fill || 0, 34, 7.5); this.sl = new Spring(0, 60, 5);
    this.first = true; this.delay = +(el.dataset.d || 0); this.t = 0; this.shown = false;
    if (el.matches('a,button,[data-press]')) {
      el.addEventListener('pointerenter', () => { this.hov = 1; }); el.addEventListener('pointerleave', () => { this.hov = 0; this.dn = 0; });
      el.addEventListener('pointerdown', () => { this.dn = 1; }); addEventListener('pointerup', () => { if (this.dn) { this.dn = 0; this.sq.vel += 5; } });
      el.addEventListener('focus', () => { if (el.matches(':focus-visible')) this.hov = 1; }); el.addEventListener('blur', () => { this.hov = 0; });
    }
  }
  read() {
    const el = this.el, live = !el.hidden && (!this.stage || (this.stage.classList.contains('in') && !window.CH.st.veil)) && !el.closest('[hidden]');
    this.want = live; if (!live && this.on.v < 0.01) return;
    if (!live) return;                     /* keep the last place while evaporating */
    const r = el.getBoundingClientRect(); if (r.width < 1) { this.want = false; return; }
    this.r = r; if (this.radius === null || this.dirty) { this.radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0; this.dirty = false; }
  }
  step(dt) {
    if (this.want && !this.shown && document.documentElement.classList.contains('first')) { this.t = this.delay; this.on.snap(1); this.sq.vel += 4; } /* page load: take over from the CSS pills at full size */
    if (this.want && !this.shown) { this.t += dt; if (this.t < this.delay) return false; }
    if (!this.want) this.t = 0; this.shown = this.want;
    this.on.t = this.want ? 1 : 0; this.on.step(dt); if (this.on.v < 0.01 && !this.want) { this.on.snap(0); this.first = true; return false; }
    const r = this.r; if (!r) return false;
    this.sq.t = this.dn ? -1 : this.hov ? 0.55 : 0; this.sq.step(dt);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (this.first) { this.x.snap(cx); this.y.snap(cy); this.w.snap(r.width / 2); this.h.snap(r.height / 2); this.first = false; }
    this.x.t = cx; this.y.t = cy; this.w.t = r.width / 2; this.h.t = r.height / 2;
    this.x.step(dt); this.y.step(dt); this.w.step(dt); this.h.step(dt); this.fill.step(dt); this.sl.step(dt);
    return true;
  }
}

class Glass {
  constructor() { this.bodies = []; this.extra = []; this.n = 0; this.box = new Float32Array(MAX * 4); this.a = [1, 2, 3, 4].map(() => new Float32Array(MAX * 4)); }
  scan(root = document) { root.querySelectorAll('[data-g]').forEach(el => { if (!el._g) { el._g = new Body(el); this.bodies.push(el._g); } }); this.bodies.forEach(b => (b.dirty = true)); }
  put(cx, cy, w, h, r, p, o = {}) {
    if (this.n >= MAX) return; const i = this.n++ * 4, [A, B, C, D] = this.a, m = Math.min(w, h); if (m < 0.5) { this.n--; return; }
    const bv = Math.min(p.bv, m * 0.98), mg = bv * 1.7 + 30 + p.k;
    A.set([cx, cy, w, h], i); B.set([Math.min(r, m), p.k, bv, p.l], i); C.set([p.ro, p.ti, o.shade ?? 0.96, o.fill || 0], i); D.set([p.kind || 0, p.dp, o.en || 0, o.sl || 0], i);
    this.box.set([cx - w - mg, cy - h - mg, 2 * (w + mg), 2 * (h + mg)], i);
  }
  /* energy: how agitated the liquid is right now */
  step(dt, groundAt, energy) {
    this.n = 0; for (const b of this.bodies) b.read();
    for (const b of this.bodies) {
      if (!b.step(dt)) continue; const on = b.on.v, m = Math.min(b.w.v, b.h.v), s = b.sq.v, k = 1 - on;
      /* evaporate towards the spine of the shape; squash while pressed */
      const w = b.w.v * mix(0.82, 1, on) - k * m + s * 2.2, h = b.h.v - k * m + (s > 0 ? s * 1.4 : s * 2.4), g = groundAt(b.x.v, b.y.v);
      const sp = Math.abs(b.w.vel) + Math.abs(b.h.vel) + Math.abs(b.x.vel) + Math.abs(b.y.vel);
      b.g = g; this.put(b.x.v, b.y.v, w, h, Math.max(b.radius - k * m, 0), b.p, { shade: mix(0.06, 0.985, g), fill: b.fill.v, en: clamp(k * 1.2 + sp / 1400 + Math.abs(b.sq.vel) * 0.05 + energy * 0.5, 0, 1.6), sl: b.sl.v });
    }
    for (const e of this.extra) e(this, dt);
  }
}
window.CH.Glass = Glass; window.CH.PRE = PRE; window.CH.MAXG = MAX;
})();
