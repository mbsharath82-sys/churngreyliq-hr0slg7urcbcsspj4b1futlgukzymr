/* Churnaut: content and controls. Works with or without the WebGL stage. */
(function () {
'use strict';
const CH = window.CH, root = document.documentElement, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = { get(k) { try { return localStorage.getItem('ch-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('ch-' + k, v); } catch {} } };
const who = { n: 'Maya', c: 'Northwind' }, st = (CH.st = { who, view: 0, cur: 'top', beat: 0, chan: 0, plan: 1, score: 0, veil: false, touched: 0 });
const bus = (CH.bus = new EventTarget()), emit = (n, d) => bus.dispatchEvent(new CustomEvent(n, { detail: d }));
const fmt = (CH.fmt = s => s.replace(/\{n\}/g, who.n).replace(/\{c\}/g, who.c));
const say = t => { $('#live').textContent = t; };
root.classList.add('js');

/* a tokenised link can prefill the demo: ?to=Maya&co=Northwind */
try { const q = new URLSearchParams(location.search), clean = (s, m) => (s || '').replace(/[^\p{L}\p{N} .&'’-]/gu, '').trim().slice(0, m); const a = clean(q.get('to'), 12), b = clean(q.get('co'), 16); if (a) who.n = a; if (b) who.c = b; } catch {}

/* ---------- copy that knows who it is for ---------- */
const mob = () => innerWidth < 760;
CH.lines = (el, v) => { const d = el.dataset, m = mob(); const s = v ? (m && d.bm) || d.b || (m && d.am) || d.a : (m && d.am) || d.a; return fmt(s).split('|'); };
function paint() {
  $$('[data-gl]').forEach(el => { el.replaceChildren(...CH.lines(el, st.view).flatMap((t, i) => { const s = document.createElement('span'); s.className = 'l'; s.textContent = t; return i ? [document.createTextNode(' '), s] : [s]; })); });
  $$('p[data-a]').forEach(el => { el.textContent = fmt(st.view && el.dataset.b ? el.dataset.b : el.dataset.a); });
  $$('[data-who]').forEach(el => { el.textContent = fmt(el.dataset.who); });
  $$('[data-n]').forEach(el => { el.textContent = who.n; });
  emit('text');
}
CH.paint = paint;

/* ---------- liquid thumbs ---------- */
const place = (CH.place = (thumb, el) => { if (!thumb || !el) return; thumb.style.left = el.offsetLeft + 'px'; thumb.style.width = el.offsetWidth + 'px'; });
$$('.thumb').forEach(t => { t.dataset.g = 'thumb'; });
const rail = $('.rail'), railA = $$('.rail a'), rthumb = $('[data-thumb]'), vthumb = $('[data-vthumb]'), sthumb = $('[data-sthumb]'), cthumb = $('[data-cthumb]'), pthumb = $('[data-pthumb]');
const steps = $$('.steps button'), tabs = $$('.tabs button'), pd = $$('.pdots button');
let hoverA = null;
function thumbs() {
  const id = '#' + st.cur, a = hoverA || railA.find(x => x.getAttribute('href') === id);
  rthumb.hidden = !a; place(rthumb, a); place(vthumb, $(st.view ? '.v1' : '.v0')); place(sthumb, steps[st.beat]); place(cthumb, tabs[st.chan]); place(pthumb, pd[st.plan]);
}
railA.forEach(a => { a.addEventListener('pointerenter', () => { hoverA = a; thumbs(); }); a.addEventListener('focus', () => { hoverA = a; thumbs(); }); a.addEventListener('blur', () => { hoverA = null; thumbs(); }); });
rail.addEventListener('pointerleave', () => { hoverA = null; thumbs(); });
CH.thumbs = thumbs;

CH.setCur = id => { if (id === st.cur) return; st.cur = id; railA.forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + id)); thumbs(); emit('cur', id); };
CH.setBeat = i => { if (i === st.beat) return; st.beat = i; steps.forEach((b, k) => b.setAttribute('aria-current', k === i ? 'step' : 'false')); thumbs(); };
const caps = ['Cold sequences and one-to-one email.', 'Links in LinkedIn messages.', 'Links inside a PDF deck, wherever it’s opened.', 'Newsletters such as Substack and Mailchimp.', 'Short messages by SMS or WhatsApp.'];
CH.setChan = i => { if (i === st.chan) return; st.chan = i; tabs.forEach((b, k) => { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; }); $('#chan-p').textContent = caps[i]; $('#chan-p').setAttribute('aria-labelledby', 'ct' + i); thumbs(); };
CH.setPlan = i => { if (i === st.plan) return; st.plan = i; pd.forEach((b, k) => b.setAttribute('aria-current', k === i)); $$('.plan').forEach((p, k) => p.classList.toggle('on', k === i)); $('#plans').style.setProperty('--p', i); thumbs(); emit('plan', i); };
$$('.plan').forEach((p, i) => { p.classList.toggle('on', i === 1); p.addEventListener('pointerenter', () => { if (!mob()) CH.setPlan(i); }); p.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) CH.setPlan(i); }); });
pd.forEach((b, i) => b.addEventListener('click', () => { CH.setPlan(i); }));
{ /* swipe between plans on small screens */
  let sx = null; const el = $('#plans'); el.addEventListener('pointerdown', e => { sx = e.clientX; }); addEventListener('pointerup', e => { if (sx === null) return; const d = e.clientX - sx; sx = null; if (mob() && Math.abs(d) > 44) CH.setPlan(CH.clamp(st.plan - Math.sign(d), 0, 2)); }); addEventListener('pointercancel', () => (sx = null));
}
steps.forEach((b, i) => b.addEventListener('click', () => emit('beat', i)));
tabs.forEach((b, i) => { b.addEventListener('click', () => emit('chan', i)); b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = (i + d + 5) % 5; tabs[n].focus({ preventScroll: true }); emit('chan', n); }); });

/* ---------- prospect inputs ---------- */
const inN = $('#who-n'), inC = $('#who-c'); inN.value = who.n; inC.value = who.c;
const size = () => [inN, inC].forEach(i => { i.style.width = Math.max(2.4, i.value.length * 0.64 + 1.5) + 'em'; });
let tm; const typed = () => { who.n = inN.value.trim() || 'Maya'; who.c = inC.value.trim() || 'Northwind'; st.touched = 1; size(); clearTimeout(tm); tm = setTimeout(() => { paint(); thumbs(); }, 90); };
[inN, inC].forEach(i => { i.addEventListener('input', typed); i.addEventListener('focus', () => i.select()); }); size();
$('#who').addEventListener('submit', e => { e.preventDefault(); document.activeElement.blur(); setView(1); });

/* ---------- stranger / prospect ---------- */
const view = $('#view');
function setView(v, quiet) { if (st.view === v) return; const go = () => { st.view = v; view.setAttribute('aria-checked', !!v); root.classList.toggle('you', !!v); paint(); thumbs(); }; CH.cut && !quiet ? CH.cut(go, view) : go(); say(v ? `Showing the version for ${who.n}` : 'Showing the version strangers see'); }
view.addEventListener('click', () => setView(st.view ? 0 : 1)); CH.setView = setView;

/* ---------- menu, veil and focus ---------- */
const menu = $('#menu'), burger = $('#burger'), dlg = $('#dlg'); let last;
const veil = on => { st.veil = on; root.classList.toggle('veil', on); $('#main').inert = on; };
const trap = (box, e) => { const f = $$('a[href],button,input', box).filter(x => x.offsetParent !== null && !x.disabled); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } };
function setMenu(on) { menu.hidden = !on; burger.setAttribute('aria-expanded', on); $('#burger-t').textContent = on ? 'Close' : 'Menu'; veil(on); if (on) $('a', menu).focus({ preventScroll: true }); }
burger.addEventListener('click', () => setMenu(menu.hidden));
menu.addEventListener('click', e => { if (e.target === menu) setMenu(false); });
menu.addEventListener('keydown', e => { if (e.key === 'Tab') trap(menu, e); });

/* ---------- book a demo ---------- */
let plan = '';
function setDlg(on, from) { if (on) { last = from || document.activeElement; if (!menu.hidden) setMenu(false); } dlg.hidden = !on; veil(on); if (on) { st.booked = 1; $('#dlg-t').textContent = plan ? `Book a demo of ${plan}` : 'Book a demo'; setTimeout(() => $('#bk-n').focus({ preventScroll: true }), 60); } else last && last.focus({ preventScroll: true }); }
$$('[data-book]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); plan = b.dataset.book; setDlg(true, b); }));
$('#dlg-x').addEventListener('click', () => setDlg(false)); dlg.addEventListener('pointerdown', e => { if (e.target === dlg) setDlg(false); });
dlg.addEventListener('keydown', e => { if (e.key === 'Tab') trap(dlg, e); });
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!dlg.hidden) setDlg(false); else if (!menu.hidden) { setMenu(false); burger.focus(); } });
$('#bk').addEventListener('submit', e => {
  e.preventDefault(); const n = $('#bk-n').value.trim(), m = $('#bk-e'), x = $('#bk-x'), crm = ($('input[name=crm]:checked') || {}).value;
  if (!/^\S+@\S+\.\S+$/.test(m.value.trim())) { x.textContent = 'Enter a work email so we can reply.'; m.setAttribute('aria-invalid', 'true'); m.focus(); return; }
  x.textContent = ''; m.removeAttribute('aria-invalid');
  const body = ['Hi Churnaut,', '', 'I’d like to book a demo.', '', n && 'Name: ' + n, 'Email: ' + m.value.trim(), crm && 'CRM: ' + crm, plan && 'Plan: ' + plan].filter(v => v !== false && v !== undefined && v !== '' || v === '').join('\n');
  location.href = 'mailto:contact@churnaut.com?subject=' + encodeURIComponent('Demo request') + '&body=' + encodeURIComponent(body);
});
const copy = async (t, b, ok) => { const o = b.textContent; try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); try { document.execCommand('copy'); } catch {} a.remove(); } b.textContent = ok; say(ok); setTimeout(() => (b.textContent = o), 1600); };
$('#cpmail').addEventListener('click', e => copy('contact@churnaut.com', e.target, 'Copied'));
$('#copy').addEventListener('click', e => copy('<script src="churnaut.js" data-site="your-id"></' + 'script>', e.target, 'Copied'));

