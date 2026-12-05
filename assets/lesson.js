import { decryptBytes } from './crypto.js?v=3';
// Vykreslí lekciu po obrazovkách: každý nadpis h2 je jedna obrazovka.
// V obsahu fungujú aj špeciálne bloky: .quiz (test) a .video-block (YouTube s kapitolami).

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t; return e; };
const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'cast';
const pad = (n) => String(n).padStart(2, '0');
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const parseT = (s) => { s = String(s || '0'); if (s.includes(':')) return s.split(':').reduce((a, p) => a * 60 + (+p || 0), 0); return +s || 0; };
const fmtT = (t) => `${Math.floor(t / 60)}:${pad(Math.floor(t % 60))}`;

// ---------- video ----------
// Dva druhy: data-yt (YouTube) a data-file (šifrované mp4 v data/videos/). Vráti funkciu na neskoršie načítanie alebo null.
function chaptersList(box, seek) {
  const chapters = [...box.querySelectorAll('li')].map((li) => ({ t: parseT(li.dataset.t), title: li.textContent.trim() }));
  if (!chapters.length) return null;
  const ol = el('ul', 'chapters');
  for (const c of chapters) {
    const li = document.createElement('li');
    const b = el('button');
    b.type = 'button';
    b.append(txt('span', 'tm', fmtT(c.t)), txt('span', '', c.title));
    b.addEventListener('click', () => seek(c.t));
    li.append(b); ol.append(li);
  }
  return ol;
}

function buildVideo(box, key) {
  if (box.dataset.file) return buildLocalVideo(box, key);
  buildYoutube(box);
  return null;
}

