import { decryptBytes } from './crypto.js?v=4';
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
      const sub = box.dataset.vtt || '';
      if (/^[a-z0-9-]+$/.test(sub)) {
        try {
          const rs = await fetch(`data/videos/${sub}.bin`);
          if (rs.ok) {
            const vt = await decryptBytes(key, 'video:' + sub, await rs.arrayBuffer());
            const tr = document.createElement('track');
            tr.kind = 'subtitles'; tr.srclang = 'sk'; tr.label = 'Slovenčina'; tr.default = true;
            tr.src = URL.createObjectURL(new Blob([vt], { type: 'text/vtt' }));
            vidEl.append(tr);
          }
        } catch {}
      }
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
// .quiz = sada otázok. Otázka s výberom: <div class="q" data-correct="2"><p>..</p><ol><li>..</li></ol><div class="why">..</div></div>
// Doplňovačka: <div class="q" data-answer="hello|hello paket"><p>..</p><div class="why">..</div></div> (diakritika a veľké písmená nevadia)
// Viac úrovní: <div class="tests" data-mix="10,7,8"><div class="quiz" data-level="Úroveň 1" data-title="Základ" data-desc="..">..</div>..</div>
const norm = (x) => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9./:]+/g, ' ').replace(/\s+/g, ' ').trim();
const LEVEL_COLORS = ['#6fc29a', '#e9775f', '#a58be6', '#ec6a5e', '#4aa8e8', '#e8b04a'];

function readQuiz(box) {
  return [...box.querySelectorAll(':scope > .q')].map((q) => {
    const answers = q.dataset.answer != null ? q.dataset.answer.split('|').map((a) => a.trim()).filter(Boolean) : null;
    return {
      text: q.querySelector(':scope > p')?.innerHTML || '',
      opts: answers ? [] : [...q.querySelectorAll(':scope > ol > li')].map((li) => li.innerHTML),
      correct: Math.max(0, (+q.dataset.correct || 1) - 1),
      answers,
      tag: q.dataset.tag || '',
      why: q.querySelector('.why')?.innerHTML || '',
    };
  }).filter((q) => q.text && (q.answers ? q.answers.length : q.opts.length > 1));
}