/* ---------- FAQ: one slab of glass that parts around the answer ---------- */
const qs = $$('#qs .q');
qs.forEach(q => { const b = $('button', q); b.addEventListener('click', () => { const on = b.getAttribute('aria-expanded') !== 'true'; qs.forEach(o => { const me = o === q && on; $('button', o).setAttribute('aria-expanded', me); o.classList.toggle('open', me); }); if (on) st.faq = (st.faq || new Set()).add(b.id); }); });

/* ---------- Scout: a score made only from this visit ---------- */
const names = { top: 'Intro', problem: 'Problem', how: 'How', channels: 'Channels', compare: 'Compare', scout: 'Scout', setup: 'Setup', pricing: 'Pricing', faq: 'FAQ' }, dwell = {}, rods = $('#rods');
Object.keys(names).forEach(k => { dwell[k] = 0; const d = document.createElement('div'); d.className = 'rod'; d.innerHTML = `<i data-g="rod"></i><span>${names[k]}</span>`; rods.append(d); });
const rodI = $$('.rod i'), t0 = Date.now(), sec = s => (s < 60 ? Math.round(s) + 's' : Math.floor(s / 60) + 'm ' + Math.round(s % 60) + 's');
function scout() {
  if (document.hidden) return; if (st.cur in dwell) dwell[st.cur] += 0.5;
  const tot = Object.values(dwell).reduce((a, b) => a + b, 0), seen = Object.values(dwell).filter(v => v > 1).length, faq = st.faq ? st.faq.size : 0;
  const sc = Math.min(99, Math.round(seen * 5 + Math.min(tot, 120) * 0.22 + Math.min(dwell.pricing, 25) * 1.1 + faq * 4 + (st.touched ? 6 : 0) + (st.booked ? 14 : 0)));
  if (sc !== st.score) { st.score = sc; $('#score').textContent = sc; emit('score', sc); }
  const top = Object.entries(dwell).filter(([k]) => k !== 'scout').sort((a, b) => b[1] - a[1]), mx = Math.max(6, ...Object.values(dwell));
  Object.keys(names).forEach((k, i) => { rodI[i].style.height = 16 + 84 * Math.min(1, dwell[k] / mx) + '%'; });
  const label = sc < 25 ? 'A quick look so far.' : sc < 50 ? 'Someone is warming up.' : sc < 75 ? 'This visit looks serious.' : 'High intent. Reach out today.';
  if ($('#sc-say').textContent !== label) $('#sc-say').textContent = label;
  const bits = [`${sec((Date.now() - t0) / 1000)} on site, longest on ${names[top[0][0]]}.`]; if (dwell.pricing > 1) bits.push(`Pricing for ${sec(dwell.pricing)}.`); if (faq) bits.push(`${faq} FAQ ${faq > 1 ? 'answers' : 'answer'} opened.`); if (st.touched) bits.push('Typed a prospect’s name.'); if (st.booked) bits.push('Opened the demo form.');
  const w = bits.join(' '); if ($('#sc-why').textContent !== w) $('#sc-why').textContent = w;
}
setInterval(scout, 500); CH.scout = scout;

/* ---------- anchors, motion preference, flat mode ---------- */
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a || a.matches('[data-book]')) return; const id = a.getAttribute('href').slice(1); if (!menu.hidden) setMenu(false); if (CH.goto) { e.preventDefault(); CH.goto(id, a); try { history.replaceState(null, '', '#' + id); } catch {} } });
const calm = store.get('calm') === '1' || (store.get('calm') === null && matchMedia('(prefers-reduced-motion: reduce)').matches);
CH.calm = calm; $$('[data-calm]').forEach(b => { b.textContent = calm ? 'Turn motion on' : 'Turn motion off'; b.addEventListener('click', () => { store.set('calm', calm ? '0' : '1'); location.reload(); }); });
CH.flat = () => {
  root.classList.remove('gl', 'first', 'ready'); root.classList.add('flat'); $$('[data-stage]').forEach(s => s.classList.add('in'));
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) CH.setCur(x.target.id); }), { rootMargin: '-45% 0px -50% 0px' }); $$('main > section').forEach(s => io.observe(s));
  bus.addEventListener('chan', e => CH.setChan(e.detail)); addEventListener('resize', () => { paint(); thumbs(); }); thumbs();
};
paint(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(thumbs);
})();