function buildLocalVideo(box, key) {
  const name = box.dataset.file || '';
  if (!/^[a-z0-9-]+$/.test(name)) { box.remove(); return null; }
  const wrap = el('div', 'vid');
  const v = el('div', 'video');
  const msg = txt('div', 'vid-msg', 'Načítavam video…');
  v.append(msg);
  wrap.append(v);
  let vidEl = null;
  const seek = (t) => { if (!vidEl) return; vidEl.currentTime = t; vidEl.play().catch(() => {}); v.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  const ch = chaptersList(box, seek);
  if (ch) wrap.append(ch);
  box.replaceWith(wrap);
  let started = false;
  return async () => {
    if (started) return; started = true;
    try {
      const r = await fetch(`data/videos/${name}.bin`);
      if (!r.ok) throw new Error(r.status);
      const plain = await decryptBytes(key, 'video:' + name, await r.arrayBuffer());
      vidEl = document.createElement('video');
      vidEl.controls = true; vidEl.playsInline = true; vidEl.preload = 'metadata';
      vidEl.setAttribute('aria-label', box.dataset.title || 'Video');
      vidEl.src = URL.createObjectURL(new Blob([plain], { type: 'video/mp4' }));
      v.replaceChildren(vidEl);
    } catch { msg.textContent = 'Video sa nepodarilo načítať.'; }
  };
}

function buildYoutube(box) {
  const id = box.dataset.yt || '';
  if (!/^[\w-]{11}$/.test(id)) { box.remove(); return; }
  const chapters = [...box.querySelectorAll('li')].map((li) => ({ t: parseT(li.dataset.t), title: li.textContent.trim() }));
  const wrap = el('div', 'vid');
  const v = el('div', 'video');
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
  f.title = box.dataset.title || 'Video';
  f.loading = 'lazy';
  f.allow = 'encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true;
  v.append(f);
  wrap.append(v);
  const cmd = (func, args = []) => f.contentWindow && f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  if (chapters.length) {
    const ol = el('ul', 'chapters');
    for (const c of chapters) {
      const li = document.createElement('li');
      const b = el('button');
      b.type = 'button';
      b.append(txt('span', 'tm', fmtT(c.t)), txt('span', '', c.title));
      b.addEventListener('click', () => { cmd('seekTo', [c.t, true]); cmd('playVideo'); v.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
      li.append(b); ol.append(li);
    }
    wrap.append(ol);
  }
  const a = txt('a', 'vid-link', 'Otvoriť na YouTube ↗');
  a.href = `https://youtu.be/${id}`; a.target = '_blank'; a.rel = 'noopener noreferrer';
  wrap.append(a);
  box.replaceWith(wrap);
}

// ---------- test ----------
function buildQuiz(box, lessonId, onBest) {
  const all = [...box.querySelectorAll(':scope > .q')].map((q) => ({
    text: q.querySelector('p')?.innerHTML || '',
    opts: [...q.querySelectorAll('ol > li')].map((li) => li.innerHTML),
    correct: Math.max(0, (+q.dataset.correct || 1) - 1),
    why: q.querySelector('.why')?.innerHTML || '',
  })).filter((q) => q.text && q.opts.length > 1);
  if (!all.length) { box.remove(); return; }
  const root = el('div', 'qz');
  box.replaceWith(root);
  let list, i, score, wrong;

  const start = (src) => { list = shuffle(src.slice()); i = 0; score = 0; wrong = []; ask(); };

  function ask() {
    const q = list[i];
    root.replaceChildren();
    const top = el('div', 'qz-top');
    top.append(txt('span', '', `Otázka ${i + 1} / ${list.length}`), txt('span', '', `správne ${score}`));
    const bar = el('div', 'qz-bar'); const fill = document.createElement('i'); fill.style.width = (i / list.length * 100) + '%'; bar.append(fill);
    const h = el('p', 'qz-q', q.text);
    const opts = el('div', 'qz-opts');
    const fb = el('div'); fb.setAttribute('aria-live', 'polite');
    q.opts.forEach((o, n) => {
      const b = el('button', 'qz-opt');
      b.type = 'button';
      b.append(txt('span', 'k', String.fromCharCode(65 + n)), el('span', '', o));
      b.addEventListener('click', () => {
        [...opts.children].forEach((x, m) => { x.disabled = true; if (m === q.correct) x.classList.add('ok'); else if (m === n) x.classList.add('bad'); else x.classList.add('dim'); });
        if (n === q.correct) score++; else wrong.push(q);
        if (q.why) fb.append(el('div', 'qz-why', q.why));
        const next = el('button', 'btn', i + 1 < list.length ? 'Ďalej →' : 'Zobraziť výsledok');
        next.type = 'button';
        next.addEventListener('click', () => { i++; if (i < list.length) ask(); else finish(); });
        fb.append(next);
        next.focus();
      });
      opts.append(b);
    });
    root.append(top, bar, h, opts, fb);
  }

  function finish() {
    const pct = Math.round(score / list.length * 100);
    const prev = store.get('skola.best.' + lessonId, null);
    let best = prev;
    if (!prev || score / list.length > prev.s / prev.n) { best = { s: score, n: list.length }; store.set('skola.best.' + lessonId, best); }
    onBest && onBest(best);
    root.replaceChildren();
    const res = el('div', 'qz-res');
    const ring = el('div', 'ring'); ring.style.setProperty('--p', pct); ring.append(txt('b', '', `${score}/${list.length}`));
    const msg = pct === 100 ? 'Výborne, bez chyby!' : pct >= 70 ? 'Dobrý výsledok.' : 'Ešte to treba prejsť.';
    res.append(ring, txt('h3', '', msg), txt('p', '', `Správne ${pct} %`), txt('p', '', `Najlepší výsledok: ${best.s} / ${best.n}`));
    const acts = el('div', 'qz-acts');
    const again = el('button', 'btn', 'Skúsiť znova'); again.type = 'button'; again.addEventListener('click', () => start(all));
    acts.append(again);
    if (wrong.length) { const w = el('button', 'btn ghost', `Len chyby (${wrong.length})`); w.type = 'button'; const ws = wrong.slice(); w.addEventListener('click', () => start(ws)); acts.append(w); }
    res.append(acts); root.append(res);
  }
  start(all);
}

// ---------- lekcia ----------
export function renderLesson(app, lessonId, meta, subjectName, html, key, back) {
  const tpl = document.createElement('div');
  tpl.innerHTML = html;
  const intro = []; const secs = []; let cur = null;
  for (const n of [...tpl.childNodes]) {
    if (n.nodeType === 1 && n.tagName === 'H2') { cur = { title: n.textContent.trim(), nodes: [] }; secs.push(cur); }
    else (cur ? cur.nodes : intro).push(n);
  }
  const used = new Set(['prehlad']);
  secs.forEach((s, k) => { let b = slug(s.title), id = b, c = 2; while (used.has(id)) id = b + '-' + c++; used.add(id); s.id = id; s.no = pad(k + 1); });

  app.innerHTML = `<div class="lesson"><nav class="toc" aria-label="Obsah"></nav><article class="art"><div class="views"></div></article></div>`;
  const root = app.querySelector('.lesson');
  const accent = /^[a-z0-9-]+$/.test(meta.subject) ? `var(--c-${meta.subject}, #888)` : '#888';
  root.style.setProperty('--accent', accent);
  const toc = root.querySelector('.toc');
  const views = root.querySelector('.views');
  const seen = new Set(store.get('skola.seen.' + lessonId, []));
  const markSeen = (id) => { if (id === 'prehlad' || seen.has(id)) return; seen.add(id); store.set('skola.seen.' + lessonId, [...seen]); };

  const lazy = new Map();
  // prehľad
  const ov = el('section', 'view'); ov.id = 'v-prehlad';
  const eb = txt('div', 'eyebrow', [subjectName, meta.kind, meta.tag].filter(Boolean).join(' · '));
  const h1 = txt('h1', '', meta.title);
  ov.append(eb, h1);
  if (meta.desc) ov.append(txt('p', 'lead', meta.desc));
  if (intro.some((n) => n.nodeType === 1 || (n.textContent || '').trim())) { const b = el('div', 'body'); b.append(...intro); ov.append(b); }
  const tiles = el('div', 'tiles');
  const best = el('p', 'best');
  const showBest = (b) => { best.textContent = b ? `Najlepší výsledok testu: ${b.s} / ${b.n}` : ''; };
  showBest(store.get('skola.best.' + lessonId, null));
  views.append(ov);

  const order = [{ id: 'prehlad', title: 'Prehľad', no: '00' }, ...secs];
  secs.forEach((s) => {
    const v = el('section', 'view'); v.id = 'v-' + s.id;
    const h = el('h2'); h.append(txt('span', 'num', `${s.no} / ${pad(secs.length)}`), document.createTextNode(s.title));
    const body = el('div', 'body'); body.append(...s.nodes);
    body.querySelectorAll('.video-block').forEach((b) => { const f = buildVideo(b, key); if (f) { if (!lazy.has(s.id)) lazy.set(s.id, []); lazy.get(s.id).push(f); } });
    body.querySelectorAll('.quiz').forEach((q) => buildQuiz(q, lessonId, showBest));
    v.append(h, body);
    const pg = el('div', 'pager'); pg.dataset.id = s.id; v.append(pg);
    views.append(v);
    const t = el('button', 'tile'); t.type = 'button'; t.dataset.go = s.id;
    t.append(txt('span', 'no', s.no), txt('span', 't', s.title), txt('span', 'st', ''));
    tiles.append(t);
  });
  if (secs.length) ov.append(tiles);
  ov.append(best);
  const ovPager = el('div', 'pager'); ovPager.dataset.id = 'prehlad'; ov.append(ovPager);

  order.forEach((s) => {
    const b = el('button'); b.type = 'button'; b.dataset.go = s.id;
    b.append(txt('span', 'no', s.no), document.createTextNode(s.title));
    toc.append(b);
  });

  const pagerBtn = (cls, label, target) => {
    const b = el('button', cls); b.type = 'button'; b.dataset.go = target.id;
    b.append(txt('small', '', label), txt('span', '', target.title));
    return b;
  };
  views.querySelectorAll('.pager').forEach((pg) => {
    const k = order.findIndex((s) => s.id === pg.dataset.id);
    if (k > 0) pg.append(pagerBtn('pv', '← Späť', order[k - 1]));
    if (k < order.length - 1) pg.append(pagerBtn('nx', 'Ďalej →', order[k + 1]));
  });

  function show(id) {
    if (!order.some((s) => s.id === id)) id = 'prehlad';
    document.title = (id === 'prehlad' ? '' : order.find((s) => s.id === id).title + ' · ') + meta.title;
    views.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'v-' + id));
    markSeen(id);
    (lazy.get(id) || []).forEach((f) => f()); lazy.delete(id);
    toc.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.go === id); b.classList.toggle('seen', seen.has(b.dataset.go)); b.toggleAttribute('aria-current', b.dataset.go === id); });
    tiles.querySelectorAll('.tile').forEach((t) => { const s = seen.has(t.dataset.go); t.classList.toggle('seen', s); t.querySelector('.st').textContent = s ? 'prečítané' : ''; });
    const on = toc.querySelector('button.on'); if (on && toc.scrollWidth > toc.clientWidth) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    window.scrollTo(0, 0);
  }
  const go = (id) => {
    const h = id === 'prehlad' ? '' : id;
    if (location.hash.slice(1) === h) show(id); else location.hash = h;
  };
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  addEventListener('hashchange', () => show(location.hash.slice(1) || 'prehlad'));
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.closest('.qz'))) return;
    const cur = views.querySelector('.view.on')?.id.slice(2) || 'prehlad';
    const k = order.findIndex((s) => s.id === cur);
    if (e.key === 'ArrowRight' && k < order.length - 1) go(order[k + 1].id);
    if (e.key === 'ArrowLeft' && k > 0) go(order[k - 1].id);
  });
  show(location.hash.slice(1) || 'prehlad');
}