// Spustí jeden test v koreňovom prvku. opts: { title, key (kam uložiť najlepší), back (fn alebo null), onDone }
function runQuiz(root, all, o) {
  let list, i, good, wrong, answered;
  const start = (src) => { list = shuffle(src.slice()); i = 0; good = 0; wrong = []; answered = false; ask(); };

  function head() {
    const top = el('div', 'qz-top');
    const l = el('div', 'l');
    if (o.back) { const b = txt('button', 'qz-link', '← úrovne'); b.type = 'button'; b.addEventListener('click', o.back); l.append(b); }
    if (o.title) l.append(txt('span', 'qz-name', o.title));
    l.append(txt('span', 'qz-pos', `${Math.min(i + 1, list.length)} / ${list.length}`));
    const r = el('div', 'r'); r.append(txt('span', 'okc', `${good} ✓`), txt('span', 'badc', `${wrong.length} ✗`));
    top.append(l, r);
    const segs = el('div', 'qz-segs');
    list.forEach((_, n) => { const s = document.createElement('i'); if (n < i) s.className = 'done'; else if (n === i) s.className = 'cur'; segs.append(s); });
    return [top, segs];
  }

  function nextBtn(fb) {
    const next = txt('button', 'btn', i + 1 < list.length ? 'Ďalej →' : 'Zobraziť výsledok');
    next.type = 'button';
    next.addEventListener('click', () => { i++; if (i < list.length) { answered = false; ask(); } else finish(); });
    fb.append(next);
    next.focus();
  }

  function ask() {
    const q = list[i];
    root.replaceChildren(...head());
    const tags = el('div', 'qz-tags');
    tags.append(txt('span', 'qz-tag on', q.answers ? 'Doplň' : 'Výber'));
    if (q.tag) tags.append(txt('span', 'qz-tag', q.tag));
    const h = el('p', 'qz-q', q.text);
    const fb = el('div', 'qz-fb'); fb.setAttribute('aria-live', 'polite');
    const mark = (ok) => { answered = true; if (ok) good++; else wrong.push(q); root.querySelector('.okc').textContent = `${good} ✓`; root.querySelector('.badc').textContent = `${wrong.length} ✗`; };
    let body;
    if (q.answers) {
      body = el('form', 'qz-fill');
      const inp = el('input'); inp.type = 'text'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = 'Napíš odpoveď…'; inp.setAttribute('aria-label', 'Odpoveď');
      const sb = txt('button', 'btn', 'Skontrolovať'); sb.type = 'submit';
      body.append(inp, sb);
      body.addEventListener('submit', (e) => {
        e.preventDefault();
        if (answered || !inp.value.trim()) return;
        const ok = q.answers.some((a) => norm(a) === norm(inp.value));
        mark(ok);
        inp.disabled = true; sb.remove();
        inp.classList.add(ok ? 'ok' : 'bad');
        const r = el('div', 'qz-ans ' + (ok ? 'ok' : 'bad'));
        r.append(txt('b', '', ok ? 'Správne.' : 'Nesprávne.'), document.createTextNode(' Odpoveď: '), txt('strong', '', q.answers[0]));
        fb.append(r);
        if (q.why) fb.append(el('div', 'qz-why', q.why));
        nextBtn(fb);
      });
      setTimeout(() => inp.focus({ preventScroll: true }), 0);
    } else {
      body = el('div', 'qz-opts');
      q.opts.forEach((op, n) => {
        const b = el('button', 'qz-opt');
        b.type = 'button';
        b.append(txt('span', 'k', String.fromCharCode(65 + n)), el('span', '', op));
        b.addEventListener('click', () => {
          if (answered) return;
          [...body.children].forEach((x, m) => { x.disabled = true; if (m === q.correct) x.classList.add('ok'); else if (m === n) x.classList.add('bad'); else x.classList.add('dim'); });
          mark(n === q.correct);
          if (q.why) fb.append(el('div', 'qz-why', q.why));
          nextBtn(fb);
        });
        body.append(b);
      });
    }
    const end = txt('button', 'qz-link qz-end', 'Ukončiť a vyhodnotiť'); end.type = 'button';
    end.addEventListener('click', () => { if (answered) i++; finish(); });
    root.append(tags, h, body, fb, end);
  }

  root.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.tagName === 'INPUT') return;
    const opts = root.querySelector('.qz-opts');
    const k = e.key.toUpperCase();
    let n = -1;
    if (/^[A-F]$/.test(k)) n = k.charCodeAt(0) - 65; else if (/^[1-6]$/.test(k)) n = +k - 1;
    if (opts && n >= 0 && opts.children[n] && !answered) { e.preventDefault(); opts.children[n].click(); }
  });

  function finish() {
    const done = Math.min(i, list.length);
    const pct = done ? Math.round(good / done * 100) : 0;
    let best = store.get(o.key, null);
    if (done && (!best || pct > best.p)) { best = { s: good, n: done, p: pct }; store.set(o.key, best); }
    o.onDone && o.onDone(best);
    root.replaceChildren();
    const res = el('div', 'qz-res');
    const ring = el('div', 'ring'); ring.style.setProperty('--p', pct); ring.append(txt('b', '', `${good}/${done}`));
    const msg = !done ? 'Nezodpovedal si nič.' : pct === 100 ? 'Výborne, bez chyby!' : pct >= 70 ? 'Dobrý výsledok.' : 'Ešte to treba prejsť.';
    res.append(ring, txt('h3', '', msg), txt('p', '', `Správne ${pct} %` + (done < list.length ? ` z ${done} zodpovedaných` : '')));
    if (best) res.append(txt('p', '', `Najlepšie: ${best.p ?? Math.round(best.s / best.n * 100)} %`));
    const acts = el('div', 'qz-acts');
    const again = txt('button', 'btn', 'Skúsiť znova'); again.type = 'button'; again.addEventListener('click', () => start(o.source ? o.source() : all));
    acts.append(again);
    if (wrong.length) { const w = txt('button', 'btn ghost', `Len chyby (${wrong.length})`); w.type = 'button'; const ws = wrong.slice(); w.addEventListener('click', () => start(ws)); acts.append(w); }
    if (o.back) { const b = txt('button', 'btn ghost', '← Úrovne'); b.type = 'button'; b.addEventListener('click', o.back); acts.append(b); }
    res.append(acts);
    if (wrong.length) {
      const ul = el('div', 'qz-miss'); ul.append(txt('h4', '', 'Chyby'));
      for (const q of wrong) { const d = el('div', 'm'); d.append(el('p', '', q.text), el('p', 'a', '→ ' + (q.answers ? q.answers[0] : q.opts[q.correct]))); ul.append(d); }
      res.append(ul);
    }
    root.append(res);
  }
  start(o.source ? o.source() : all);
}

function buildQuiz(box, lessonId, onBest) {
  const all = readQuiz(box);
  if (!all.length) { box.remove(); return; }
  const root = el('div', 'qz');
  box.replaceWith(root);
  runQuiz(root, all, { key: 'skola.best.' + lessonId, onDone: onBest });
}

function buildTests(box, lessonId, onBest) {
  const sets = [...box.querySelectorAll(':scope > .quiz')].map((q, n) => ({
    level: q.dataset.level || `Úroveň ${n + 1}`, title: q.dataset.title || `Test ${n + 1}`, desc: q.dataset.desc || '',
    color: LEVEL_COLORS[n % LEVEL_COLORS.length], qs: readQuiz(q), key: `skola.best.${lessonId}.${n}`,
  })).filter((s) => s.qs.length);
  if (!sets.length) { box.remove(); return; }
  const mix = (box.dataset.mix || '').split(',').map((x) => +x || 0);
  if (mix.some(Boolean)) {
    const parts = sets.map((s, n) => ({ s, k: Math.min(mix[n] || 0, s.qs.length) })).filter((p) => p.k);
    sets.push({
      level: 'Skúšobná písomka', title: 'Mix', color: LEVEL_COLORS[3], key: `skola.best.${lessonId}.mix`,
      desc: box.dataset.mixDesc || `${parts.reduce((a, p) => a + p.k, 0)} náhodných otázok: ` + parts.map((p) => `${p.k} × ${p.s.title}`).join(', ') + '.',
      qs: null, source: () => parts.flatMap((p) => shuffle(p.s.qs.slice()).slice(0, p.k)), n: parts.reduce((a, p) => a + p.k, 0),
    });
  }
  const root = el('div', 'qz-wrap');
  box.replaceWith(root);
  const report = () => {
    const all = sets.map((s) => store.get(s.key, null)).filter(Boolean);
    const top = all.length ? all.reduce((a, b) => (b.p > a.p ? b : a)) : null;
    if (top) store.set('skola.best.' + lessonId, top);
    onBest && onBest(top);
  };
  function menu() {
    root.replaceChildren();
    const g = el('div', 'qz-menu');
    for (const s of sets) {
      const c = el('button', 'qz-card'); c.type = 'button'; c.style.setProperty('--lc', s.color);
      const l = el('div', 'l');
      l.append(txt('span', 'lv', s.level), txt('span', 't', s.title), txt('span', 'd', s.desc));
      const r = el('div', 'r');
      const best = store.get(s.key, null);
      r.append(txt('b', '', String(s.qs ? s.qs.length : s.n)), txt('span', best ? 'bs' : '', best ? `najlepšie ${best.p ?? Math.round(best.s / best.n * 100)} %` : 'otázok'));
      c.append(l, r);
      c.addEventListener('click', () => {
        const run = el('div', 'qz'); root.replaceChildren(run);
        runQuiz(run, s.qs, { title: s.title, key: s.key, back: menu, source: s.source, onDone: report });
        root.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      g.append(c);
    }
    root.append(g, txt('p', 'qz-tip', 'Tip: pri výbere môžeš klikať alebo stláčať A – D (1 – 4), Enter = ďalšia otázka. Test môžeš kedykoľvek ukončiť a vyhodnotiť.'));
  }
  menu();
  report();
}

// ---------- lekcia ----------
export function renderLesson(app, lessonId, meta, subjectName, html, key, back) {
  const tpl = document.createElement('div');
  tpl.innerHTML = html;
  const intro = []; const secs = []; let cur = null;
  for (const n of [...tpl.childNodes]) {
    if (n.nodeType === 1 && n.tagName === 'H2') { cur = { title: n.textContent.trim(), nodes: [], video: n.hasAttribute('data-video') }; secs.push(cur); }
    else (cur ? cur.nodes : intro).push(n);
  }
  const used = new Set(['prehlad']);
  let numbered = 0;
  secs.forEach((s) => { let b = slug(s.title), id = b, c = 2; while (used.has(id)) id = b + '-' + c++; used.add(id); s.id = id; s.no = s.video ? '▶' : pad(++numbered); });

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
  const showBest = (b) => { best.textContent = b ? `Najlepší výsledok testu: ${b.p ?? Math.round(b.s / b.n * 100)} %` : ''; };
  showBest(store.get('skola.best.' + lessonId, null));
  views.append(ov);

  const order = [{ id: 'prehlad', title: 'Prehľad', no: '00' }, ...secs];
  secs.forEach((s) => {
    const v = el('section', 'view'); v.id = 'v-' + s.id;
    const h = el('h2'); h.append(txt('span', 'num', s.video ? '▶ Video' : `${s.no} / ${pad(numbered)}`), document.createTextNode(s.title));
    const body = el('div', 'body'); body.append(...s.nodes);
    s.subs = [...body.querySelectorAll('h3[data-toc]')].map((h3, k) => { h3.id = s.id + '--' + (k + 1); return { id: h3.id, title: h3.dataset.toc || h3.textContent.trim(), color: h3.dataset.color || '' }; });
    body.querySelectorAll('.video-block').forEach((b) => { const f = buildVideo(b, key); if (f) { if (!lazy.has(s.id)) lazy.set(s.id, []); lazy.get(s.id).push(f); } });
    body.querySelectorAll('.tests').forEach((t) => buildTests(t, lessonId, showBest));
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
    if (s.video) b.classList.add('vid');
    b.append(txt('span', 'no', s.no), document.createTextNode(s.title));
    toc.append(b);
    if (s.subs && s.subs.length) {
      const ul = el('div', 'subs'); ul.dataset.for = s.id;
      for (const x of s.subs) {
        const sb = el('button', 'sub'); sb.type = 'button'; sb.dataset.go = s.id; sb.dataset.sub = x.id;
        const dot = el('i'); if (x.color && /^#[0-9a-f]{3,6}$/i.test(x.color)) dot.style.background = x.color;
        sb.append(dot, document.createTextNode(x.title));
        ul.append(sb);
      }
      toc.append(ul);
    }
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
    toc.querySelectorAll('button:not(.sub)').forEach((b) => { b.classList.toggle('on', b.dataset.go === id); b.classList.toggle('seen', seen.has(b.dataset.go)); b.toggleAttribute('aria-current', b.dataset.go === id); });
    tiles.querySelectorAll('.tile').forEach((t) => { const s = seen.has(t.dataset.go); t.classList.toggle('seen', s); t.querySelector('.st').textContent = s ? 'prečítané' : ''; });
    toc.querySelectorAll('.subs').forEach((u) => { u.hidden = u.dataset.for !== id; });
    const on = toc.querySelector('button.on'); if (on && toc.scrollWidth > toc.clientWidth) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    window.scrollTo(0, 0);
    if (pendingSub) { const t = document.getElementById(pendingSub); pendingSub = null; if (t) t.scrollIntoView({ block: 'start' }); }
  }
  let pendingSub = null;
  const go = (id) => {
    const h = id === 'prehlad' ? '' : id;
    if (location.hash.slice(1) === h) show(id); else location.hash = h;
  };
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (!b) return; pendingSub = b.dataset.sub || null; go(b.dataset.go); });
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
