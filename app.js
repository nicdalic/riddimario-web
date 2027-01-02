// Riddimario — archivio dei riddim. Codice semplice, senza librerie.
'use strict';
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
const FOLD = { 'ø': 'o', 'ł': 'l', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i' };
// gli apostrofi si tolgono senza lasciare spazi: «Don't», «Dont» e «Don_t» (nomi dei file) sono la stessa parola
const norm = s => String(s ?? '').replace(/[’'‘ʼ`´]/g, '').replace(/([a-z])_(t|s|m|d|ll|re|ve)(?![a-z0-9])/gi, '$1$2').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[øłßæœđðþı]/g, c => FOLD[c])
  // sigle puntate tutte attaccate: «T.O.K.» = «tok», come lo scrivono Apple Music e i nomi dei file
  .replace(/\b(?:[a-z0-9]\.){2,}[a-z0-9]?\.?/g, m => m.replace(/\./g, '')).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
/* ---------- lingua ---------- */
// L(italiano, inglese) sceglie il testo; plur traduce da solo i nomi che si contano (dizionario NOUN). I testi fissi della pagina
// hanno la versione inglese in data-en (e data-en-placeholder, data-en-aria-label): li applica applyLang.
let LANG = 'it';
const L = (it, en) => LANG === 'en' ? en : it;
const loc = () => L('it-IT', 'en-GB');
const NF = {};
const fmt = n => {
  if (!NF[LANG]) { try { NF[LANG] = new Intl.NumberFormat(loc(), { useGrouping: 'always' }); } catch (e) { NF[LANG] = new Intl.NumberFormat(loc()); } }
  return NF[LANG].format(Number(n || 0));
};
const NOUN = {
  'brano': ['tune', 'tunes'], 'riddim': ['riddim', 'riddims'], 'riddim trovato': ['riddim found', 'riddims found'], 'brano trovato': ['matching tune', 'matching tunes'],
  'versione': ['version', 'versions'], 'ascolto': ['play', 'plays'], 'brano confermato': ['tune confirmed', 'tunes confirmed'], 'attribuzione corretta': ['credit corrected', 'credits corrected'],
  'persona o gruppo': ['person or group', 'people and groups'], 'brano come artista': ['tune as artist', 'tunes as artist'], 'brano prodotto': ['tune produced', 'tunes produced'],
  'riddim prodotto': ['riddim produced', 'riddims produced'], 'salto di tempo': ['tempo jump', 'tempo jumps'], 'brano riconosciuto': ['tune recognised', 'tunes recognised'],
  'riddim coperto': ['riddim covered', 'riddims covered'], 'file audio': ['audio file', 'audio files'], 'file non leggibile': ['file could not be read', 'files could not be read'], 'tuo file': ['file of yours', 'files of yours'],
  'set': ['set', 'sets'], 'preferito': ['favourite', 'favourites'], 'brano aggiunto': ['tune added', 'tunes added'], 'anno': ['year', 'years'],
  'attribuzione è stata corretta': ['credit has been corrected', 'credits have been corrected'], 'brano è segnato': ['tune is marked', 'tunes are marked']
};
const noun = (n, one, many) => LANG === 'en' && NOUN[one] ? NOUN[one][n === 1 ? 0 : 1] : n === 1 ? one : many;
const plur = (n, one, many) => `${fmt(n)} ${noun(n, one, many)}`;
const quot = x => L(`«${x}»`, `“${x}”`);
// testo di un elemento nelle due lingue: resta giusto anche quando si cambia lingua
function setBoth(el, it, en) { el._it = it; el.dataset.en = en; el.innerHTML = L(it, en); }
function applyLang() {
  document.documentElement.lang = LANG;
  for (const el of document.querySelectorAll('[data-en]')) { if (el._it === undefined) el._it = el.innerHTML; el.innerHTML = L(el._it, el.dataset.en); }
  for (const a of ['placeholder', 'aria-label', 'alt']) for (const el of document.querySelectorAll(`[data-en-${a}]`)) {
    const k = '_it_' + a;
    if (el[k] === undefined) el[k] = el.getAttribute(a);
    el.setAttribute(a, L(el[k], el.getAttribute('data-en-' + a)));
  }
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === LANG));
}
const icon = k => `<svg class="i" aria-hidden="true"><use href="#i-${k}"/></svg>`;
// parole della ricerca: tutte devono comparire, in qualsiasi ordine («teng sleng», «sizzla kalonji»); «&» e «and» non contano
const qWords = q => { const w = q.split(' ').filter(x => x && x !== 'and'); return w.length ? w : q.split(' ').filter(Boolean); };
const hasAll = (ws, hay) => ws.every(w => hay.includes(w));
const AUDIO_RE = /\.(mp3|m4a|aac|alac|mp4|flac|wav|aif|aiff|ogg|opus)$/i;

/* ---------- memoria locale ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('rm.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    const put = () => localStorage.setItem('rm.' + k, JSON.stringify(v));
    try { put(); return; } catch (e) { /* spazio pieno o non disponibile */ }
    if (k === 'prev' || k === 'prevOrder') return;
    // le anteprime ricordate si possono ricercare: si tolgono per far posto ai dati dell'utente
    try { localStorage.removeItem('rm.prev'); localStorage.removeItem('rm.prevOrder'); put(); return; } catch (e) { /* memoria bloccata */ }
    if (store.warned || !['fav', 'sets', 'rk', 'pick', 'tfix', 'styleFix'].includes(k)) return;
    store.warned = true;
    setTimeout(() => toast(L('Questo browser non conserva i dati: set e preferiti si perdono quando chiudi la pagina. Salvane una copia dalla pagina <a href="#libreria">Libreria</a>.', 'This browser is not keeping your data: sets and favourites are lost when you close the page. Save a copy from the <a href="#libreria">Library</a> page.'), 9000), 1800);
  }
};
// valori ricordati: si tengono solo le voci note e del tipo giusto
const sane = (def, v) => { const o = { ...def }; if (v && typeof v === 'object') for (const k in def) if (typeof v[k] === typeof def[k] && Array.isArray(v[k]) === Array.isArray(def[k]) && v[k] !== null) o[k] = v[k]; return o; };
const cleanSets = l => (Array.isArray(l) ? l : []).filter(x => x && typeof x.id === 'string' && Array.isArray(x.items))
  .map(x => ({ id: x.id, name: String(x.name || 'Set').slice(0, 120), items: [...new Set(x.items.map(Number).filter(Number.isFinite))] }))
  .filter((x, i, a) => a.findIndex(y => y.id === x.id) === i);
// lingua: indirizzo con ?lang=en, poi la scelta fatta in precedenza, poi quella del browser
LANG = (() => {
  const u = (/[?&]lang=(it|en)\b/.exec(location.search) || [])[1], k = store.get('lang', '');
  return u || (k === 'it' || k === 'en' ? k : /^it\b/i.test(navigator.language || '') ? 'it' : 'en');
})();
const idb = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('riddimario', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('bloccato'));
    } catch (e) { rej(e); }
  }));
  // se il browser non risponde (succede in Safari e nei riquadri), dopo qualche secondo si va avanti senza
  const limit = (pr, ms) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error('tempo scaduto')), ms))]);
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('kv', mode);
      const q = fn(t.objectStore('kv'));
      t.oncomplete = () => res(q && q.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('interrotto'));
    });
  };
  return {
    get: k => limit(tx('readonly', s => s.get(k)), 4000).catch(() => undefined),
    set: (k, v) => limit(tx('readwrite', s => s.put(v, k)), 15000).catch(() => undefined),
    del: k => limit(tx('readwrite', s => s.delete(k)), 4000).catch(() => undefined)
  };
})();

/* ---------- dati ---------- */
const D = { meta: null, R: [], rById: new Map(), T: [], tById: new Map(), tByRiddim: new Map(), P: new Map(), L: new Map(),
  A: [], links: new Map(), tByArtist: new Map(), tByProd: new Map(), rByProd: new Map(), family: new Map() };
const okObj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const U = {
  fav: new Set(Array.isArray(store.get('fav', [])) ? store.get('fav', []) : []),
  rk: okObj(store.get('rk', {})),          // riddim -> {b: bpm, k: tonalita} inseriti a mano
  styleFix: okObj(store.get('styleFix', {})),
  pick: okObj(store.get('pick', {})),      // riddim -> brano scelto per le classifiche
  tfix: okObj(store.get('tfix', {})),      // brano -> riddim giusto, corretto da te
  an: okObj(store.get('an', {})),          // brano -> [bpm, tonalità, sicurezza bpm, sicurezza tonalità] misurati durante l'ascolto
  sets: store.get('sets', null),
  prev: okObj(store.get('prev', {}))        // cache anteprime Apple: brano -> [indirizzo, disco] o ''
};
// la scelta delle anteprime ora richiede la stessa incisione: quelle ricordate con le regole precedenti si ricercano
if (store.get('prevV', 0) !== 3) { U.prev = {}; store.set('prev', U.prev); store.set('prevOrder', []); store.set('prevV', 3); }
U.sets = { cur: (U.sets || {}).cur, list: cleanSets((U.sets || {}).list) };
if (!U.sets.list.length) U.sets = { cur: 's1', list: [{ id: 's1', name: L('Il mio set', 'My set'), items: [] }] };
const saveUser = () => { store.set('fav', [...U.fav]); store.set('rk', U.rk); store.set('styleFix', U.styleFix); store.set('sets', U.sets); store.set('pick', U.pick); store.set('tfix', U.tfix); };

const LIB = { byTune: new Map(), unmatched: [], rbUnmatched: [], scanned: '', total: 0, rbTotal: 0, files: new Map(), dir: null, ownByRiddim: new Map() };
const S = { open: new Set(), pvOnly: false, meas: new Set(), fixing: false, netBlocked: false, view: 'riddim', curR: null, curP: null, page: 150, list: [], aList: [], chart: [] };

async function fetchJSON(name, onBytes) {
  const v = document.documentElement.dataset.v; // numero della versione pubblicata: dati e codice restano sempre allineati
  const res = await fetch('data/' + name + (v ? '?v=' + v : ''));
  if (!res.ok) throw new Error(name + ' ' + res.status);
  if (!res.body || !res.body.getReader) { const j = await res.json(); onBytes((D.meta && D.meta.sizes && D.meta.sizes[name]) || 0); return j; }
  const reader = res.body.getReader();
  const chunks = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); n += value.length; onBytes(value.length);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(all));
}

function rowsToObjects(rows, fields) {
  return rows.map(r => { const o = {}; fields.forEach((f, i) => { o[f] = r[i]; }); return o; });
}

async function load() {
  const meta = await fetchJSON('meta.json', () => {});
  D.meta = meta;
  const total = Object.values(meta.sizes || {}).reduce((a, b) => a + b, 0) || 1;
  let got = 0;
  const bar = $('#loadbar'), msg = $('#loadmsg');
  const tick = n => { if (load.failed) return; got += n; bar.style.width = Math.min(100, got / total * 100).toFixed(1) + '%'; msg.textContent = L(`Carico l'archivio… ${dec((got / 1e6).toFixed(1))} di ${dec((total / 1e6).toFixed(1))} MB`, `Loading the archive… ${(got / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB`); };
  const [rr, tt, pp, ll, aa, vv, pv] = await Promise.all([...['riddims.json', 'tunes.json', 'people.json', 'labels.json', 'albums.json'].map(f => fetchJSON(f, tick)),
    fetchJSON('links.json', tick).catch(() => []), // senza l'elenco delle verifiche l'archivio funziona lo stesso
    fetchJSON('previews.json', () => {}).catch(() => ({ y: [], n: [] }))]);
  msg.textContent = L('Preparo l\'archivio…', 'Getting the archive ready…');
  await new Promise(r => setTimeout(r, 0));
  for (const p of rowsToObjects(pp, meta.peopleFields)) { p.n = norm(p.name); p.nt = 0; p.np = 0; p.nr = 0; D.P.set(p.id, p); }
  for (const l of rowsToObjects(ll, meta.labelFields)) D.L.set(l.id, l);
  for (const v of vv) D.links.set(v[0], { st: v[1], alt: v[2], why: v[3], disc: v[4] || '' });
  D.A = rowsToObjects(aa, meta.albumFields);
  D.R = rowsToObjects(rr, meta.riddimFields);
  for (const r of D.R) {
    // i riddim senza nome della fonte si chiamano «~Unknown (285)»: in italiano «Senza nome (285)»
    if (/^~unknown/i.test(r.name)) r.un = r.name.replace(/^~unknown\s*/i, '');
    nameRiddim(r);
    r.styleAuto = r.style;
    if (U.styleFix[r.id]) r.style = U.styleFix[r.id];
    D.rById.set(r.id, r);
    if (!D.family.has(r.root)) D.family.set(r.root, []);
    D.family.get(r.root).push(r.id);
    for (const p of r.producers) { if (!D.rByProd.has(p)) D.rByProd.set(p, []); D.rByProd.get(p).push(r.id); const pe = D.P.get(p); if (pe) pe.nr++; }
  }
  D.T = rowsToObjects(tt, meta.tuneFields);
  D.T.forEach((t, i) => {
    t.i = i;
    t.r0 = t.riddim;
    if (U.tfix[t.id] && D.rById.has(U.tfix[t.id])) t.riddim = U.tfix[t.id];
    t.tn = norm(t.title);
    t.an = norm(t.artists.map(a => (D.P.get(a) || {}).name || '').join(' '));
    D.tById.set(t.id, t);
    if (!D.tByRiddim.has(t.riddim)) D.tByRiddim.set(t.riddim, []);
    D.tByRiddim.get(t.riddim).push(t);
    for (const a of t.artists) { if (!D.tByArtist.has(a)) D.tByArtist.set(a, []); D.tByArtist.get(a).push(t); const pe = D.P.get(a); if (pe) pe.nt++; }
    for (const a of t.producers) { if (!D.tByProd.has(a)) D.tByProd.set(a, []); D.tByProd.get(a).push(t); const pe = D.P.get(a); if (pe) pe.np++; }
  });
  for (const k of Object.keys(U.an)) { const t = D.tById.get(+k); if (t) S.meas.add(t.riddim); }
  // t.pv: identificativo del brano su Apple Music, 0 se l'anteprima non c'è, assente se non è ancora stato controllato
  let id = 0;
  for (let i = 0; i + 1 < pv.y.length; i += 2) { id += pv.y[i]; const t = D.tById.get(id); if (t) t.pv = pv.y[i + 1]; }
  id = 0;
  for (const d of pv.n) { id += d; const t = D.tById.get(id); if (t) t.pv = 0; }
  recount();
}
// 1 = si può ascoltare (file tuo o anteprima), 0 = no, -1 = non si sa ancora
function canPlay(t) {
  if (LIB.byTune.has(t.id) || t.pv) return 1;
  const m = U.prev[t.id];
  return m ? 1 : m === '' || t.pv === 0 ? 0 : -1;
}
const storeUrl = t => { const id = t.pv || (U.prev[t.id] || [])[2]; return id ? 'https://music.apple.com/song/' + id : ''; };
function nameRiddim(r) {
  if (r.un !== undefined) r.name = L('Senza nome ', 'Unnamed ') + r.un;
  r.n = norm([r.name, ...(r.alt || [])].join(' '));
  r.nn = norm(r.name);
}
// conteggi dei riddim toccati dalle tue correzioni
function recount() {
  const touched = new Set();
  for (const k of Object.keys(U.tfix)) { const t = D.tById.get(+k); if (t) { touched.add(t.r0); touched.add(t.riddim); } }
  for (const id of recount.last || []) touched.add(id);
  recount.last = touched;
  const roots = new Set();
  for (const id of touched) {
    const r = D.rById.get(id), ts = D.tByRiddim.get(id) || [], ys = ts.map(t => t.year).filter(Boolean);
    if (!r) continue;
    r.tunes = ts.length; r.dubs = ts.filter(t => t.flags & 2).length; r.pop = ts.reduce((a, t) => a + (t.pop || 0), 0);
    r.firstTune = ys.length ? Math.min(...ys) : 0; r.lastTune = ys.length ? Math.max(...ys) : 0;
    roots.add(r.root);
  }
  for (const id of roots) { const f = D.family.get(id) || [], n = f.reduce((a, x) => a + D.rById.get(x).tunes, 0); f.forEach(x => { D.rById.get(x).familyTunes = n; }); }
}
// sposta un brano su un altro riddim (rid = 0: torna all'attribuzione dell'archivio)
function moveTune(tid, rid) {
  const t = D.tById.get(tid);
  if (!t) return;
  const to = rid && D.rById.has(rid) ? rid : t.r0;
  if (to === t.r0) delete U.tfix[tid]; else U.tfix[tid] = to;
  if (to !== t.riddim) {
    const from = D.tByRiddim.get(t.riddim) || [], i = from.indexOf(t);
    if (i >= 0) from.splice(i, 1);
    recount.last = new Set([...(recount.last || []), t.riddim, to]);
    t.riddim = to;
    if (!D.tByRiddim.has(to)) D.tByRiddim.set(to, []);
    D.tByRiddim.get(to).push(t);
  }
  recount(); recomputeOwn(); saveUser();
}

/* ---------- utilita ---------- */
const names = ids => ids.map(id => (D.P.get(id) || {}).name || '?').join(' & ');
const STYLE_EN = { mento: 'Mento, calypso and R&B', digital: 'Digital and ragga', onedrop: 'One drop and new roots', unknown: 'Cannot be estimated' };
const SCENE_EN = { jm: 'Jamaica', uk: 'United Kingdom', eu: 'Europe', us: 'North America', car: 'Other Caribbean', jp: 'Japan', other: 'Other', unknown: 'Not stated' };
const styleName = s => LANG === 'en' && STYLE_EN[s] || D.meta.styles[s] || s;
const sceneName = s => LANG === 'en' && SCENE_EN[s] || D.meta.scenes[s] || s;
const noYear = () => L('s.d.', 'n.d.');
const unkArtist = () => L('artista sconosciuto', 'unknown artist');
const inLib = () => L('in libreria', 'in library');
// disco 45 giri con il foro grande e l'etichetta del colore del genere: piccolo negli elenchi, grande nella scheda
const disc = s => `<span class="disc" style="--c:var(--s-${esc(s)})" aria-hidden="true"></span>`;
function bigDisc(r) {
  const nm = r.name.length > 24 ? r.name.slice(0, 23).trim() + '…' : r.name, size = nm.length > 18 ? 12 : nm.length > 12 ? 14.5 : 17;
  const ring = [97, 91, 85, 79, 73].map(x => `<circle cx="100" cy="100" r="${x}"/>`).join('');
  return `<svg class="big45" data-s="${esc(r.style)}" style="--c:var(--s-${esc(r.style)})" viewBox="0 0 200 200" aria-hidden="true"><defs><path id="lb1" d="M48 100a52 52 0 0 1 104 0"/></defs>
    <circle class="v" cx="100" cy="100" r="100"/><g class="g">${ring}</g><path class="sh" d="M100 100 34 25A100 100 0 0 1 72 4ZM100 100l66 75a100 100 0 0 1-38 21Z"/><circle class="l" cx="100" cy="100" r="66"/>
    <text class="t" font-size="${size}"><textPath href="#lb1" startOffset="50%" text-anchor="middle">${esc(nm)}</textPath></text>
    <text class="t" x="100" y="141" font-size="15" text-anchor="middle">${r.year || ''}</text><text class="t s" x="100" y="154" font-size="8.500" text-anchor="middle">45 RPM</text>
    <circle class="h" cx="100" cy="100" r="25"/></svg>`;
}
const dot = s => `<i class="dot" style="background:var(--s-${esc(s)})"></i>`;
const yt = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
const ridUrl = r => `https://riddim-id.com/riddims/${r.id}/${encodeURIComponent(r.slug || '')}`;
function toast(html, ms = 4200) {
  const t = $('#toast');
  t.innerHTML = html; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, ms);
}
const hideToast = () => { clearTimeout(toast.h); $('#toast').hidden = true; };
function ask(message, value = '', withInput = true, okLabel = 'OK') { // messaggio e pulsanti già nella lingua giusta
  const d = $('#dlg');
  $('#dlg-msg').textContent = message;
  $('#dlg-ok').textContent = okLabel;
  const inp = $('#dlg-in');
  inp.hidden = !withInput; inp.value = value;
  inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); d.close('ok'); } };
  d.returnValue = '';
  if (d.open) d.close('');
  return new Promise(res => {
    d.onclose = () => res(d.returnValue === 'ok' ? (withInput ? inp.value.trim() : true) : null);
    try { d.showModal(); } catch (e) { res(null); }
    if (withInput) setTimeout(() => inp.focus(), 30);
  });
}
async function saveFile(name, text, type) {
  if (window.claude && window.claude.use) { // dentro Claude: si passa dalla capacita "downloads"
    try {
      const dl = await window.claude.use('downloads');
      if (dl) { await dl.save({ filename: name, data: text }); return true; }
    } catch (e) { return !!(e && e.code === 'declined'); }
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  } catch (e) { return false; }
}
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg || L('Copiato negli appunti', 'Copied to the clipboard')); }
  catch (e) { toast(L('Copia non riuscita: questo browser blocca gli appunti', 'Copy failed: this browser blocks the clipboard')); }
}

/* ---------- tonalita e Camelot ---------- */
const CAM_MIN = { ab: 1, 'g#': 1, eb: 2, 'd#': 2, bb: 3, 'a#': 3, f: 4, c: 5, g: 6, d: 7, a: 8, e: 9, b: 10, 'f#': 11, gb: 11, db: 12, 'c#': 12 };
const CAM_MAJ = { b: 1, cb: 1, 'f#': 2, gb: 2, db: 3, 'c#': 3, ab: 4, 'g#': 4, eb: 5, 'd#': 5, bb: 6, 'a#': 6, f: 7, c: 8, g: 9, d: 10, a: 11, e: 12 };
function camelot(k) {
  if (!k) return '';
  const s = String(k).trim().toLowerCase().replace(/♯/g, '#').replace(/♭/g, 'b');
  let m = s.match(/^0?(\d{1,2})\s*([ab])$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return +m[1] + m[2].toUpperCase();
  m = s.match(/^(\d{1,2})\s*([md])$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return (((+m[1] - 1 + 7) % 12) + 1) + (m[2] === 'm' ? 'A' : 'B');
  m = s.match(/^([a-g])([#b]?)\s*(.*)$/);
  if (!m) return '';
  const note = m[1] + m[2];
  const rest = m[3].trim();
  const minor = /^(m|min|minor|moll|-)$/.test(rest);
  const major = rest === '' || /^(maj|major|dur)$/.test(rest);
  if (minor && CAM_MIN[note]) return CAM_MIN[note] + 'A';
  if (major && CAM_MAJ[note]) return CAM_MAJ[note] + 'B';
  return '';
}
function camCompatible(a, b) {
  const pa = a && a.match(/^(\d+)([AB])$/), pb = b && b.match(/^(\d+)([AB])$/);
  if (!pa || !pb) return false;
  const na = +pa[1], nb = +pb[1];
  if (pa[2] === pb[2]) return na === nb || Math.abs(na - nb) === 1 || Math.abs(na - nb) === 11;
  return na === nb;
}
const dec = v => LANG === 'en' ? String(v) : String(v).replace('.', ',');
const parseBpm = v => { const n = parseFloat(String(v || '').replace(',', '.')); return n >= 40 && n <= 250 ? n : 0; };
function riddimMix(rid) {
  const user = U.rk[rid] || {};
  const own = (D.tByRiddim.get(rid) || []).map(t => LIB.byTune.get(t.id)).filter(Boolean);
  const bpms = own.map(e => parseBpm(e.b)).filter(Boolean).sort((a, b) => a - b);
  const keys = own.map(e => camelot(e.k)).filter(Boolean);
  const kc = {};
  keys.forEach(k => { kc[k] = (kc[k] || 0) + 1; });
  const libKey = Object.keys(kc).sort((a, b) => kc[b] - kc[a])[0] || '';
  const libBpm = bpms.length ? Math.round(bpms[Math.floor(bpms.length / 2)] * 10) / 10 : 0;
  const r = D.rById.get(rid) || {};
  const conf = keyConf(r);
  // una tonalità discordante tra i brani si mostra, ma non vale come dato (né per i riddim compatibili)
  const onBpm = r.aBpm || 0, onKey = conf && conf !== 'bassa' ? r.aKey : '';
  const me = measured(rid);
  const bpm = parseBpm(user.b) || libBpm || onBpm || me.bpm, key = camelot(user.k) || libKey || onKey || me.key;
  const src = { bpm: parseBpm(user.b) ? 'user' : libBpm ? 'lib' : onBpm ? 'on' : me.bpm ? 'me' : '', key: camelot(user.k) ? 'user' : libKey ? 'lib' : onKey ? 'on' : me.key ? 'me' : '' };
  // tonalità abbastanza sicura per proporre mix: scritta da te, letta dai tuoi file o concorde su più brani.
  // Misurata su un solo brano coincide con le altre incisioni meno di una volta su due: si mostra, non si usa.
  const keyOk = !!key && (src.key === 'me' ? me.same >= 2 : src.key !== 'on' || conf === 'alta');
  return { bpm, key, keyOk, libBpm, libKey, onBpm, onKey, me, kc: conf, r, src, n: own.length, user };
}
// Stima per un brano mai misurato: il tempo degli altri brani dello stesso riddim usciti entro due anni, se almeno sei su dieci
// concordano. Tra incisioni lontane il tempo cambia (uno ska a 155 BPM rifatto a 80 vent'anni dopo): lì non si stima nulla.
// I valori scritti da te per il riddim o letti dai tuoi file hanno la precedenza.
function estimate(t) {
  if (!estimate.memo) { estimate.memo = new Map(); setTimeout(() => { estimate.memo = null; }, 0); }
  if (!estimate.memo.has(t.riddim)) estimate.memo.set(t.riddim, { m: riddimMix(t.riddim), v: (D.tByRiddim.get(t.riddim) || []).filter(x => x.bpm && x.year && !(x.flags & 8)) });
  const { m, v } = estimate.memo.get(t.riddim);
  const own = m.src.bpm === 'user' || m.src.bpm === 'lib';
  let bpm = own ? m.bpm : 0;
  if (!own && t.year) {
    const b = v.filter(x => x !== t && Math.abs(x.year - t.year) <= 2).map(x => x.bpm);
    let top = 0;
    for (const c of b) { const n = b.filter(x => Math.abs(x / c - 1) <= 0.05).length; if (n > top) { top = n; bpm = c; } }
    if (top < 0.6 * b.length) bpm = 0;
  }
  if (!bpm) return '';
  return `≈ ${Math.round(bpm)} BPM${m.key ? ' · ' + keyShow(m) : ''}`;
}
// BPM e tonalità del riddim dalle misure fatte ascoltando le anteprime
function measured(rid) {
  const v = (D.tByRiddim.get(rid) || []).map(t => U.an[t.id]).filter(Array.isArray);
  if (!v.length) return { n: 0, bpm: 0, key: '', same: 0 };
  const b = v.map(x => parseBpm(x[0])).filter(Boolean).sort((x, y) => x - y), c = {};
  v.forEach(x => { if (camelot(x[1])) c[x[1]] = (c[x[1]] || 0) + 1 + (x[3] || 0) / 10; });
  const key = Object.keys(c).sort((x, y) => c[y] - c[x])[0] || '';
  return { n: v.length, bpm: b.length ? b[Math.floor((b.length - 1) / 2)] : 0, key, same: v.filter(x => x[1] === key).length };
}
// nota sotto BPM e tonalità della scheda; con «u» (valori appena scritti) dice anche se sono stati capiti
function mixNote(mix, u) {
  let warn = '';
  if (u) {
    const bad = [u.b && !parseBpm(u.b) ? quot(esc(u.b)) + L(' non è un BPM valido (scrivi un numero tra 40 e 250)', ' is not a valid BPM (enter a number between 40 and 250)') : '', u.k && !camelot(u.k) ? quot(esc(u.k)) + L(' non è una tonalità che riconosco (es. Am, F#m, 8A)', ' is not a key I recognise (e.g. Am, F#m, 8A)') : ''].filter(Boolean);
    warn = bad.length ? `<b>${bad.join('; ')}.</b> ` : L('Salvato. ', 'Saved. ');
  }
  return warn + (mix.key && mix.src.key !== 'on' ? `Camelot <b>${esc(mix.key)}</b>. ` : '')
    + (mix.n ? `${L('Dai tuoi file', 'From your files')}: ${plur(mix.n, 'brano', 'brani')}${mix.libBpm ? `, ${dec(mix.libBpm)} BPM` : ''}${mix.libKey ? `, ${esc(mix.libKey)}` : ''}. ` : '')
    + onlineNote(mix)
    + (mix.me.n && (mix.src.bpm === 'me' || mix.src.key === 'me') ? `${L("Misurato durante l'ascolto di", 'Measured while playing')} ${plur(mix.me.n, 'brano', 'brani')}: ${[mix.me.bpm ? dec(mix.me.bpm) + ' BPM' : '', mix.me.key ? L('tonalità ', 'key ') + esc(mix.me.key) + (mix.me.same > 1 ? '' : L(', da verificare a orecchio', ', check it by ear')) : ''].filter(Boolean).join('; ')}.` : '')
    + (!mix.n && !mix.onBpm && !mix.onKey && !mix.me.n ? L('BPM e tonalità valgono per tutti i brani del riddim: ascolta un\'anteprima per farli misurare, collega la libreria o scrivili tu.', 'BPM and key apply to every tune on the riddim: play a preview to have them measured, connect your library or type them in.') : L(' Se li conosci, scrivili qui: il tuo valore ha la precedenza.', ' If you know them, type them here: your value takes priority.'));
}
// affidabilità della tonalità calcolata sull'insieme dei brani (tools/verify_links.py la tara dividendo i brani a metà)
function keyConf(r) {
  if (!r || !r.aKey) return '';
  return { 3: 'alta', 2: 'media', 1: 'bassa' }[r.aLev] || (r.aKn === 1 ? 'una' : 'bassa');
}
// testo sull'origine di BPM e tonalità ricavati dall'archivio AcousticBrainz
function onlineNote(m) {
  const r = m.r;
  if (!r || (!r.aBpm && !r.aKey)) return '';
  const bpmTxt = r.aBpm ? `${dec(r.aBpm)} BPM${r.aN > 1 && r.aBa < 0.6 ? L(' (i brani hanno tempi diversi)', ' (tempos vary between tunes)') : ''}` : '';
  const alt = r.aKey2 ? ` ${L('oppure', 'or')} ${esc(r.aKey2)}` : '';
  const keyTxt = !r.aKey ? '' : {
    alta: L(`tonalità <b>${esc(r.aKey)}</b>, affidabile`, `key <b>${esc(r.aKey)}</b>, reliable`),
    media: L(`tonalità probabile ${esc(r.aKey)}${alt}, verificala a orecchio`, `likely key ${esc(r.aKey)}${alt}, check it by ear`),
    bassa: L(`tonalità incerta (${esc(r.aKey)}${alt}): non è usata`, `uncertain key (${esc(r.aKey)}${alt}): not used`),
    una: L(`tonalità ${esc(r.aKey)}, da verificare a orecchio`, `key ${esc(r.aKey)}, check it by ear`)
  }[m.kc];
  // tutti i BPM del riddim vengono da GetSongBPM e nessun altro brano li conferma
  const ts = (D.tByRiddim.get(r.id) || []).filter(t => t.bpm);
  if (ts.length && ts.every(t => t.flags & 8)) return `${L('Da GetSongBPM, senza riscontro su altri brani', 'From GetSongBPM, not confirmed by other tunes')}: ${[bpmTxt, keyTxt].filter(Boolean).join('; ')}. ${L('Verifica il tempo a orecchio.', 'Check the tempo by ear.')}`;
  return `${L("Dall'analisi audio di", 'From the audio analysis of')} ${r.aN === 1 ? L('un solo brano', 'a single tune') : plur(r.aN, 'brano', 'brani')}: ${[bpmTxt, keyTxt].filter(Boolean).join('; ')}.`;
}

/* ---------- vista: linea del tempo ---------- */
const F = sane({ q: '', where: 'all', from: '', to: '', scene: '', min: 1, sort: 'tunes', styles: [], fam: false, unnamed: false, own: false, fav: false, bmin: '', bmax: '', key: '', kmode: 'compat', kall: false },
  store.get('filters', {}));
F.styles = F.styles.filter(x => typeof x === 'string');
function readFilters() {
  F.q = $('#f-q').value; F.where = $('#f-where').value;
  F.from = $('#f-from').value; F.to = $('#f-to').value;
  F.scene = $('#f-scene').value; F.min = +$('#f-min').value; F.sort = $('#f-sort').value;
  F.fam = $('#f-fam').checked; F.unnamed = $('#f-unnamed').checked; F.own = $('#f-own').checked;
  F.bmin = $('#f-bmin').value; F.bmax = $('#f-bmax').value; F.key = $('#f-key').value; F.kmode = $('#f-kmode').value; F.kall = $('#f-kall').checked;
  store.set('filters', F);
}
function writeFilters() {
  $('#f-q').value = F.q; $('#f-where').value = F.where; $('#f-from').value = F.from; $('#f-to').value = F.to;
  $('#f-scene').value = F.scene; $('#f-min').value = String(F.min); $('#f-sort').value = F.sort;
  $('#f-fam').checked = F.fam; $('#f-unnamed').checked = F.unnamed; $('#f-own').checked = F.own;
  $('#f-bmin').value = F.bmin; $('#f-bmax').value = F.bmax; $('#f-key').value = F.key; $('#f-kmode').value = F.kmode; $('#f-kall').checked = F.kall;
  $$('#f-styles .chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === '_fav' ? String(F.fav) : String(F.styles.includes(b.dataset.s))));
}

// filtro per BPM e tonalità: uno stesso riddim deve soddisfarli entrambi; chi non ha il dato resta fuori
function mixFilter() {
  // sotto i 40 il numero non è ancora finito di scrivere («7» di «74»)
  const lim = v => { const n = parseFloat(String(v || '').replace(',', '.')); return n >= 40 ? n : 0; };
  let lo = lim(F.bmin), hi = lim(F.bmax);
  if (lo && hi && lo > hi) [lo, hi] = [hi, lo];
  if (!lo && !hi && !F.key) return null;
  return id => {
    const r = D.rById.get(id);
    if (!r || !(U.rk[id] || r.aBpm || r.aKey || LIB.ownByRiddim.get(id) || S.meas.has(id))) return false;
    const m = riddimMix(id);
    if ((lo || hi) && (!m.bpm || (lo && m.bpm < lo) || (hi && m.bpm > hi))) return false;
    return !F.key || !!m.key && (m.keyOk || F.kall) && (F.kmode === 'exact' ? m.key === F.key : camCompatible(F.key, m.key));
  };
}
function matches(ignoreYears) {
  const mixOk = mixFilter();
  // una ricerca fatta solo di simboli («@») si confronta così com'è, senza normalizzarla
  const raw = String(F.q || '').trim().toLowerCase();
  const q = norm(F.q) || (raw ? '\u0000' + raw : '');
  const ws = q.startsWith('\u0000') ? [] : qWords(q);
  let from = +F.from || 0, to = +F.to || 0;
  if (from && to && from > to) [from, to] = [to, from];
  let hits = null;
  if (q && F.where === 'all' && ws.length) {
    hits = new Map();
    for (const t of D.T) {
      const own = t.tn + ' ' + t.an;
      // il brano conta se tutte le parole stanno in titolo, artisti e nome del riddim, e almeno una nel brano stesso
      if (own.includes(q) || hasAll(ws, own) || (ws.some(w => own.includes(w)) && hasAll(ws, own + ' ' + (D.rById.get(t.riddim) || {}).n)))
        hits.set(t.riddim, (hits.get(t.riddim) || 0) + 1);
    }
  }
  // titoli in altri alfabeti: si confrontano come sono scritti
  if (q && F.where === 'all' && !ws.length) {
    hits = new Map();
    for (const t of D.T) if (t.title.toLowerCase().includes(raw)) hits.set(t.riddim, (hits.get(t.riddim) || 0) + 1);
  }
  const out = [];
  for (const r of D.R) {
    if (!F.unnamed && r.unnamed) continue;
    if (F.fam && r.versionOf) continue;
    if (!ignoreYears) {
      if (from && (!r.year || r.year < from)) continue;
      if (to && (!r.year || r.year > to)) continue;
    }
    if (F.styles.length && !F.styles.includes(r.style)) continue;
    if (F.scene && r.scene !== F.scene) continue;
    if ((F.fam ? r.familyTunes : r.tunes) < F.min) continue;
    const members = F.fam ? (D.family.get(r.id) || [r.id]) : [r.id];
    if (F.fav && !members.some(m => U.fav.has(m))) continue;
    if (mixOk && !members.some(mixOk)) continue;
    if (F.own && !members.some(m => LIB.ownByRiddim.get(m))) continue;
    let nameHit = 0, th = 0;
    if (q) {
      for (const m of members) {
        const rm = D.rById.get(m);
        if (ws.length ? rm.n.includes(q) || hasAll(ws, rm.n) : rm.name.toLowerCase().includes(raw)) nameHit = Math.max(nameHit, rm.nn === q || rm.name.toLowerCase() === raw ? 2 : 1);
        if (hits) th += hits.get(m) || 0;
      }
      if (!nameHit && !th) continue;
    }
    r._name = nameHit; r._hit = th;
    out.push(r);
  }
  return out;
}

function renderTimeline() {
  const list = matches(true);
  const by = new Map();
  let minY = 9999, maxY = 0;
  for (const r of D.R) if (r.year) { minY = Math.min(minY, r.year); maxY = Math.max(maxY, r.year); }
  for (const r of list) {
    if (!r.year) continue;
    if (!by.has(r.year)) by.set(r.year, {});
    const o = by.get(r.year);
    o[r.style] = (o[r.style] || 0) + 1;
  }
  let max = 1;
  by.forEach(o => { max = Math.max(max, Object.values(o).reduce((a, b) => a + b, 0)); });
  const order = Object.keys(D.meta.styles);
  let from = +F.from || 0, to = +F.to || 0;
  if (from && to && from > to) [from, to] = [to, from];
  const cols = [];
  for (let y = minY; y <= maxY; y++) {
    const o = by.get(y) || {};
    const tot = Object.values(o).reduce((a, b) => a + b, 0);
    const segs = order.filter(s => o[s]).map(s => `<i style="height:${(o[s] / max * 100).toFixed(2)}%;background:var(--s-${s})"></i>`).join('');
    const sel = from && to && y >= from && y <= to ? ' sel' : '';
    const tip = `${y}: ${plur(tot, 'riddim', 'riddim')}` + (tot ? ': ' + order.filter(s => o[s]).map(s => `${styleName(s)} ${o[s]}`).join(', ') : '');
    cols.push(`<button type="button" class="${sel}" data-y="${y}" tabindex="-1" aria-pressed="${!!sel}" title="${esc(tip)}" aria-label="${esc(tip)}">${segs}</button>`);
  }
  const had = document.activeElement && document.activeElement.closest('#tl') ? document.activeElement.dataset.y : '';
  $('#tl').innerHTML = cols.join('');
  const tab = $(`#tl [data-y="${had || from || maxY}"]`) || $('#tl').lastElementChild; // un solo anno nel giro del tasto Tab, gli altri con le frecce
  if (tab) { tab.tabIndex = 0; if (had) tab.focus({ preventScroll: true }); }
  const span = maxY - minY + 1;
  const ax = [];
  for (let y = Math.ceil(minY / 10) * 10; y <= maxY; y += 10) ax.push(`<span style="left:${((y - minY + 0.5) / span * 100).toFixed(2)}%">${y}</span>`);
  $('#tl-axis').innerHTML = ax.join('');
  const n = list.filter(r => r.year).length;
  $('#tl-sub').textContent = `${plur(n, 'riddim', 'riddim')} ${L('con anno nella selezione · tocca un anno per filtrare', 'with a year in this selection · pick a year to filter')}`;
}

function renderLegend() {
  const counts = {};
  for (const r of D.R) counts[r.style] = (counts[r.style] || 0) + 1;
  $('#legend').innerHTML = Object.keys(D.meta.styles).filter(s => counts[s]).map(s => `<span>${dot(s)}${esc(styleName(s))}</span>`).join('');
  $('#f-styles').innerHTML = Object.keys(D.meta.styles).filter(s => counts[s]).map(s =>
    `<button type="button" class="chip" data-s="${s}" aria-pressed="false">${dot(s)}${esc(styleName(s))} <span class="m">${fmt(counts[s])}</span></button>`).join('')
    + `<button type="button" class="chip" data-s="_fav" aria-pressed="false">★︎ ${L('Preferiti', 'Favourites')}</button>`;
  const sc = {};
  for (const r of D.R) sc[r.scene] = (sc[r.scene] || 0) + 1;
  $('#f-scene').innerHTML = `<option value="">${L('Tutte', 'All')}</option>` + Object.keys(D.meta.scenes).filter(s => sc[s]).map(s => `<option value="${s}">${esc(sceneName(s))} (${fmt(sc[s])})</option>`).join('');
}

/* ---------- vista: elenco riddim ---------- */
// ascolti ListenBrainz del riddim, o della famiglia quando l'elenco raggruppa le versioni
const listens = r => F.fam ? (D.family.get(r.id) || [r.id]).reduce((a, m) => a + ((D.rById.get(m) || {}).pop || 0), 0) : (r.pop || 0);
function sortList(list) {
  const q = norm(F.q);
  const cnt = r => F.fam ? r.familyTunes : r.tunes;
  const bpmOf = new Map(F.sort === 'bpm' ? list.map(r => [r, riddimMix(r.id).bpm]) : []);
  const by = {
    tunes: (a, b) => cnt(b) - cnt(a) || a.name.localeCompare(b.name),
    pop: (a, b) => listens(b) - listens(a) || cnt(b) - cnt(a),
    year: (a, b) => (a.year || 9999) - (b.year || 9999) || cnt(b) - cnt(a),
    '-year': (a, b) => (b.year || 0) - (a.year || 0) || cnt(b) - cnt(a),
    name: (a, b) => a.name.localeCompare(b.name, LANG),
    bpm: (a, b) => (bpmOf.get(a) || 999) - (bpmOf.get(b) || 999) || cnt(b) - cnt(a)
  }[F.sort] || ((a, b) => cnt(b) - cnt(a));
  list.sort(q ? (a, b) => (b._name - a._name) || (F.sort === 'tunes' ? b._hit - a._hit : 0) || by(a, b) : by);
  return list;
}
function renderList(keepPage) {
  if (!keepPage) S.page = 150;
  S.list = sortList(matches(false));
  const list = S.list;
  const tot = list.reduce((a, r) => a + (F.fam ? r.familyTunes : r.tunes), 0);
  const oneYear = F.from && F.from === F.to;
  $('#r-count').innerHTML = (F.q.trim() ? `${plur(list.length, 'riddim trovato', 'riddim trovati')} ${L('per', 'for')} ${quot(esc(F.q.trim()))} · ${plur(tot, 'brano', 'brani')} ${L('in tutto su questi riddim', 'in all on these riddims')}` : `${plur(list.length, 'riddim', 'riddim')} · ${plur(tot, 'brano', 'brani')}`)
    + (oneYear ? ` <button type="button" class="yearchip" data-clearyear aria-label="${L('Togli il filtro anno', 'Remove the year filter')} ${esc(F.from)}">${L('Anno', 'Year')} ${esc(F.from)} ×</button>` : '');
  if (mixFilter()) $('#r-count').innerHTML += `<br><span class="m">${L('Solo i riddim con ', 'Only riddims with known ')}${[F.bmin || F.bmax ? 'BPM' : '', F.key ? L('tonalità', 'key') + (F.kall ? '' : L(' affidabile', ' (reliable keys only)')) : ''].filter(Boolean).join(L(' e ', ' and '))}${L(F.key && (F.bmin || F.bmax) ? ' noti' : F.key ? ' nota' : ' noto', '')}</span>`;
  const qn = norm(F.q);
  const ppl = qn.length >= 3 ? [...D.P.values()].filter(p => p.nt + p.np > 0 && p.n.includes(qn))
    .sort((a, b) => ((b.n === qn) - (a.n === qn)) || (b.nt + b.np) - (a.nt + a.np)).slice(0, 4) : [];
  $('#r-people').innerHTML = ppl.length ? L('Vai alla scheda di: ', 'Go to: ') + ppl.map(p => `<a href="#artista-${p.id}">${esc(p.name)}</a> <span class="m">(${fmt(p.nt + p.np)})</span>`).join(' · ') : '';
  const items = list.slice(0, S.page).map(r => {
    const own = F.fam ? (D.family.get(r.id) || []).reduce((a, m) => a + (LIB.ownByRiddim.get(m) || 0), 0) : (LIB.ownByRiddim.get(r.id) || 0);
    const prods = r.producers.slice(0, 2).map(p => (D.P.get(p) || {}).name).filter(Boolean).join(', ');
    const alt = r.alt && r.alt.length ? ` <span class="m">(${esc(r.alt.slice(0, 2).join(', '))})</span>` : '';
    const hit = r._hit ? ` <span class="own nw">· ${plur(r._hit, 'brano trovato', 'brani trovati')}</span>` : '';
    const fam = F.fam && r.familyVersions ? ` <span class="nw">· ${plur(r.familyVersions, 'versione', 'versioni')}</span>` : '';
    const pop = F.sort === 'pop' && listens(r) ? ` <span class="nw">· ${plur(listens(r), 'ascolto', 'ascolti')}</span>` : '';
    const m = U.rk[r.id] || r.aBpm || r.aKey || LIB.ownByRiddim.get(r.id) || S.meas.has(r.id) ? riddimMix(r.id) : null;
    const mx = m && (m.bpm || m.key) ? ` <span class="nw">· ${[m.bpm ? Math.round(m.bpm) + ' BPM' : '', m.key ? keyShow(m) : ''].filter(Boolean).join(' · ')}</span>` : '';
    return `<li><a href="#riddim-${r.id}" data-id="${r.id}" aria-current="${r.id === S.curR}">
      ${disc(r.style)}<span><b>${esc(r.name)}</b>${alt} <span class="m nw">· ${r.year ? (r.yearEst ? 'c. ' : '') + r.year : noYear()}${U.fav.has(r.id) ? ' · ★︎' : ''}</span><br>
      <span class="m"><span class="nw">${esc(styleName(r.style))}</span>${prods ? ' · ' + esc(prods) : ''}${mx}${fam}${pop}${hit}</span></span>
      <span class="n">${fmt(F.fam ? r.familyTunes : r.tunes)}${own ? `<br><span class="m own">${own} ${inLib()}</span>` : ''}</span></a></li>`;
  }).join('');
  $('#r-list').innerHTML = items || `<li class="empty">${L('Nessun riddim con questi filtri.', 'No riddims match these filters.')}</li>`;
  $('#r-more').hidden = list.length <= S.page;
  $('#r-more').textContent = L(`Mostra altri (${fmt(list.length - S.page)} restanti)`, `Show more (${fmt(list.length - S.page)} left)`);
}
function refresh() { readFilters(); renderTimeline(); renderList(); markToggle(); }

/* schermi stretti: filtri secondari a scomparsa, elenco sempre raggiungibile */
const narrow = () => matchMedia('(max-width:600px)').matches;
const stacked = () => matchMedia('(max-width:900px)').matches;
function activeFilters() {
  return [F.where !== 'all', F.from || F.to, F.scene, F.min > 1, F.sort !== 'tunes', F.styles.length, F.fav, F.fam, F.unnamed, F.own, F.bmin || F.bmax, F.key].filter(Boolean).length;
}
function markToggle() {
  const n = activeFilters();
  $('#f-toggle').textContent = L('Filtri', 'Filters') + (n ? ` · ${L(n === 1 ? '1 attivo' : n + ' attivi', n + ' active')}` : '');
}
// sul telefono la scheda di un riddim copre l'elenco: quando cambi la ricerca torna ai risultati
function toList() {
  if (!stacked() || S.curR == null) return;
  history.pushState(null, '', '#');
  S.curR = null; openRiddim(null);
}
function scrollToEl(el, smooth) {
  const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 90;
  scrollTo({ top: el.getBoundingClientRect().top + scrollY - hdr - 8, behavior: smooth ? 'smooth' : 'auto' });
}

const calm = () => !matchMedia('(prefers-reduced-motion:reduce)').matches;
// dove finisce la barra di ricerca dei brani quando è agganciata sotto il menu
const toolsBottom = () => (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 90) + $('#d-tools').offsetHeight;

// l'elenco si accorcia mentre cerchi: si riparte dal primo risultato
function tunesTop() { if ($('#d-tcount').getBoundingClientRect().top < toolsBottom()) scrollToEl($('.tunes-h')); }

/* ---------- vista: scheda riddim ---------- */
const decadeName = d => L(d < 2000 ? `Anni ’${String(d).slice(2)}` : `Anni ${d}`, d + 's');
function welcome() {
  const decs = {};
  for (const r of D.R) {
    if (!r.year || r.unnamed) continue;
    const d = Math.floor(r.year / 10) * 10;
    (decs[d] = decs[d] || []).push(r);
  }
  const blocks = Object.keys(decs).sort().map(d => {
    const top = decs[d].sort((a, b) => b.familyTunes - a.familyTunes).filter(r => !r.versionOf).slice(0, 6);
    return `<div><h3>${decadeName(+d)}</h3><ol class="rlist">${top.map(r => `<li><a href="#riddim-${r.id}">${disc(r.style)}<span><b>${esc(r.name)}</b> <span class="m">· ${r.year}</span><br><span class="m">${esc(styleName(r.style))}</span></span><span class="n">${fmt(r.familyTunes)}</span></a></li>`).join('')}</ol></div>`;
  }).join('');
  return `<div class="welcome"><img src="img/leone.webp" width="900" height="872" alt=""><div><h2>${L('I riddim madre più incisi, decennio per decennio', 'The most recorded original riddims, decade by decade')}</h2>
    <p class="sub">${L("Il numero comprende le versioni (relick) della stessa famiglia. Scegli un riddim dall'elenco o dalla linea del tempo.", 'The number includes the versions (relicks) in the same family. Pick a riddim from the list or the timeline.')}</p></div></div>
    <dl class="facts" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">
      <div><dt>${L('Riddim', 'Riddims')}</dt><dd class="big">${fmt(D.R.length)}</dd><dd class="m">${L(`di cui ${fmt(D.R.filter(r => r.unnamed).length)} senza nome, nascosti nell'elenco`, `${fmt(D.R.filter(r => r.unnamed).length)} are unnamed and hidden from the list`)}</dd></div>
      <div><dt>${L('Brani', 'Tunes')}</dt><dd class="big">${fmt(D.T.length)}</dd></div>
      <div><dt>${L('Artisti e produttori', 'Artists and producers')}</dt><dd class="big">${fmt(D.P.size)}</dd></div>
      <div><dt>${L('Anni coperti', 'Years covered')}</dt><dd class="big">${Math.min(...D.R.filter(r => r.year).map(r => r.year))}–${Math.max(...D.R.map(r => r.year))}</dd></div>
    </dl>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px 24px">${blocks}</div>`;
}

const setLabel = on => on ? L('Togli dal set', 'Remove from set') : L('Aggiungi al set', 'Add to set');
// BPM, tonalità e da dove vengono: misura, misura fatta all'ascolto o stima dagli altri brani del riddim
function tuneMix(t) {
  const e = LIB.byTune.get(t.id), an = U.an[t.id];
  if (e && parseBpm(e.b)) return `${dec(Math.round(parseBpm(e.b) * 10) / 10)} BPM${e.k ? ' · ' + esc(camelot(e.k) || e.k) : ''}`;
  // BPM di GetSongBPM senza riscontro sugli altri brani: se c'è la misura fatta all'ascolto vale quella
  const tb = t.flags & 8 && an ? 0 : t.bpm;
  if (tb || t.key) return `<span${t.flags & 8 ? ` title="${L('Da GetSongBPM, senza riscontro sugli altri brani del riddim: verificalo a orecchio', 'From GetSongBPM, not confirmed by the other tunes on the riddim: check it by ear')}"` : ''}>${[tb ? dec(tb) + ' BPM' + (t.flags & 8 ? '?' : '') : '', esc(t.key || '')].filter(Boolean).join(' · ')}</span>`;
  if (an) return `<span title="${L('Misurato durante l\'ascolto', 'Measured while playing')}">≈ ${[an[0] ? Math.round(an[0]) + ' BPM' : '', an[1] ? esc(an[1]) + '?' : ''].filter(Boolean).join(' · ')}</span>`;
  const est = estimate(t);
  return est ? `<span title="${L('Stima dagli altri brani di questo riddim usciti negli stessi anni', 'Estimated from the other tunes on this riddim released in the same years')}">${L('stima', 'est.')} ${est}</span>` : '';
}
function playBtn(t) {
  const no = canPlay(t) === 0;
  return `<button type="button" class="ib pl${no ? ' no' : ''}" ${no ? `data-more="${t.id}"` : `data-play="${t.id}"`} aria-label="${no ? L('Senza anteprima: apri i dettagli di', 'No preview: open the details of') : L('Ascolta', 'Play')} ${esc(t.title)}"${no ? ` title="${L('Nessuna anteprima', 'No preview')}"` : ''}>${icon('play')}</button>`;
}
// riga compatta: ascolto, brano e aggiunta al set; il resto si apre con «…»
function tuneRow(t, opts = {}) {
  const e = LIB.byTune.get(t.id), open = S.open.has(t.id);
  const lab = (D.L.get(t.label) || {}).name || '', mix = tuneMix(t);
  const inSet = curSet().items.includes(t.id);
  const flags = (t.flags & 1 ? `<span class="flag o">${L('originale', 'original')}</span>` : '') + (t.flags & 2 ? `<span class="flag d">dub</span>` : '') + (e ? `<span class="flag l">${inLib()}</span>` : '') + linkFlag(t);
  const artists = t.artists.map(a => `<a href="#artista-${a}">${esc((D.P.get(a) || {}).name || '?')}</a>`).join(' & ') || `<span class="m">${unkArtist()}</span>`;
  const mv = opts.fixing ? `<br><button type="button" class="link" data-fix="${t.id}">${L('Sposta su un altro riddim', 'Move to another riddim')}</button>` : '';
  const onR = opts.showRiddim ? ` <span class="m">${L('su', 'on')} <a href="#riddim-${t.riddim}">${esc((D.rById.get(t.riddim) || {}).name || '')}</a></span>` : '';
  return `<tr data-t="${t.id}" class="${opts.hit && opts.hit(t) ? 'hit' : ''}${open ? ' open' : ''}">
    <td class="pb">${playBtn(t)}</td>
    <td class="y">${t.year || '—'}</td>
    <td class="ti"><b><a class="tt-l" href="#brano-${t.id}">${esc(t.title)}</a></b>${flags}<br><span class="ar"><span class="yr">${t.year ? t.year + ' · ' : ''}</span>${artists}${onR}</span>${mv}</td>
    <td class="lab">${esc(lab)}</td>
    <td class="mx m">${mix}</td>
    <td class="act"><button type="button" class="ib${inSet ? ' on' : ''}" data-add="${t.id}" aria-pressed="${inSet}" aria-label="${setLabel(inSet)}: ${esc(t.title)}">${inSet ? '✓' : '+'}</button><button type="button" class="ib mo" data-more="${t.id}" aria-expanded="${open}" aria-label="${L('Dettagli di', 'Details of')} ${esc(t.title)}">⋯</button></td></tr>${open ? moreRow(t) : ''}`;
}
function moreRow(t) {
  const lab = (D.L.get(t.label) || {}).name || '', mix = tuneMix(t), apple = storeUrl(t), can = canPlay(t);
  const info = [t.year, lab && esc(lab), mix, t.pop ? plur(t.pop, 'ascolto', 'ascolti') : '', can === 0 ? L('nessuna anteprima', 'no preview') : can < 0 ? L('anteprima da controllare', 'preview not checked yet') : ''].filter(Boolean).join(' · ');
  return `<tr class="tm"><td colspan="6"><p class="m">${info}</p><div class="lk">
    <a class="btnlink" href="#brano-${t.id}">${L('Pagina del brano', 'Tune page')}</a>
    ${apple ? `<a class="btnlink" href="${apple}" target="_blank" rel="noopener">Apple Music</a>` : ''}
    ${ytLink(t, 'btnlink')}
    <button type="button" class="ghost" data-fix="${t.id}">${L('Riddim sbagliato?', 'Wrong riddim?')}</button></div></td></tr>`;
}
function toggleMore(id) {
  const t = D.tById.get(id);
  if (S.open.has(id)) S.open.delete(id); else S.open.add(id);
  for (const tr of $$(`.tunes tr[data-t="${id}"]`)) {
    const on = S.open.has(id), nx = tr.nextElementSibling;
    tr.classList.toggle('open', on); $('.mo', tr).setAttribute('aria-expanded', String(on));
    if (on) tr.insertAdjacentHTML('afterend', moreRow(t)); else if (nx && nx.classList.contains('tm')) nx.remove();
  }
  if (S.open.has(id)) discs().then(() => { ytSync(); checkVideo(t); });
}
const tuneHead = second => `<thead><tr><th><span class="vh">${L('Ascolta', 'Play')}</span></th><th>${L('Anno', 'Year')}</th><th>${second}</th><th class="lab">${L('Etichetta', 'Label')}</th><th class="mx">${L('BPM e tonalità', 'BPM and key')}</th><th></th></tr></thead>`;

// esito della verifica dell'attribuzione, accanto al titolo
function linkFlag(t) {
  if (U.tfix[t.id]) return `<button type="button" class="flag v" data-fix="${t.id}">${L('spostato da te', 'moved by you')}</button>`;
  const v = D.links.get(t.id);
  return !v ? '' : `<button type="button" class="flag ${v.st === 'f' ? 'v' : 'q'}" data-fix="${t.id}">${v.st === 'f' ? L('riddim corretto', 'riddim corrected') : L('da verificare', 'to be checked')}</button>`;
}
const rName = id => esc((D.rById.get(id) || {}).name || '?');
function linkWhy(t) {
  const v = D.links.get(t.id), here = `<b>${rName(t.r0)}</b>`;
  if (U.tfix[t.id]) return L(`L'hai spostato tu: nell'archivio è su ${here}.`, `You moved it: in the archive it is on ${here}.`);
  if (!v) return L(`Nell'archivio è su ${here}.`, `In the archive it is on ${here}.`) + (t.flags & 4 ? L(' Un disco o l\'analisi audio lo confermano.', ' A record or the audio analysis confirms it.') : '');
  const there = `<b>${rName(v.alt)}</b>`, disc = v.disc ? L(`il disco «${esc(v.disc)}» lo riporta`, `the record “${esc(v.disc)}” lists it`) : '';
  if (v.st === 'f') return L(`La fonte lo dava su ${there}, ma ${v.why === 'm' ? 'una verifica a mano lo assegna' : disc} su ${here}${v.why === 'da' ? ', e l\'analisi audio concorda' : ''}.`,
    `The source had it on ${there}, but ${v.why === 'm' ? 'a manual check puts it' : disc} on ${here}${v.why === 'da' ? ', and the audio analysis agrees' : ''}.`);
  if (v.disc && v.alt) return L(`L'archivio lo dà su ${here}, ma ${disc} su ${there}. Le prove non bastano per spostarlo: ascoltalo e decidi tu.`, `The archive has it on ${here}, but ${disc} on ${there}. There is not enough evidence to move it: listen and decide for yourself.`);
  return L(`Lo stesso brano, con lo stesso anno e la stessa etichetta, è schedato sia su ${here} sia su ${there}. ${v.why === 'ba' ? `L'analisi audio somiglia molto di più a ${rName(v.alt)}.` : 'Può essere un doppione, oppure un disco con due basi.'} Ascoltalo e decidi tu.`,
    `The same tune, with the same year and label, is filed under both ${here} and ${there}. ${v.why === 'ba' ? `The audio analysis is much closer to ${rName(v.alt)}.` : 'It may be a duplicate, or a record cut on two riddims.'} Listen and decide for yourself.`);
}
// finestra per spostare un brano su un altro riddim
function openFix(tid) {
  const t = D.tById.get(tid), d = $('#fix'), v = D.links.get(tid);
  if (!t || !d) return;
  d.dataset.t = tid;
  $('#fix-t').textContent = `${t.title} — ${names(t.artists) || unkArtist()}`;
  $('#fix-w').innerHTML = linkWhy(t);
  $('#fix-back').hidden = !U.tfix[tid];
  $('#fix-q').value = '';
  fixList(v && v.alt && v.alt !== t.riddim ? [D.rById.get(v.alt)].filter(Boolean) : []);
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
function fixList(list) {
  $('#fix-l').innerHTML = list.map(r => `<li><button type="button" class="ghost" data-to="${r.id}"><b>${esc(r.name)}</b> <span class="m">${r.year || noYear()} · ${plur(r.tunes, 'brano', 'brani')}</span></button></li>`).join('');
}
function fixSearch(q) {
  q = norm(q);
  if (q.length < 2) return [];
  return D.R.filter(r => r.n.includes(q)).sort((a, b) => (b.nn === q) - (a.nn === q) || b.nn.startsWith(q) - a.nn.startsWith(q) || b.tunes - a.tunes).slice(0, 12);
}
// riepilogo delle verifiche nella scheda del riddim
function linkSummary(ts) {
  const ok = ts.filter(t => t.flags & 4 && !D.links.has(t.id)).length, bad = ts.filter(t => (D.links.get(t.id) || {}).st === 'd' && !U.tfix[t.id]).length;
  const fx = ts.filter(t => (D.links.get(t.id) || {}).st === 'f').length;
  const p = [ok ? `${plur(ok, 'brano confermato', 'brani confermati')} ${L("da un disco o dall'analisi audio", 'by a record or by the audio analysis')}` : '', fx ? `${plur(fx, 'attribuzione corretta', 'attribuzioni corrette')}` : '', bad ? `${fmt(bad)} ${L('da verificare a orecchio', 'to be checked by ear')}` : ''].filter(Boolean);
  return p.length ? `<p class="m" id="d-links">${p.join(', ')}.</p>` : '';
}

function spark(ts) {
  const ys = ts.map(t => t.year).filter(Boolean);
  if (ys.length < 3) return '';
  const a = Math.min(...ys), b = Math.max(...ys);
  if (b - a < 2) return '';
  const c = new Array(b - a + 1).fill(0);
  ys.forEach(y => { c[y - a]++; });
  const m = Math.max(...c);
  return `<div class="spark" role="img" aria-label="${L(`Brani incisi per anno, dal ${a} al ${b}`, `Tunes recorded per year, from ${a} to ${b}`)}">${c.map((v, i) => `<i title="${a + i}: ${v}" style="height:${(v / m * 100).toFixed(1)}%"></i>`).join('')}</div><div class="spark-ax"><span>${a}</span><span>${L('brani per anno', 'tunes per year')}</span><span>${b}</span></div>`;
}

// riddim che l'archivio ha schedato due volte, con nomi diversi e gli stessi brani
function sameText(r) {
  const v = (D.meta.same || []).filter(x => x[0] === r.id || x[1] === r.id).map(x => [x[0] === r.id ? x[1] : x[0], x[2]]);
  return v.length ? `<p class="alt">${L('Stessi brani anche su', 'Same tunes also on')} ${v.map(([id, n]) => `<a href="#riddim-${id}">${rName(id)}</a> <span class="nw">(${fmt(n)} ${L('in comune', 'shared')})</span>`).join(', ')}: ${L('può essere la stessa base con un altro nome, o una scheda doppia', 'it may be the same riddim under another name, or a duplicate entry')}</p>` : '';
}
const favLabel = on => on ? L('★︎ Nei preferiti', '★︎ In your favourites') : L('☆︎ Aggiungi ai preferiti', '☆︎ Add to favourites');
function openRiddim(id, still) {
  const r = D.rById.get(id);
  const box = $('#r-detail');
  $('#v-riddim .split').classList.toggle('show-detail', !!r);
  if (!r) { S.curR = null; box.innerHTML = welcome(); $$('#r-list a[aria-current="true"]').forEach(a => a.setAttribute('aria-current', 'false')); return; }
  S.curR = id;
  $$('#r-list a').forEach(a => a.setAttribute('aria-current', String(+a.dataset.id === id)));
  const fam = (D.family.get(r.root) || [r.id]).map(x => D.rById.get(x)).sort((a, b) => (a.year || 9999) - (b.year || 9999));
  const rootR = D.rById.get(r.root) || r;
  const mix = riddimMix(id);
  const prods = r.producers.map(p => `<a href="#artista-${p}">${esc((D.P.get(p) || {}).name || '?')}</a>`).join(', ') || '—';
  const styleOpts = Object.keys(D.meta.styles).map(s => `<option value="${s}"${s === r.style ? ' selected' : ''}>${esc(styleName(s))}</option>`).join('');
  const confTxt = r.style !== r.styleAuto ? L('corretto da te', 'set by you') : (L(['stima incerta', 'stimato', 'stimato, affidabile'], ['uncertain estimate', 'estimated', 'estimated, reliable'])[r.conf] || L('stimato', 'estimated'));
  const albums = (r.albums || []).map(aid => D.A.find(a => a.id === aid)).filter(Boolean);
  const ts = D.tByRiddim.get(id) || [];
  box.innerHTML = `
    <button type="button" class="back" data-back>‹ ${L("Torna all'elenco", 'Back to the list')}</button>
    <div class="dh">${bigDisc(r)}<div class="dt"><h2 class="title" tabindex="-1">${esc(r.name)}</h2>
      ${r.alt && r.alt.length ? `<p class="alt">${L('Conosciuto anche come', 'Also known as')} ${esc(r.alt.join(', '))}</p>` : ''}
      ${sameText(r)}
      ${r.versionOf ? `<p class="alt">${L('Versione di', 'Version of')} <a href="#riddim-${r.versionOf}">${esc((D.rById.get(r.versionOf) || {}).name || '')}</a></p>` : ''}
      <div class="dbtn"><button type="button" id="d-totunes">${plur(ts.length, 'brano', 'brani')} ↓</button><button type="button" class="ghost" id="d-play">${icon('play')} ${L('Ascolta', 'Play')}</button>
      <button type="button" class="ghost" id="d-fav" aria-pressed="${U.fav.has(id)}">${favLabel(U.fav.has(id))}</button>
      <button type="button" class="ghost" id="d-share">${icon('share')} ${L('Condividi', 'Share')}</button></div></div></div>
    <dl class="facts">
      <div><dt>${L('Anno', 'Year')}</dt><dd class="big">${r.year ? (r.yearEst ? 'c. ' : '') + r.year : noYear()}</dd></div>
      <div><dt>${L('Brani', 'Tunes')}</dt><dd class="big">${fmt(r.tunes)}</dd></div>
      <div class="w2"><dt>${L('Genere', 'Genre')} <span class="est">(${confTxt})</span></dt><dd><label class="stylebadge">${dot(r.style)}<select id="d-style" aria-label="${L('Correggi il genere', 'Correct the genre')}">${styleOpts}</select></label></dd></div>
      <div><dt>${L('Scena', 'Scene')}</dt><dd>${esc(sceneName(r.scene))}</dd></div>
      <div class="w2"><dt>${L('Produzione', 'Production')}</dt><dd>${prods}</dd></div>
      <div><dt>${L('Anni di incisione', 'Recorded')}</dt><dd>${r.firstTune ? r.firstTune + (r.lastTune !== r.firstTune ? '–' + r.lastTune : '') : '—'}</dd></div>
      <div><dt>${L('Dub e strumentali', 'Dubs and instrumentals')}</dt><dd>${fmt(r.dubs)}</dd></div>
      <div><dt>${L('Ascolti online', 'Online plays')}</dt><dd>${r.pop ? `<span title="${L('Somma degli ascolti registrati da ListenBrainz per i brani del riddim', 'Total plays recorded by ListenBrainz for the tunes on this riddim')}">${fmt(r.pop)}</span>` : `<span class="m">${L('nessun dato', 'no data')}</span>`}</dd></div>
      <div><dt>${L('Famiglia', 'Family')}</dt><dd>${fam.length > 1 ? `<span class="nw">${plur(fam.length - 1, 'versione', 'versioni')}</span> <span class="nw dim" style="display:block;font-size:15px">${plur(r.familyTunes, 'brano', 'brani')}</span>` : L('nessuna versione', 'no versions')}</dd></div>
    </dl>
    ${spark(ts)}
    <div class="mix">
      <label>BPM<input id="d-bpm" inputmode="decimal" value="${esc(mix.user.b || '')}" placeholder="${mix.libBpm || mix.onBpm ? L('es. ', 'e.g. ') + dec(mix.libBpm || mix.onBpm) : L('es. 90', 'e.g. 90')}"></label>
      <label>${L('Tonalità', 'Key')}<input id="d-key" value="${esc(mix.user.k || '')}" placeholder="${L('es.', 'e.g.')} ${esc(mix.libKey || mix.onKey || 'Am, 8A')}"></label>
      <p class="note">${mixNote(mix)}</p>
    </div>
    <div id="d-compat"></div>
    ${fam.length > 1 ? `<h3>${L(`Famiglia di ${esc(rootR.name)}`, `The ${esc(rootR.name)} family`)}</h3><div class="fam">${fam.map(f => `<a href="#riddim-${f.id}" class="${f.id === id ? 'cur' : ''}">${esc(f.name)} <span class="m">${f.year || noYear()} · ${f.tunes}</span></a>`).join('')}</div>` : ''}
    ${albums.length ? `<h3>${L('Compilation dedicate', 'Riddim albums')}</h3><p>${albums.map(a => `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.title)}</a> <span class="m">${a.year || ''}</span>`).join(' · ')}</p>` : ''}
    <div class="actions">
      <button type="button" id="d-playall">${icon('play')} ${L('Ascolta i brani', 'Play the tunes')}</button>
      <button type="button" id="d-addall" class="ghost">+ ${L('Tutti nel set', 'All to the set')}</button>
      <button type="button" id="d-m3u" class="ghost">${L('Esporta M3U8', 'Export M3U8')}</button>
      <a class="btnlink" href="${yt(r.name + ' riddim mix')}" target="_blank" rel="noopener">${L('Mix su YouTube', 'Mixes on YouTube')}</a>
      <a class="btnlink" href="${ridUrl(r)}" target="_blank" rel="noopener">${L('Scheda su Riddim-ID', 'Riddim-ID page')}</a>
    </div>
    <h3 class="tunes-h">${L('Brani', 'Tunes')}</h3>
    <div class="ttools" id="d-tools">
      <div class="tq"><input id="d-tq" type="search" placeholder="${L('Cerca un brano o un artista', 'Find a tune or an artist')}" aria-label="${L('Cerca tra i brani del riddim', 'Search the tunes on this riddim')}" autocomplete="off">
      <button type="button" class="ghost" id="d-topt" aria-expanded="false" aria-controls="d-opts">${L('Filtri', 'Filters')}</button></div>
      <div class="topts" id="d-opts">
      <select id="d-tkind" aria-label="${L('Tipo di brani', 'Type of tunes')}"><option value="">${L('Tutti i brani', 'All tunes')}</option><option value="v">${L('Solo cantati', 'Vocals only')}</option><option value="d">${L('Solo dub e strumentali', 'Dubs and instrumentals only')}</option><option value="l">${L('Solo in libreria', 'In my library only')}</option><option value="q">${L('Solo da verificare', 'To be checked only')}</option></select>
      <select id="d-tsort" aria-label="${L('Ordina i brani', 'Sort the tunes')}"><option value="year">${L('Per anno di incisione', 'By year recorded')}</option><option value="pop">${L('Più ascoltati', 'Most played')}</option><option value="artist">${L('Per artista', 'By artist')}</option><option value="title">${L('Per titolo', 'By title')}</option></select>
      ${fam.length > 1 ? `<label class="ck"><input id="d-tfam" type="checkbox"> ${L('Tutta la famiglia', 'Whole family')}</label>` : ''}
      <label class="ck"><input id="d-tfix" type="checkbox"${S.fixing ? ' checked' : ''}> ${L('Correggi i riddim', 'Correct riddims')}</label></div>
      <div class="jump" id="d-jump" role="group" aria-label="${L('Vai a', 'Jump to')}"></div>
    </div>
    ${linkSummary(ts)}
    <p class="count" id="d-tcount"></p>
    <div><table class="tt tunes">${tuneHead(L('Brano e artista', 'Tune and artist'))}<tbody id="d-tbody"></tbody></table></div>`;
  renderTunes();
  renderCompat(id);
  if (still) return;
  const top = box.getBoundingClientRect().top;
  if (window.innerWidth <= 900 || top > window.innerHeight * 0.7 || top < -box.offsetHeight + 80) box.scrollIntoView({ block: 'start' });
}

const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function detailTunes() {
  const r = D.rById.get(S.curR);
  const famBox = $('#d-tfam');
  const ids = famBox && famBox.checked ? (D.family.get(r.root) || [r.id]) : [r.id];
  let ts = ids.flatMap(x => D.tByRiddim.get(x) || []);
  const q = norm(($('#d-tq') || {}).value || '');
  const kind = ($('#d-tkind') || {}).value || '';
  if (q) { const ws = qWords(q); ts = ts.filter(t => { const h = t.tn + ' ' + t.an; return h.includes(q) || hasAll(ws, h); }); }
  if (kind === 'v') ts = ts.filter(t => !(t.flags & 2));
  if (kind === 'd') ts = ts.filter(t => t.flags & 2);
  if (kind === 'l') ts = ts.filter(t => LIB.byTune.has(t.id));
  if (kind === 'q') ts = ts.filter(t => (D.links.get(t.id) || {}).st === 'd' && !U.tfix[t.id]);
  if (S.pvOnly) ts = ts.filter(t => canPlay(t) === 1);
  const sort = ($('#d-tsort') || {}).value || 'year';
  const cmp = {
    year: (a, b) => ((b.flags & 1) - (a.flags & 1)) || (a.year || 9999) - (b.year || 9999) || a.title.localeCompare(b.title),
    pop: (a, b) => (b.pop || 0) - (a.pop || 0) || ((b.flags & 1) - (a.flags & 1)) || (a.year || 9999) - (b.year || 9999),
    artist: (a, b) => byText(a.an, b.an) || byText(a.tn, b.tn),
    title: (a, b) => byText(a.tn, b.tn)
  }[sort];
  return { ts: ts.sort(cmp), multi: ids.length > 1, sort };
}
function renderTunes() {
  const { ts, multi, sort } = detailTunes();
  const gq = norm(F.q);
  const hit = gq && F.where === 'all' ? t => t.tn.includes(gq) || t.an.includes(gq) : null;
  const shown = ts.slice(0, 800);
  // gruppi per decennio o per lettera, con i pulsanti per saltarci
  const group = t => sort === 'year' ? (t.flags & 1 ? ['o', L('Originale', 'Original')] : t.year ? [String(Math.floor(t.year / 10) * 10), decadeName(Math.floor(t.year / 10) * 10)] : ['x', L('Senza anno', 'No year')])
    : sort === 'pop' ? null : (c => /[a-z]/.test(c) ? [c, c.toUpperCase()] : ['0', '#'])((sort === 'artist' ? t.an : t.tn).charAt(0));
  const gs = new Map();
  if (shown.length > 20) for (const t of shown) { const g = group(t); if (!g) break; if (!gs.has(g[0])) gs.set(g[0], { name: g[1], n: 0 }); gs.get(g[0]).n++; }
  let last = '';
  $('#d-jump').innerHTML = `<button type="button" class="chip" id="d-tpv" aria-pressed="${S.pvOnly}">${icon('play')} ${L('Con anteprima', 'With preview')}</button>` + (gs.size > 1 ? [...gs].map(([k, g]) => `<button type="button" class="chip" data-jump="${k}">${g.name}${sort === 'year' && k !== 'o' ? ` <span>${g.n}</span>` : ''}</button>`).join('') : '');
  $('#d-topt').classList.toggle('on', !!($('#d-tkind').value || $('#d-tsort').value !== 'year' || multi || S.fixing));
  $('#d-tbody').innerHTML = shown.map(t => {
    const g = gs.size > 1 ? group(t) : null, head = g && g[0] !== last ? `<tr class="grp" id="g-${g[0]}"><th colspan="6" scope="rowgroup">${g[1]}</th></tr>` : '';
    if (g) last = g[0];
    return head + tuneRow(t, { showRiddim: multi, hit, fixing: S.fixing });
  }).join('') || `<tr><td colspan="6" class="m">${L('Nessun brano.', 'No tunes.')}</td></tr>`;
  const own = ts.filter(t => LIB.byTune.has(t.id)).length;
  const no = ts.filter(t => canPlay(t) === 0).length, yes = ts.filter(t => canPlay(t) === 1).length;
  const pvTxt = !yes && !no ? '' : ` · ${fmt(yes)} ${L('da ascoltare qui', 'playable here')}${no ? ` · ${fmt(no)} ${L('senza anteprima', 'without a preview')}` : ''}${ts.length - yes - no ? ` · ${fmt(ts.length - yes - no)} ${L('da controllare', 'not checked yet')}` : ''}`;
  $('#d-tcount').textContent = `${plur(ts.length, 'brano', 'brani')}${pvTxt}${own ? ` · ${own} ${L('nella tua libreria', 'in your library')}` : ''}${ts.length > shown.length ? ` · ${L('mostrati i primi', 'showing the first')} ${shown.length}` : ''}`;
}

// riddim con BPM entro il 4% (anche a tempo doppio o dimezzato) e tonalità compatibile sulla ruota Camelot
function compatList(id) {
  const me = riddimMix(id);
  const out = [];
  if (!me.bpm && !me.keyOk) return out;
  const style = (D.rById.get(id) || {}).style;
  for (const r of D.R) {
    if (r.id === id) continue;
    const u = U.rk[r.id];
    const hasLib = LIB.ownByRiddim.get(r.id);
    if (!u && !hasLib && !r.aBpm && !r.aKey && !S.meas.has(r.id)) continue;
    const o = riddimMix(r.id);
    if (!o.bpm && !o.keyOk) continue;
    let ok = true, score = 0, cmp = 0;
    if (me.bpm && o.bpm) {
      cmp++;
      const ratio = [o.bpm, o.bpm * 2, o.bpm / 2].map(b => Math.abs(b - me.bpm) / me.bpm).sort((a, b) => a - b)[0];
      if (ratio > 0.04) ok = false; else score += 1 - ratio * 10;
    }
    const keys = me.keyOk && o.keyOk;
    if (keys) { cmp++; if (!camCompatible(me.key, o.key)) ok = false; else score += 1; }
    if (!cmp) continue;
    // a parità di BPM e tonalità, prima i riddim dello stesso genere
    if (r.style === style) score += 0.3;
    // un riddim noto solo per BPM o solo per tonalità vale meno di uno che combacia su entrambi
    if (!(me.bpm && o.bpm) || !keys) score -= 0.5;
    // a parità di tutto, prima i riddim più noti (ascolti online e numero di brani)
    score += Math.min(0.4, Math.log10(1 + (r.pop || 0)) / 15) + Math.min(0.2, Math.log10(1 + r.tunes) / 10);
    if (ok) out.push({ r, o, score });
  }
  return out.sort((a, b) => b.score - a.score || b.r.tunes - a.r.tunes);
}
// cosa vuol dire «compatibile» per questo riddim, secondo i dati che ha davvero
function compatDesc(name, mix) {
  const n = esc(name);
  if (mix.bpm && mix.keyOk) return L(`Riddim con BPM entro il 4% e tonalità compatibile sulla ruota Camelot con il riddim ${n} (${Math.round(mix.bpm)} BPM · ${esc(mix.key)})`, `Riddims within 4% of the BPM and with a compatible key on the Camelot wheel for the ${n} riddim (${Math.round(mix.bpm)} BPM · ${esc(mix.key)})`);
  if (mix.bpm) {
    const some = mix.key || (mix.r && mix.r.aKey);
    return L(`Riddim con BPM entro il 4% rispetto al riddim ${n} (${Math.round(mix.bpm)} BPM). La sua tonalità ${some ? 'è incerta' : 'non è nota'}, quindi il confronto è solo sul tempo: controlla la tonalità a orecchio`,
      `Riddims within 4% of the BPM of the ${n} riddim (${Math.round(mix.bpm)} BPM). Its key is ${some ? 'uncertain' : 'unknown'}, so only the tempo is compared: check the key by ear`);
  }
  return L(`Riddim con tonalità compatibile con il riddim ${n} (${esc(mix.key)}); il suo BPM non è noto`, `Riddims in a key compatible with the ${n} riddim (${esc(mix.key)}); its BPM is unknown`);
}
const keyShow = m => m.key ? esc(m.key) + (m.keyOk ? '' : '?') : '?';
function renderCompat(id) {
  const box = $('#d-compat');
  if (!box) return;
  const out = compatList(id);
  const r = D.rById.get(id) || {};
  box.innerHTML = out.length ? `<h3>${L('Si mixano bene con questo riddim', 'Mixes well with this riddim')}</h3><p class="sub">${compatDesc(r.name, riddimMix(id))}. ${L('Prima quelli dello stesso genere. Contano i valori scritti da te, quelli dei tuoi file e quelli degli archivi online; il punto di domanda segna una tonalità da verificare.', 'Same genre first. Based on the values you typed in, those from your files and those from the online archives; a question mark means the key needs checking.')}</p>
    <div class="fam">${out.slice(0, 16).map(x => `<a href="#riddim-${x.r.id}">${esc(x.r.name)} <span class="m">${x.o.bpm ? Math.round(x.o.bpm) : '?'} BPM · ${keyShow(x.o)}</span></a>`).join('')}</div>` : '';
}

/* ---------- vista: artisti ---------- */
function renderPeople() {
  const q = norm($('#a-q').value);
  let list = [...D.P.values()].filter(p => p.nt || p.np || p.nr);
  // "[Dub]" e simili sono segnaposto della fonte per le versioni senza artista: compaiono solo se cercati
  list = q ? list.filter(p => p.n.includes(q) || hasAll(qWords(q), p.n)) : list.filter(p => !p.name.startsWith('['));
  list.sort((a, b) => (q ? ((b.n === q) - (a.n === q)) : 0) || (b.nt + b.np) - (a.nt + a.np));
  S.aList = list;
  $('#a-count').textContent = list.length ? `${plur(list.length, 'persona o gruppo', 'persone e gruppi')}${list.length > 200 ? L(' · mostrati i primi 200: cerca per nome per trovare gli altri', ' · showing the first 200: search by name to find the others') : ''}` : L('Nessun artista con questo nome.', 'No artist with this name.');
  $('#a-list').innerHTML = list.slice(0, 200).map(p => `<li><a href="#artista-${p.id}" data-id="${p.id}" aria-current="${p.id === S.curP}">
    <span><b>${esc(p.name)}</b><br><span class="m">${p.nt ? plur(p.nt, 'brano come artista', 'brani come artista') : ''}${p.nt && (p.np || p.nr) ? ' · ' : ''}${p.np ? plur(p.np, 'brano prodotto', 'brani prodotti') : ''}${p.nr ? (p.np ? ', ' : '') + plur(p.nr, 'riddim prodotto', 'riddim prodotti') : ''}</span></span>
    <span class="n">${fmt(p.nt + p.np)}</span></a></li>`).join('');
}
const REGIONS = {};
const SUBREGION = { 'GB-ENG': ['Inghilterra', 'England'], 'GB-SCT': ['Scozia', 'Scotland'], 'GB-WLS': ['Galles', 'Wales'], 'GB-NIR': ['Irlanda del Nord', 'Northern Ireland'] };
function countryName(cc) {
  if (!cc) return '';
  if (SUBREGION[cc]) return L(...SUBREGION[cc]);
  try { return (REGIONS[LANG] = REGIONS[LANG] || new Intl.DisplayNames([loc()], { type: 'region' })).of(cc.split('-')[0].toUpperCase()) || cc; } catch (e) { return cc; }
}
function leanText(v) {
  if (v >= 0.35) return L('Incide soprattutto su riddim dancehall', 'Records mostly on dancehall riddims');
  if (v >= 0.12) return L('Più spesso su riddim dancehall', 'More often on dancehall riddims');
  if (v <= -0.35) return L('Incide soprattutto su riddim roots e one drop', 'Records mostly on roots and one drop riddims');
  if (v <= -0.12) return L('Più spesso su riddim roots e one drop', 'More often on roots and one drop riddims');
  return L('Si muove tra roots e dancehall', 'Moves between roots and dancehall');
}
function openPerson(id, still) {
  const p = D.P.get(id);
  const box = $('#a-detail');
  $('#v-artisti .split').classList.toggle('show-detail', !!p);
  if (!p) { box.innerHTML = `<div class="empty">${L('Cerca un artista o un produttore per vedere su quali riddim ha inciso.', 'Search for an artist or a producer to see which riddims they recorded on.')}</div>`; return; }
  S.curP = id;
  $$('#a-list a').forEach(a => a.setAttribute('aria-current', String(+a.dataset.id === id)));
  const ts = (D.tByArtist.get(id) || []).slice().sort((a, b) => (a.year || 9999) - (b.year || 9999));
  const rids = new Set(ts.map(t => t.riddim));
  const prodR = (D.rByProd.get(id) || []).map(x => D.rById.get(x)).sort((a, b) => (a.year || 9999) - (b.year || 9999));
  const prodT = D.tByProd.get(id) || [];
  box.innerHTML = `<button type="button" class="back" data-back>‹ ${L("Torna all'elenco", 'Back to the list')}</button>
    <h2 class="title" tabindex="-1">${esc(p.name)}</h2>
    <p class="sub">${[countryName(p.country), ts.length > 4 ? leanText(p.lean) + L(' (stima)', ' (estimate)') : ''].filter(Boolean).map(esc).join(' · ')}</p>
    <dl class="facts f4">
      <div><dt>${L('Brani incisi', 'Tunes recorded')}</dt><dd class="big">${fmt(ts.length)}</dd></div>
      <div><dt>${L('Su riddim diversi', 'On different riddims')}</dt><dd class="big">${fmt(rids.size)}</dd></div>
      <div><dt>${L('Brani prodotti', 'Tunes produced')}</dt><dd class="big">${fmt(prodT.length)}</dd></div>
      <div><dt>${L('Riddim prodotti', 'Riddims produced')}</dt><dd class="big">${fmt(prodR.length)}</dd></div>
    </dl>
    <p><a class="btnlink" href="#classifiche-artista-${p.id}">${L(`Classifica dei riddim di ${esc(p.name)}`, `${esc(p.name)}: riddim chart`)}</a></p>
    ${prodR.length ? `<h3>${L('Riddim prodotti', 'Riddims produced')}</h3><div class="fam">${prodR.map(r => `<a href="#riddim-${r.id}">${dot(r.style)} ${esc(r.name)} <span class="m">${r.year || noYear()} · ${r.tunes}</span></a>`).join('')}</div>` : ''}
    ${ts.length ? `<h3>${L('Brani come artista', 'Tunes as artist')}</h3><div><table class="tt tunes">${tuneHead(L('Brano e riddim', 'Tune and riddim'))}<tbody>${ts.slice(0, 1500).map(t => tuneRow(t, { showRiddim: true })).join('')}</tbody></table></div>${ts.length > 1500 ? `<p class="m">${L('Mostrati i primi', 'Showing the first')} ${fmt(1500)} ${L('brani su', 'tunes of')} ${fmt(ts.length)}.</p>` : ''}` : ''}
    ${!ts.length && prodT.length ? `<h3>${L('Brani prodotti', 'Tunes produced')}</h3><div><table class="tt tunes"><tbody>${prodT.slice(0, 1500).map(t => tuneRow(t, { showRiddim: true })).join('')}</tbody></table></div>` : ''}
    <p class="m">${L("Il tasto play suona il tuo file, se è in libreria, altrimenti un'anteprima di 30 secondi; ⋯ apre dettagli e collegamenti. Scheda completa su", 'Play starts your own file if it is in your library, otherwise a 30-second preview; ⋯ opens the details and links. Full profile on')} <a href="https://riddim-id.com/artists/${p.id}" target="_blank" rel="noopener">Riddim-ID</a>.</p>`;
  if (!still && window.innerWidth <= 900) box.scrollIntoView({ block: 'start' });
}

/* ---------- vista: pagina di un brano ---------- */
const searchLinks = t => {
  const q = encodeURIComponent(names(t.artists).replace(/ & /g, ' ') + ' ' + t.title.replace(/\s*\(\d+\)\s*$/, ''));
  return [['YouTube', yt(names(t.artists) + ' ' + t.title)], ['Discogs', `https://www.discogs.com/search/?type=release&q=${q}`], ['Bandcamp', `https://bandcamp.com/search?item_type=t&q=${q}`]];
};
function openTune(id) {
  const t = D.tById.get(id), box = $('#t-detail');
  S.curT = t ? id : null;
  if (!t) { box.innerHTML = ''; return; }
  const r = D.rById.get(t.riddim) || {}, lab = (D.L.get(t.label) || {}).name || '', mix = tuneMix(t), can = canPlay(t), inSet = curSet().items.includes(id);
  const person = a => `<a href="#artista-${a}">${esc((D.P.get(a) || {}).name || '?')}</a>`;
  const byPop = (a, b) => (b.pop || 0) - (a.pop || 0) || (canPlay(b) - canPlay(a)) || (a.year || 9999) - (b.year || 9999);
  const same = (D.tByRiddim.get(t.riddim) || []).filter(x => x !== t).sort(byPop).slice(0, 8);
  const other = [...new Set(t.artists.flatMap(a => D.tByArtist.get(a) || []))].filter(x => x !== t && x.riddim !== t.riddim).sort(byPop).slice(0, 8);
  const table = (list, second, showRiddim) => `<table class="tt tunes">${tuneHead(second)}<tbody>${list.map(x => tuneRow(x, { showRiddim })).join('')}</tbody></table>`;
  box.innerHTML = `
    <p class="crumb"><a href="#riddim-${r.id}">‹ ${esc(r.name)} riddim</a></p>
    <div class="dh">${bigDisc(r)}<div class="dt"><h2 class="title" tabindex="-1">${esc(t.title)}</h2>
      <p class="by">${t.artists.map(person).join(' & ') || unkArtist()}</p>
      <p class="m">${t.flags & 1 ? `<span class="flag o">${L('originale', 'original')}</span>` : ''}${t.flags & 2 ? `<span class="flag d">${L('dub / strumentale', 'dub / instrumental')}</span>` : ''}${LIB.byTune.has(id) ? `<span class="flag l">${inLib()}</span>` : ''}${linkFlag(t)}</p>
      <div class="dbtn">${can ? `<button type="button" data-play="${id}">${icon('play')} ${LIB.byTune.has(id) ? L('Ascolta', 'Play') : can > 0 ? L("Ascolta l'anteprima", 'Play the preview') : L("Cerca l'anteprima", 'Look for a preview')}</button>` : ''}
      <button type="button" class="ghost" id="t-set" aria-pressed="${inSet}">${inSet ? '✓ ' + L('Nel set', 'In the set') : '+ ' + setLabel(false)}</button>
      <button type="button" class="ghost" id="t-gen">${L('Crea un set da qui', 'Build a set from here')}</button>
      <button type="button" class="ghost" id="t-share">${icon('share')} ${L('Condividi', 'Share')}</button></div></div></div>
    ${can === 0 ? `<p class="m">${L("Apple Music non ha un'anteprima di questa incisione: prova uno dei collegamenti qui sotto.", 'Apple Music has no preview of this recording: try one of the links below.')}</p>` : ''}
    <dl class="facts">
      <div><dt>Riddim</dt><dd><a href="#riddim-${r.id}">${esc(r.name)}</a></dd></div>
      <div><dt>${L('Anno', 'Year')}</dt><dd>${t.year || noYear()}</dd></div>
      <div><dt>${L('Etichetta', 'Label')}</dt><dd>${esc(lab) || '—'}</dd></div>
      <div><dt>${L('Produzione', 'Production')}</dt><dd>${t.producers.map(person).join(', ') || '—'}</dd></div>
      <div><dt>${L('BPM e tonalità', 'BPM and key')}</dt><dd>${mix || `<span class="m">${L('nessun dato', 'no data')}</span>`}</dd></div>
      <div><dt>${L('Ascolti online', 'Online plays')}</dt><dd>${t.pop ? fmt(t.pop) : `<span class="m">${L('nessun dato', 'no data')}</span>`}</dd></div>
    </dl>
    <h3>${L('Ascolta e compra', 'Listen and buy')}</h3>
    <div id="t-links">${tuneLinks(t)}</div>
    ${same.length ? `<h3>${L(`Altri brani su ${esc(r.name)}`, `More tunes on ${esc(r.name)}`)}</h3>${table(same, L('Brano e artista', 'Tune and artist'))}<p><a class="btnlink" href="#riddim-${r.id}">${L('Vedi tutti', 'See all')} (${fmt(r.tunes)})</a></p>` : ''}
    ${other.length ? `<h3>${L('Dagli stessi artisti', 'By the same artists')}</h3>${table(other, L('Brano e riddim', 'Tune and riddim'), true)}` : ''}
    <p><button type="button" class="link" data-fix="${id}">${L('Il riddim è sbagliato? Correggilo', 'Wrong riddim? Correct it')}</button></p>`;
  if (!DG.map) discs().then(() => { if (S.curT === id) $('#t-links').innerHTML = tuneLinks(t); ytSync(); checkVideo(t); }); else checkVideo(t);
}
// dischi e video da Discogs: il file si carica solo quando serve (pagina o dettagli di un brano, classifiche)
const DG = { map: null, wait: null };
function discs() {
  if (!DG.wait) DG.wait = fetchJSON('discogs.json', () => {}).then(rows => {
    const m = new Map();
    let id = 0;
    for (const [d, disc, master, kind, year, video] of rows) { id += d; m.set(id, { disc, master, kind, year, video }); }
    DG.map = m;
  }).catch(() => { DG.wait = null; });
  return DG.wait;
}
// link a YouTube di un brano: il video se è noto, altrimenti la ricerca. Nasce con quello che si sa già; ytSync lo aggiorna
function ytOf(t) {
  const x = DG.map && DG.map.get(t.id);
  return x && x.video ? { href: 'https://www.youtube.com/watch?v=' + x.video, txt: L('Video su YouTube', 'Video on YouTube') }
    : { href: yt(names(t.artists) + ' ' + t.title), txt: L('Cerca su YouTube', 'Search on YouTube') };
}
function ytLink(t, cls = '') {
  const y = ytOf(t), ib = cls === 'ib';
  return `<a${cls ? ` class="${cls}"` : ''} data-yt="${t.id}" href="${esc(y.href)}" target="_blank" rel="noopener"${ib ? ` title="${y.txt}" aria-label="${y.txt}: ${esc(t.title)}"` : ''}>${ib ? 'YT' : y.txt}</a>`;
}
function ytSync() {
  for (const a of $$('a[data-yt]')) {
    const t = D.tById.get(+a.dataset.yt);
    if (!t) continue;
    const y = ytOf(t);
    a.href = y.href;
    if (a.classList.contains('ib')) { a.title = y.txt; a.setAttribute('aria-label', `${y.txt}: ${t.title}`); } else a.textContent = y.txt;
  }
}
// nelle classifiche il video si controlla solo quando ci si avvicina al tasto, non per tutta la lista
for (const ev of ['pointerover', 'focusin']) document.addEventListener(ev, e => {
  const a = e.target.closest && e.target.closest('a.ib[data-yt]'), t = a && D.tById.get(+a.dataset.yt);
  if (t) checkVideo(t);
});
function tuneLinks(t) {
  const apple = storeUrl(t), x = DG.map && DG.map.get(t.id), ext = (u, txt, c = '') => `<a class="btnlink${c}" href="${esc(u)}" target="_blank" rel="noopener">${txt}</a>`;
  const kind = x && { v: L('Vinile', 'Vinyl'), c: 'CD', k: L('Cassetta', 'Cassette') }[x.kind];
  const found = [];
  if (apple) found.push(ext(apple, 'Apple Music', ' main'));
  if (x && x.video) found.push(ext('https://www.youtube.com/watch?v=' + x.video, L('Video su YouTube', 'Video on YouTube'), ' main" id="t-video'));
  if (x && kind) found.push(ext(x.master ? `https://www.discogs.com/sell/list?master_id=${x.master}` : 'https://www.discogs.com/sell/release/' + x.disc, L('Copie in vendita su Discogs', 'Copies for sale on Discogs'), ' main'));
  const rest = searchLinks(t).filter(([n]) => !(n === 'Discogs' && x && x.disc) && !(n === 'YouTube' && x && x.video));
  return `${found.length ? `<p class="lk">${found.join(' ')}</p>` : ''}
    ${x && x.disc ? `<p class="m">${L('Disco di riferimento:', 'Reference record:')} <a href="https://www.discogs.com/release/${x.disc}" target="_blank" rel="noopener">${[kind || L('altro formato', 'other format'), x.year].filter(Boolean).join(', ')}</a> · ${L('dati Discogs', 'data from Discogs')}</p>` : ''}
    <p class="lk"><span class="m">${L('Cerca su', 'Search on')}</span> ${rest.map(([n, u]) => ext(u, n)).join(' ')}</p>`;
}
// un video tolto da YouTube ha una miniatura di riserva larga 120 punti: in quel caso si torna alla ricerca
function checkVideo(t) {
  const x = DG.map && DG.map.get(t.id);
  if (!x || !x.video || x.seen) return;
  x.seen = true;
  const im = new Image();
  im.referrerPolicy = 'no-referrer';
  im.onload = () => { if (im.naturalWidth > 120) return; x.video = ''; if (S.curT === t.id && $('#t-links')) $('#t-links').innerHTML = tuneLinks(t); ytSync(); };
  im.src = `https://i.ytimg.com/vi/${x.video}/mqdefault.jpg`;
}

/* ---------- set ---------- */
function curSet() { return U.sets.list.find(s => s.id === U.sets.cur) || U.sets.list[0]; }
function toggleInSet(tid) {
  const s = curSet();
  const i = s.items.indexOf(tid);
  if (i >= 0) s.items.splice(i, 1); else s.items.push(tid);
  saveUser();
  return i < 0;
}
// come si passa dal brano a al brano b: stesso riddim, salto di BPM, tonalità compatibile o no
function transition(a, b) {
  if (a.riddim === b.riddim) return { cls: 'ok', txt: L('stesso riddim', 'same riddim') };
  const ra = D.rById.get(a.riddim) || {}, rb = D.rById.get(b.riddim) || {};
  const ma = riddimMix(a.riddim), mb = riddimMix(b.riddim);
  const parts = [];
  let cls = 'ok';
  if (ma.bpm && mb.bpm) {
    const f = [1, 2, 0.5].sort((x, y) => Math.abs(mb.bpm * x - ma.bpm) - Math.abs(mb.bpm * y - ma.bpm))[0];
    const pct = Math.round((mb.bpm * f - ma.bpm) / ma.bpm * 100);
    const ap = Math.abs(pct);
    const raw = Math.abs((mb.bpm * f - ma.bpm) / ma.bpm * 100);
    parts.push((ap === 0 ? L('stesso BPM', 'same BPM') : `${pct > 0 ? '+' : '−'}${ap}% BPM`) + (f !== 1 ? (f === 2 ? L(' (a tempo doppio)', ' (double time)') : L(' (a tempo dimezzato)', ' (half time)')) : ''));
    if (raw > 8) cls = 'bad'; else if (raw > 4) cls = 'warn';
  } else parts.push(L('BPM non noto', 'BPM unknown'));
  if (ma.key && mb.key) {
    const ok = camCompatible(ma.key, mb.key), sure = ma.keyOk && mb.keyOk;
    parts.push(`${keyShow(ma)} → ${keyShow(mb)}${ok ? '' : sure ? L(', tonalità lontana', ', distant key') : L(', tonalità da verificare', ', key to be checked')}`);
    if (!ok && sure && cls === 'ok') cls = 'warn';
  }
  if (ra.root && ra.root === rb.root) parts.unshift(L('stessa famiglia', 'same family'));
  if (!ma.bpm || !mb.bpm) cls = cls === 'ok' ? 'unk' : cls;
  return { cls, txt: parts.join(' · ') };
}
// il brano da proporre per un riddim: prima quelli che hai in libreria, poi il più ascoltato, poi l'originale
function setPick(rid, inSet) {
  return (D.tByRiddim.get(rid) || []).filter(t => !inSet.has(t.id) && !(t.flags & 2))
    .sort((a, b) => (LIB.byTune.has(b.id) - LIB.byTune.has(a.id)) || ((b.pop || 0) - (a.pop || 0)) || ((b.flags & 1) - (a.flags & 1)) || (a.year || 9999) - (b.year || 9999))[0];
}
/* Oltre 30 brani la scaletta si legge per riddim: ogni serie è un riquadro che si apre. open: riddim aperti, per elenco. */
const GB = { gen: new Set(), set: new Set(), LONG: 30 };
function blocks(ts) {
  const out = [];
  ts.forEach((t, i) => { const b = out[out.length - 1]; if (b && b.rid === t.riddim) b.n++; else out.push({ rid: t.riddim, from: i, n: 1 }); });
  return out;
}
function setRows(ts, rows, which, cls) {
  if (ts.length <= GB.LONG) return `<ol class="slist${cls}">${rows.join('')}</ol>`;
  return blocks(ts).map(b => {
    const l = ts.slice(b.from, b.from + b.n), t = l[0], p = ts[b.from - 1], r = D.rById.get(b.rid) || {}, sd = MX.snd.get(t.id), fl = MX.feel.get(t.id), es = l.map(x => (MX.feel.get(x.id) || {}).e).filter(Boolean);
    const bpm = sd ? Selecta.felt(sd.bpm) : riddimMix(b.rid).bpm, tr = p && sd && MX.snd.has(p.id) ? gStep(p, t) : null, ys = l.map(x => x.year).filter(Boolean), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return `<details class="gb" data-rid="${b.rid}"${GB[which].has(b.rid) ? ' open' : ''}><summary><span class="gb-n">${b.from + 1}${b.n > 1 ? '–' + (b.from + b.n) : ''}</span><span class="gb-t"><b>${dot(r.style)} ${esc(r.name || '')}</b> <span class="m">${plur(b.n, 'brano', 'brani')}${ys.length ? ' · ' + (y0 === y1 ? y0 : `${y0}–${y1}`) : ''}</span><br><span class="m">${[genOf(t), bpm ? Math.round(bpm) + '\u00a0BPM' : '', fl && fl.key, es.length ? `${L('energia', 'energy')}\u00a0${Math.round(es.reduce((a, x) => a + x, 0) / es.length)}` : ''].filter(Boolean).join(' · ')}</span>${tr && (tr.cls === 'warn' || tr.cls === 'bad') ? `<br><span class="tr ${tr.cls}">${esc(tr.txt)}</span>` : ''}</span></summary>
      <ol class="slist${cls}" style="counter-reset:s ${b.from}">${rows.slice(b.from, b.from + b.n).join('')}</ol></details>`;
  }).join('');
}
const allOpen = (ts, which) => ts.every(t => GB[which].has(t.riddim));
const allBtn = (ts, which) => ts.length > GB.LONG ? `<p><button type="button" class="ghost" data-gball="${which}">${allOpen(ts, which) ? L('Chiudi tutti i riddim', 'Close all riddims') : L('Apri tutti i riddim', 'Open all riddims')}</button></p>` : '';
// l'andamento dell'energia, una colonna per brano; a parole per chi non vede il grafico
function curve(ts) {
  const es = ts.map(t => (MX.feel.get(t.id) || {}).e || 0), k = es.filter(Boolean);
  if (k.length < 8) return '';
  const top = Math.max(...es), at = es.indexOf(top) + 1, last = es.filter(Boolean).pop();
  return `<div class="g-curve"><div class="spark" aria-hidden="true"${ts.length > 80 ? ' style="gap:0"' : ''}>${es.map(e => `<i style="height:${Math.round(e * 10)}%"></i>`).join('')}</div>
    <p class="m">${L(`Energia: parte da ${Math.round(es[0] || k[0])}, tocca ${Math.round(top)} al brano ${at}, chiude a ${Math.round(last)}.`, `Energy: starts at ${Math.round(es[0] || k[0])}, reaches ${Math.round(top)} at tune ${at}, ends at ${Math.round(last)}.`)}</p></div>`;
}
function renderSet() {
  if (!$('#g-box').hidden) renderGen();
  const s = curSet();
  const known = s.items.filter(id => D.tById.has(id));
  if (known.length !== s.items.length) { s.items = known; saveUser(); }
  $('#s-pick').innerHTML = U.sets.list.map(x => `<option value="${esc(x.id)}"${x.id === s.id ? ' selected' : ''}>${esc(x.name)} (${x.items.length})</option>`).join('');
  const ts = s.items.map(id => D.tById.get(id)).filter(Boolean);
  const rset = new Set(ts.map(t => t.riddim));
  const own = ts.filter(t => LIB.byTune.has(t.id)).length;
  if (ts.length && !MX.wait && !MX.tried) { MX.tried = true; mixes().then(() => { if (S.view === 'set') renderSet(); }); } // tempo ed energia di ogni incisione, come nella proposta
  const trs = ts.map((t, i) => !i ? null : MX.snd.has(ts[i - 1].id) && MX.snd.has(t.id) ? gStep(ts[i - 1], t) : transition(ts[i - 1], t));
  const tempo = t => MX.snd.has(t.id) ? Selecta.felt(MX.snd.get(t.id).bpm) : riddimMix(t.riddim).bpm;
  const bpms = ts.map(tempo).filter(Boolean);
  const hard = trs.filter(x => x && x.cls === 'bad').length;
  $('#s-sum').textContent = ts.length ? [plur(ts.length, 'brano', 'brani') + L(' su ', ' on ') + plur(rset.size, 'riddim', 'riddim'),
    bpms.length ? (Math.round(Math.min(...bpms)) === Math.round(Math.max(...bpms)) ? `${Math.round(bpms[0])} BPM` : `${L('da', 'from')} ${Math.round(Math.min(...bpms))} ${L('a', 'to')} ${Math.round(Math.max(...bpms))} BPM`) : '',
    hard ? plur(hard, 'salto di tempo', 'salti di tempo') + L(' oltre l’8%', ' over 8%') : '',
    own ? `${own} ${L('con file in libreria', 'with a file in your library')}` : ''].filter(Boolean).join(' · ') : L('Il set è vuoto: aggiungi brani con il tasto + dalle schede dei riddim o dalle classifiche.', 'The set is empty: add tunes with the + button from the riddim pages or the charts.');
  $('#s-exp').hidden = !ts.length;
  $('#s-list').innerHTML = (ts.length > GB.LONG ? curve(ts) + allBtn(ts, 'set') : '') + setRows(ts, ts.map((t, i) => {
    const r = D.rById.get(t.riddim) || {};
    const same = (i > 0 && ts[i - 1].riddim === t.riddim) || (i < ts.length - 1 && ts[i + 1].riddim === t.riddim);
    const mix = riddimMix(t.riddim), bpm = tempo(t), key = (MX.feel.get(t.id) || {}).key || mix.key;
    const tr = trs[i];
    return `<li draggable="true" data-i="${i}" class="${same ? 'same' : ''}"><div>${tr ? `<span class="tr ${tr.cls}">${esc(tr.txt)}</span><br>` : ''}<b><a class="tt-l" href="#brano-${t.id}" draggable="false">${esc(t.title)}</a></b> <span class="m">· ${esc(names(t.artists))} · ${t.year || ''}</span><br>
      <span class="m">${dot(r.style)} <a href="#riddim-${r.id}">${esc(r.name || '')}</a>${bpm ? ' · ' + Math.round(bpm) + ' BPM' : ''}${key ? ' · ' + esc(key) : ''}${LIB.byTune.has(t.id) ? ' · <span class="own">file</span>' : ''}</span></div>
      <div class="ctl"><button type="button" data-sp="${i}" aria-label="${L('Ascolta', 'Play')} ${esc(t.title)}">${icon('play')}</button><button type="button" data-su="${i}" aria-label="${L('Sposta su', 'Move up')}: ${esc(t.title)}">↑</button><button type="button" data-sd="${i}" aria-label="${L('Sposta giù', 'Move down')}: ${esc(t.title)}">↓</button><button type="button" data-sx="${i}" aria-label="${L('Togli dal set', 'Remove from set')}: ${esc(t.title)}">×</button></div></li>`;
  }), 'set', '');
  // suggerimenti per continuare dall'ultimo brano
  const last = ts[ts.length - 1];
  if (!last) { $('#s-suggest').innerHTML = ''; return; }
  const r = D.rById.get(last.riddim);
  const inSet = new Set(s.items);
  const same = (D.tByRiddim.get(r.id) || []).filter(t => !inSet.has(t.id) && !(t.flags & 2))
    .sort((a, b) => (LIB.byTune.has(b.id) - LIB.byTune.has(a.id)) || ((b.pop || 0) - (a.pop || 0)) || ((b.flags & 1) - (a.flags & 1)) || Math.abs((a.year || 2100) - (last.year || r.year || 2000)) - Math.abs((b.year || 2100) - (last.year || r.year || 2000)) || a.title.localeCompare(b.title)).slice(0, 9);
  const fam = (D.family.get(r.root) || []).filter(x => x !== r.id).map(x => D.rById.get(x)).sort((a, b) => b.tunes - a.tunes).slice(0, 6);
  const famSet = new Set(D.family.get(r.root) || [r.id]);
  const next = compatList(r.id).filter(x => !rset.has(x.r.id) && !famSet.has(x.r.id))
    .map(x => ({ ...x, t: setPick(x.r.id, inSet) })).filter(x => x.t).slice(0, 9);
  const mixMe = riddimMix(r.id);
  $('#s-suggest').innerHTML = `<h2>${L(`Per continuare sul riddim ${esc(r.name)}`, `Stay on the ${esc(r.name)} riddim`)}</h2>
    <p class="sub">${L('Altri brani sullo stesso riddim, per il juggling classico: stesso tempo e stessa tonalità. Prima quelli che hai in libreria, poi i più ascoltati.', 'More tunes on the same riddim, for classic juggling: same tempo, same key. Those in your library first, then the most played.')}</p>
    <ul>${same.map(t => `<li><span><b>${esc(t.title)}</b><br><span class="m">${esc(names(t.artists))} · ${t.year || noYear()}${t.pop ? ' · ' + plur(t.pop, 'ascolto', 'ascolti') : ''}${LIB.byTune.has(t.id) ? ' · <span class="own">file</span>' : ''}</span></span><button type="button" data-sadd="${t.id}" aria-label="${setLabel(false)}: ${esc(t.title)}">+</button></li>`).join('')}</ul>
    ${next.length ? `<h2>${L('Per cambiare riddim senza salti', 'Switch riddim smoothly')}</h2>
    <p class="sub">${compatDesc(r.name, mixMe)}. ${L('Per ciascuno, un brano da cui partire.', 'With a tune to start from for each.')}</p>
    <ul>${next.map(x => `<li><span><b>${esc(x.t.title)}</b><br><span class="m">${esc(names(x.t.artists))} · ${L('su', 'on')} <a href="#riddim-${x.r.id}">${esc(x.r.name)}</a> · <span class="nw">${x.o.bpm ? Math.round(x.o.bpm) + ' BPM' : 'BPM ?'}${x.o.key ? ' · ' + keyShow(x.o) : ''}</span>${LIB.byTune.has(x.t.id) ? ' · <span class="own">file</span>' : ''}</span></span><button type="button" data-sadd="${x.t.id}" aria-label="${setLabel(false)}: ${esc(x.t.title)}">+</button></li>`).join('')}</ul>` : mixMe.bpm || mixMe.keyOk ? '' : `<p class="sub">${L(`Per proporre riddim compatibili serve il BPM del riddim ${esc(r.name)}: scrivilo nella sua scheda.`, `To suggest compatible riddims I need the BPM of the ${esc(r.name)} riddim: type it on its page.`)}</p>`}
    ${fam.length ? `<h2>${L('Versioni della stessa famiglia', 'Versions in the same family')}</h2><div class="fam">${fam.map(f => `<a href="#riddim-${f.id}">${esc(f.name)} <span class="m">${f.year || ''} · ${f.tunes}</span></a>`).join('')}</div>` : ''}`;
}
/* ---------- set automatico (motore in lib/selecta.js) ---------- */
const G = { ...{ by: 'tune', gen: '3', start: 0, n: 15, dir: 'stay', nrg: 'even', run: 'juggle', pv: true, out: [], lock: [], rej: [] }, ...okObj(store.get('gen', {})) };
const MX = { tunes: new Map(), pairs: new Map(), snd: new Map(), gen: new Map(), feel: new Map(), wait: null };
// mixtape reali, suono di ogni incisione e mondo musicale di ogni brano: si caricano all'apertura del pannello; senza il suono non si propone nulla
function mixes() {
  if (!MX.wait) MX.wait = Promise.all([fetchJSON('mix.json', () => {}), fetchJSON('suono.json', () => {}), fetchJSON('mondi.json', () => {}), fetchJSON('generi.json', () => {}), fetchJSON('feel.json', () => {})]).then(([j, s, w, g, f]) => {
    if (f.length === s.length * 7) MX.feel = new Map(s.map((r, i) => [r[0], Selecta.feel(f, i)]));
    if (g.length === D.T.length * 3) MX.gen = new Map(D.T.map((t, i) => [t.id, Selecta.genre(g, i)]));
    const wd = new Map(w.map(r => [r[0], { o: r[1] < 0 ? null : r[1] / 100, w: r.slice(2).map(x => x / 100) }])), none = { o: null, w: null };
    MX.snd = new Map(s.map(r => [r[0], { ...(wd.get(r[0]) || none), bpm: r[1] / 10, y: r[2], v: r.length > 4 ? r.slice(4).map(x => x / 20) : null }]));
    MX.tunes = new Map(j.tunes); MX.pairs = new Map(j.pairs.map(([a, b, n]) => [a + '>' + b, n])); MX.near = new Map((j.near || []).map(([a, b, n]) => [a + '>' + b, n / 100])); }).catch(() => { MX.wait = null; });
  return MX.wait;
}
const gSave = () => store.set('gen', G);
const gOut = () => G.out.map(id => D.tById.get(id)).filter(Boolean);
function gCtx(start) {
  const rs = new Map(), rid = id => {
    if (!rs.has(id)) { const r = D.rById.get(id) || {}, m = riddimMix(id); rs.set(id, { year: r.year, fam: r.root, bpm: m.bpm, key: m.keyOk ? m.key : '' }); }
    return rs.get(id);
  };
  return { start, tunes: D.T, rid, snd: MX.snd, gen: id => MX.gen.get(id) || null, feel: id => MX.feel.get(id) || null, can: canPlay, mx: MX.tunes, pairs: MX.pairs, near: MX.near };
}
// generi di registrazione, nell'ordine di tools/build_genre.py
const GEN = [['ska', 'ska'], ['rocksteady', 'rocksteady'], ['early reggae', 'early reggae'], ['roots', 'roots'], ['rub-a-dub', 'rub-a-dub'], ['digital', 'digital'], ['ragga anni ’90', '’90s ragga'], ['dancehall', 'dancehall'], ['one drop', 'one drop'], ['soca', 'soca']];
const genOf = t => { const k = Selecta.top(MX.gen.get(t.id)); return k < 0 ? '' : L(...GEN[k]); };
// il passaggio tra due brani della proposta, misurato sulle incisioni e non sui riddim
function gStep(a, b) {
  const x = MX.snd.get(a.id), y = MX.snd.get(b.id), same = a.riddim === b.riddim, parts = [];
  if (same) parts.push(L('stesso riddim', 'same riddim'));
  let cls = 'ok';
  if (x && y) {
    const g = Selecta.felt(y.bpm) / Selecta.felt(x.bpm) - 1, p = Math.round(g * 100), d = Selecta.far(x.v, y.v), k = Selecta.kin(x.w, y.w);
    if (!same || p) parts.push(p ? `${p > 0 ? '+' : '−'}${Math.abs(p)}% BPM` : L('stesso BPM', 'same BPM'));
    if (Math.abs(g) > 0.08) cls = 'bad'; else if (Math.abs(g) > 0.045) cls = 'warn';
    const rec = Selecta.cut(MX.gen.get(a.id), MX.gen.get(b.id)), ga = genOf(a), gb = genOf(b);
    if (rec !== null && rec > 0.3 && ga !== gb) { parts.push(L(`da ${ga} a ${gb}`, `${ga} to ${gb}`)); if (cls === 'ok') cls = 'warn'; } else if (k !== null && k < 0.5) { parts.push(ga && ga === gb ? L('cambia stile', 'style shift') : L('cambia genere', 'genre shift')); if (cls === 'ok') cls = 'warn'; }
    if (d !== null && d > 1.2) { parts.push(L('suono diverso', 'different sound')); if (cls === 'ok') cls = 'warn'; }
    // tonalità ed energia di questa incisione: si segnalano solo i passaggi che si sentono
    const p1 = MX.feel.get(a.id), p2 = MX.feel.get(b.id), cl = same ? null : Selecta.clash(p1, p2);
    if (cl !== null && cl > 0.7) { parts.push(L('tonalità lontane', 'distant keys')); if (cls === 'ok') cls = 'warn'; } else if (cl !== null && cl < 0.3) parts.push(L('tonalità legate', 'keys match'));
    if (p1 && p2 && Math.abs(p2.e - p1.e) > 1.7) { parts.push(p2.e > p1.e ? L('energia su', 'energy up') : L('energia giù', 'energy down')); if (cls === 'ok') cls = 'warn'; }
  } else { parts.push(L('BPM non noto', 'BPM unknown')); cls = 'unk'; }
  if (a.year && b.year && Math.abs(a.year - b.year) > 8) parts.push(L(`${Math.abs(a.year - b.year)} anni di distanza`, `${Math.abs(a.year - b.year)} years apart`));
  return { cls, txt: parts.join(' · ') };
}
const genName = g => L(...(GEN[+g] || ['', '']));
function gOpen(on) {
  $('#g-box').hidden = !on; $('#g-lead').hidden = on;
  $('#g-open').setAttribute('aria-expanded', String(on));
}
async function gMake(fresh) {
  const hits = G.by === 'genre', start = hits ? null : D.tById.get(G.start), dir = hits ? 'genre' : G.dir;
  if (!hits && !start) { toast(L('Prima scegli il brano di partenza.', 'Choose a starting tune first.')); $('#g-q').focus(); return; }
  await mixes();
  if (!MX.snd.size) { toast(L('I dati dei set non si sono caricati. Controlla la connessione e riprova.', 'The set data did not load. Check your connection and try again.')); return; }
  const fixed = fresh ? [] : gOut().map((t, i) => [i, t]).filter(([i, t]) => (i || hits) && i < G.n && (G.lock.includes(t.id) || (!i && G.lock.length)));
  if (fresh) G.rej = [];
  const ctx = gCtx(start);
  // la ricerca occupa il telefono per qualche secondo: prima si mostra che è partita
  const go = $('#g-go'), again = $('#g-again'), was = go.textContent;
  go.textContent = L('Preparo la scaletta…', 'Building the set…'); go.disabled = true; if (again) again.disabled = true;
  await new Promise(ok => setTimeout(ok, 40));
  try { G.out = Selecta.build(ctx, { n: G.n, dir, gen: +G.gen, nrg: G.nrg, run: G.run, pv: G.pv, fixed: new Map(fixed), avoid: new Set(G.rej) }).map(t => t.id); } finally { go.textContent = was; go.disabled = false; if (again) again.disabled = false; }
  GB.gen.clear(); if (G.out.length) GB.gen.add(D.tById.get(G.out[0]).riddim);
  G.lock = fixed.filter(([i]) => i).map(([, t]) => t.id);
  G.made = { n: G.n, pv: G.pv, dir, gen: G.gen, nrg: G.nrg, run: G.run, blind: !hits && !MX.snd.has(start.id) };
  if (!G.out.length) toast(L('Di questo genere non trovo brani adatti.', 'I found no suitable tunes for this genre.'));
  gSave(); renderGen();
  scrollToEl($('#g-res'), !matchMedia('(prefers-reduced-motion:reduce)').matches);
}
function gSwap(i) {
  const list = gOut(), t = Selecta.swap(gCtx(list[0]), { pv: G.pv, dir: (G.made || G).dir, gen: +(G.made || G).gen, nrg: (G.made || G).dir === 'night' ? 'wave' : (G.made || G).nrg, avoid: new Set(G.rej) }, list, i);
  if (!t) { toast(G.pv ? L('Non trovo altri brani adatti da ascoltare: togli la spunta «Solo brani che posso ascoltare».', 'No other suitable tunes to listen to: untick “Only tunes I can listen to”.') : L('Non trovo altri brani adatti qui.', 'No other suitable tunes here.')); return false; }
  G.rej.push(list[i].id); G.out[i] = t.id;
  gSave(); renderGen();
  return true;
}
// energia di un brano da 1 a 10, con una barretta; «~» se è stimata e non misurata
function nrg(t) {
  const f = MX.feel.get(t.id);
  if (!f) return '';
  const e = Math.round(f.e);
  return `<span class="nrg-l">${L('energia', 'energy')} ${f.own ? '' : '~'}${e} <i class="nrg" style="--e:${e * 10}%" aria-hidden="true"></i></span>`;
}
function renderGen() {
  const st = D.tById.get(G.start);
  $$('#g-form [data-g]').forEach(g => $$('.chip', g).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(G[g.dataset.g])))));
  $('#g-pv').checked = G.pv;
  const rn = Selecta.riddims(G.n), r0 = Math.round(rn * 0.8), r1 = Math.round(rn * 1.4), hr = m => { const h = Math.round(G.n * m / 30) / 2; return h.toLocaleString(loc()); }, mins = m => Math.round(G.n * m / 5) * 5;
  $('#g-est').textContent = (G.run === 'one' ? L('Un riddim diverso per ogni brano', 'A different riddim for every tune') : G.by === 'genre' ? L('Più brani sui riddim che hanno più successi', 'Several tunes on the riddims with the most hits') : L(`Circa ${r0}–${r1} riddim`, `Around ${r0}–${r1} riddims`)) + '. ' +
    (G.n >= 50 ? L(`Da ${hr(1.5)} a ${hr(3)} ore, se ogni brano suona da 1 minuto e mezzo a 3.`, `${hr(1.5)} to ${hr(3)} hours, playing each tune for 1½ to 3 minutes.`) : L(`Da ${mins(1.5)} a ${mins(3)} minuti, se ogni brano suona da 1 minuto e mezzo a 3.`, `${mins(1.5)} to ${mins(3)} minutes, playing each tune for 1½ to 3.`));
  const hit = G.by === 'genre'; $('#g-gen').hidden = !hit; $('#g-tune').hidden = $('#g-dir').hidden = hit;
  const nt = !hit && G.dir === 'night'; $('#g-nrg-n').hidden = !nt; $$('#g-form [data-g="nrg"] .chip').forEach(b => { b.disabled = nt; if (nt) b.setAttribute('aria-pressed', 'false'); });
  $('#g-from').hidden = !st;
  $('#g-from').innerHTML = st ? `${L('Si parte da', 'Starting from')} <b>${esc(st.title)}</b> · ${esc(names(st.artists))}${st.year ? ' · ' + st.year : ''}` : '';
  const ts = gOut(), box = $('#g-res');
  if (!ts.length) { box.innerHTML = ''; return; }
  const made = G.made || {}, hits = made.dir === 'genre', nr = new Set(ts.map(t => t.riddim)).size, alike = made.dir === 'same', few = ts.length < (made.n || 0) && !made.cut;
  const es = ts.map(t => (MX.feel.get(t.id) || {}).e).filter(Boolean), tail = es.slice(-3), flat = made.nrg === 'rise' && es.length > 5 && tail.reduce((a, b) => a + b, 0) / tail.length - es[0] < 1;
  const bs = ts.map(t => MX.snd.get(t.id)).filter(Boolean).map(x => Math.round(Selecta.felt(x.bpm))), lo = Math.min(...bs), hi = Math.max(...bs), gn = genOf(ts[0]);
  const thin = ts.length > GB.LONG && made.run === 'juggle' && made.dir !== 'night' && !hits && !few && nr > 1.6 * Selecta.riddims(ts.length);
  box.innerHTML = `<h2>${hits ? L(`I classici: ${esc(genName(made.gen))}`, `Classics: ${esc(genName(made.gen))}`) : L('La proposta', 'The suggestion')}</h2>
    <p class="sub">${plur(ts.length, 'brano', 'brani')} ${L('su', 'on')} ${plur(nr, 'riddim', 'riddim')}. ${L('«Tieni» blocca un brano quando rifai la proposta, «Cambia» ne cerca un altro per quel posto.', '“Keep” holds a tune when you ask for another suggestion, “Change” finds another one for that spot.')}</p>
    ${alike && gn && bs.length ? `<p class="g-line">${L('Genere', 'Genre')}: <b>${esc(gn)}</b> · ${lo === hi ? lo : `${lo}–${hi}`} BPM</p>` : ''}
    ${curve(ts)}
    ${alike && !gn ? `<p class="g-warn">${L('Del brano di partenza non conosco l’anno, quindi non posso garantire lo stesso genere.', 'I do not know the year of the starting tune, so I cannot guarantee the same genre.')}</p>` : ''}
    ${few && alike ? `<p class="g-warn">${L(`Con questo genere e questo tempo ho trovato solo ${plur(ts.length, 'brano', 'brani')} su ${made.n}. Per averne di più scegli «Resta in zona»${made.pv ? ' o togli la spunta «Solo brani che posso ascoltare»' : ''}.`, `With this genre and tempo I only found ${ts.length} of ${made.n} tunes. For more, choose “Same vibe”${made.pv ? ' or untick “Only tunes I can listen to”' : ''}.`)}</p>` : few ? `<p class="g-warn">${L(`Ho trovato solo ${plur(ts.length, 'brano adatto', 'brani adatti')} su ${made.n}.`, `I only found ${ts.length} suitable tunes out of ${made.n}.`)} ${made.pv ? L('Togli la spunta «Solo brani che posso ascoltare» per avere più scelta.', 'Untick “Only tunes I can listen to” for a wider choice.') : ''}</p>` : ''}
    ${thin ? `<p class="g-warn">${L('Serie corte: di questo genere l’archivio ha poche versioni ascoltabili per ogni riddim. Con «Come una serata» le serie si allungano, perché il set passa anche dai generi successivi.', 'Short runs: for this genre the archive has few playable versions of each riddim. “Like a night out” gives longer runs, because the set moves on through later genres too.')}</p>` : ''}
    ${flat ? `<p class="g-warn">${hits ? L('L’energia sale poco: i brani più famosi di questo genere hanno quasi tutti la stessa carica.', 'The energy only rises a little: the best-known tunes of this genre are nearly all equally energetic.') : L('L’energia sale poco: il brano di partenza è già tra i più carichi del suo genere. Per un crescendo più lungo parti da un brano più tranquillo.', 'The energy only rises a little: the starting tune is already among the most energetic of its genre. For a longer build-up, start from a calmer tune.')}</p>` : ''}
    ${made.blind ? `<p class="g-warn">${L('Del brano di partenza non conosco il tempo misurato: uso quello del suo riddim, quindi il primo passaggio è meno sicuro.', 'I have no measured tempo for the starting tune, so I use its riddim’s: the first switch is less certain.')}</p>` : ''}
    <div class="set-actions"><button type="button" id="g-play">${icon('play')} ${L('Ascolta la proposta', 'Play the suggestion')}</button><button type="button" id="g-again" class="ghost">${L('Proponine un altro', 'Suggest another')}</button><button type="button" id="g-save">${L('Salva come nuovo set', 'Save as a new set')}</button></div>
    ${allBtn(ts, 'gen')}${setRows(ts, ts.map((t, i) => {
    const r = D.rById.get(t.riddim) || {}, mix = riddimMix(t.riddim), p = ts[i - 1], tr = p ? gStep(p, t) : null, sd = MX.snd.get(t.id), bpm = sd ? Selecta.felt(sd.bpm) : 0, keep = G.lock.includes(t.id);
    const seen = p && p.riddim !== t.riddim ? MX.pairs.get(p.riddim + '>' + t.riddim) : 0, mx = MX.tunes.get(t.id) || 0, can = canPlay(t);
    const hop = p && p.riddim !== t.riddim, voice = hop && t.artists.some(a => p.artists.includes(a)), near = hop && !seen && MX.near && MX.near.get(p.riddim < t.riddim ? p.riddim + '>' + t.riddim : t.riddim + '>' + p.riddim);
    const note = [voice ? L('stesso artista, fa da ponte', 'same artist, bridges the riddims') : '', near ? L('riddim già suonati insieme nei mixtape', 'riddims played together on mixtapes') : '', seen ? L(`passaggio usato in ${plur(seen, 'mixtape', 'mixtape')}`, `this switch is used on ${plur(seen, 'mixtape', 'mixtapes')}`) : '', mx > 1 ? L(`brano in ${mx} mixtape`, `tune on ${mx} mixtapes`) : '', can === 0 ? L('nessuna anteprima', 'no preview') : can < 0 ? L('anteprima da controllare', 'preview not checked yet') : ''].filter(Boolean).join(' · ');
    const same = (p && p.riddim === t.riddim) || (ts[i + 1] && ts[i + 1].riddim === t.riddim), fl = MX.feel.get(t.id), key = fl && fl.key ? fl.key + (fl.sure < 0.6 ? '?' : '') : mix.keyOk && mix.key ? esc(mix.key) : '';
    return `<li data-i="${i}" class="${same ? 'same' : ''}${keep ? ' keep' : ''}${p && p.riddim !== t.riddim ? ' nr' : ''}"><div>${tr ? `<span class="tr ${tr.cls}">${esc(tr.txt)}</span><br>` : ''}<b><a class="tt-l" href="#brano-${t.id}">${esc(t.title)}</a></b> <span class="m">· ${esc(names(t.artists)) || unkArtist()} · ${t.year || noYear()}</span><br>
      <span class="m">${dot(r.style)} <a href="#riddim-${r.id}">${esc(r.name || '')}</a>${bpm ? ' · ' + Math.round(bpm) + ' BPM' : ''}${key ? ' · ' + key : ''}${nrg(t)}</span>${note ? `${MX.feel.has(t.id) ? '' : '<br>'}<span class="m g-note">${note}</span>` : ''}</div>
      <div class="ctl"><button type="button" data-gp="${i}" aria-label="${L('Ascolta', 'Play')} ${esc(t.title)}"${can === 0 ? ' disabled' : ''}>${icon('play')}</button>${i ? `<button type="button" data-gk="${i}" aria-pressed="${keep}" aria-label="${L('Tieni', 'Keep')}: ${esc(t.title)}">${keep ? '✓ ' : ''}${L('Tieni', 'Keep')}</button><button type="button" data-gc="${i}" aria-label="${L('Cambia', 'Change')}: ${esc(t.title)}">${L('Cambia', 'Change')}</button><button type="button" data-gx="${i}" aria-label="${L('Togli', 'Remove')}: ${esc(t.title)}">×</button>` : `<span class="m">${hits ? L('apertura', 'opener') : L('partenza', 'start')}</span>`}</div></li>`;
  }), 'gen', ' gl')}`;
  warmSoon(G.out); // le anteprime della proposta: gli indirizzi si chiedono tutti insieme, prima che servano
}
function gStart(id) {
  G.by = 'tune'; G.start = id; G.out = []; G.lock = []; G.rej = [];
  $('#g-q').value = ''; $('#g-sug').hidden = true;
  gSave(); renderGen();
}
function gSearch() {
  const ws = norm($('#g-q').value).split(' ').filter(Boolean), ul = $('#g-sug');
  if (ws.join('').length < 2) { ul.hidden = true; return; }
  const hit = [];
  for (const t of D.T) { if (t.flags & 2) continue; const s = norm(t.title) + ' ' + t.an; if (ws.every(w => s.includes(w))) hit.push([(t.pop || 0) + (t.flags & 1 ? 50 : 0) + (norm(t.title) === ws.join(' ') ? 1e6 : 0), t]); }
  ul.innerHTML = hit.sort((a, b) => b[0] - a[0]).slice(0, 8).map(([, t]) => `<li><button type="button" class="ghost" data-gs="${t.id}"><b>${esc(t.title)}</b> <span class="m">${esc(names(t.artists)) || unkArtist()} · ${t.year || noYear()} · ${esc((D.rById.get(t.riddim) || {}).name || '')}</span></button></li>`).join('') || `<li class="m">${L('Nessun brano trovato.', 'No tunes found.')}</li>`;
  ul.hidden = false;
}
function setupGen() {
  $('#g-open').addEventListener('click', () => { const on = $('#g-box').hidden; gOpen(on); if (on) { renderGen(); mixes().then(renderGen); } });
  let deb;
  $('#g-q').addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(gSearch, 200); });
  $('#g-sug').addEventListener('click', e => { const b = e.target.closest('[data-gs]'); if (b) { gStart(+b.dataset.gs); $('#g-go').focus({ preventScroll: true }); } });
  $('#g-form').addEventListener('click', e => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const k = b.parentNode.dataset.g;
    G[k] = k === 'n' ? +b.dataset.v : b.dataset.v;
    if ((k === 'by' || k === 'gen') && G.made && (G.by !== (G.made.dir === 'genre' ? 'genre' : 'tune') || (G.by === 'genre' && G.gen !== G.made.gen))) { G.out = []; G.lock = []; G.rej = []; } // altro genere, altra proposta
    gSave(); renderGen();
  });
  $('#g-pv').addEventListener('change', e => { G.pv = e.target.checked; gSave(); });
  $('#g-form').addEventListener('submit', e => {
    e.preventDefault();
    const first = $('#g-sug [data-gs]');
    if (G.by === 'tune' && !$('#g-sug').hidden && first && $('#g-q').value.trim()) { gStart(+first.dataset.gs); return; } // Invio nella ricerca: sceglie il primo
    gMake(!G.lock.length);
  });
  $('#g-res').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const focus = (k, i) => { const x = $(`#g-res [data-${k}="${i}"]`); if (x) x.focus({ preventScroll: true }); };
    if (b.id === 'g-play') { P.q = G.out.slice(); P.miss = 0; playAt(0); }
    else if (b.id === 'g-again') gMake(!G.lock.length);
    else if (b.id === 'g-save') {
      const st = D.tById.get(G.out[0]), id = 's' + Date.now();
      U.sets.list.push({ id, name: (G.made || {}).dir === 'genre' ? L('Classici ', 'Classics: ') + genName(G.made.gen) : L('Da ', 'From ') + st.title, items: G.out.slice() }); U.sets.cur = id;
      saveUser(); G.out = []; G.lock = []; G.rej = []; gSave(); renderGen(); gOpen(false); renderSet();
      toast(L(`Salvato: ${quot(esc(curSet().name))}. Con «Rinomina» gli dai il nome che vuoi; più sotto lo porti su Spotify o Apple Music.`, `Saved: ${quot(esc(curSet().name))}. Use “Rename” to give it your own name; further down you can take it to Spotify or Apple Music.`), 6000);
      scrollToEl($('.set-head'), false);
    } else if (b.dataset.gp) { P.q = G.out.slice(); P.miss = 0; playAt(+b.dataset.gp); }
    else if (b.dataset.gk) { const i = +b.dataset.gk, id = G.out[i]; G.lock = G.lock.includes(id) ? G.lock.filter(x => x !== id) : [...G.lock, id]; gSave(); renderGen(); focus('gk', i); }
    else if (b.dataset.gc) { const i = +b.dataset.gc; G.lock = G.lock.filter(x => x !== G.out[i]); if (gSwap(i)) focus('gc', i); }
    else if (b.dataset.gx) { const i = +b.dataset.gx; G.rej.push(G.out[i]); G.lock = G.lock.filter(x => x !== G.out[i]); G.out.splice(i, 1); if (G.made) G.made.cut = true; gSave(); renderGen(); focus('gx', Math.min(i, G.out.length - 1)); }
  });
}
function setText() {
  const s = curSet();
  return s.items.map((id, i) => {
    const t = D.tById.get(id);
    if (!t) return '';
    const r = D.rById.get(t.riddim) || {};
    const m = riddimMix(t.riddim);
    return `${i + 1}. ${names(t.artists) || unkArtist()} – ${t.title} (${t.year || noYear()}) · ${r.name || '?'} riddim${m.bpm ? ' · ' + Math.round(m.bpm) + ' BPM' : ''}${m.key ? ' · ' + m.key + (m.keyOk ? '' : L(' (da verificare)', ' (to be checked)')) : ''}`;
  }).filter(Boolean).join('\n');
}
// elenco per i servizi che creano le playlist: «Artista - Titolo», senza i numeri che nell'archivio distinguono gli omonimi
const plain = s => String(s || '').replace(/\s*\(\d+\)\s*$/, '').trim();
const setTunes = () => curSet().items.map(id => D.tById.get(id)).filter(Boolean);
const importText = ts => ts.map(t => `${t.artists.map(a => plain((D.P.get(a) || {}).name)).filter(Boolean).join(', ')} - ${plain(t.title)}`).join('\n');
function importCSV(ts) {
  const q = v => { const x = String(v ?? ''); return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  return [['Title', 'Artist', 'Riddim', 'Year', 'BPM', 'Key', 'Energy', 'Apple Music'], ...ts.map(t => {
    const sd = MX.snd.get(t.id), f = MX.feel.get(t.id), m = riddimMix(t.riddim), bpm = sd ? Selecta.felt(sd.bpm) : m.bpm;
    return [plain(t.title), t.artists.map(a => plain((D.P.get(a) || {}).name)).filter(Boolean).join(', '), (D.rById.get(t.riddim) || {}).name, t.year || '', bpm ? Math.round(bpm) : '', f && f.key || (m.keyOk ? m.key : ''), f ? Math.round(f.e) : '', storeUrl(t)];
  })].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
}
const fileName = s => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'set';
async function exportCSV() {
  const ts = setTunes();
  if (!ts.length) { toast(L('Il set è vuoto.', 'The set is empty.')); return; }
  await mixes();
  const name = fileName(curSet().name) + '.csv', text = '\ufeff' + importCSV(ts);
  if (navigator.canShare && matchMedia('(pointer:coarse)').matches) { // sul telefono: foglio di condivisione, per salvarlo in File o mandarlo a un'altra app
    try { const f = new File([text], name, { type: 'text/csv' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  if (!(await saveFile(name, text, 'text/csv'))) copyText(text, L('Non posso salvare il file da qui: il contenuto è negli appunti.', 'I cannot save the file from here: its contents are in the clipboard.'));
}
function m3u(tids, title) {
  const root = String(store.get('root', '') || '').trim().replace(/^["']|["']$/g, '').replace(/^file:\/\/(localhost)?/, '').replace(/\\/g, '/').replace(/\/+$/, '');
  const lines = ['#EXTM3U', '#PLAYLIST:' + title];
  let n = 0;
  for (const id of tids) {
    const e = LIB.byTune.get(id);
    const t = D.tById.get(id);
    if (!e || !t) continue;
    lines.push(`#EXTINF:-1,${names(t.artists)} - ${t.title}`, e.a || (root ? root + '/' + e.p : e.p));
    n++;
  }
  return { text: lines.join('\n') + '\n', n };
}
async function exportM3U(tids, title) {
  const { text, n } = m3u(tids, title);
  if (!n) { toast(L('Nessuno di questi brani è nella tua libreria: collega la cartella musica dalla pagina Libreria.', 'None of these tunes is in your library: connect your music folder on the Library page.')); return; }
  const skipped = tids.length - n;
  const notes = [skipped ? L(`nella playlist ${plur(n, 'brano', 'brani')} su ${tids.length}: ${skipped === 1 ? 'manca il file di 1 brano' : `mancano i file di ${skipped} brani`}`, `${n} of ${tids.length} tunes are in the playlist: ${skipped === 1 ? 'the file of 1 tune is missing' : `the files of ${skipped} tunes are missing`}`) : '',
    !store.get('root', '') && ![...LIB.byTune.values()].some(e => e.a) ? L('indica in Libreria il percorso della cartella sul disco, così il software DJ trova i file', 'enter the folder path on the Library page so your DJ software can find the files') : ''].filter(Boolean);
  if (notes.length) { toast(notes.map(x => x[0].toUpperCase() + x.slice(1) + '.').join(' '), 7000); }
  const ok = await saveFile((title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'set') + '.m3u8', text, 'application/octet-stream');
  if (!ok) copyText(text, L('Non posso salvare il file da qui: la playlist è negli appunti, incollala in un file .m3u8.', 'I cannot save the file from here: the playlist is in the clipboard, paste it into an .m3u8 file.'));
}

/* ---------- libreria ---------- */
const STOP = new Set(['and', 'the', 'feat', 'ft', 'featuring', 'vs', 'x', 'with', 'presents']);
const words = s => new Set(norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w)));
const titleKey = s => norm(String(s || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\b(feat|ft|featuring)\b.*$/i, ''));
const VERSION_RE = /\b(dub|dubwise|version|instrumental|riddim|rhythm|remix|refix|acapella|a cappella|live)\b/;
// «sun» è nel nome «sun is shining» ma non in «sunshine»
const wordIn = (a, b) => !!a && (' ' + b + ' ').includes(' ' + a + ' ');
let TI = null;
function titleIndex() {
  if (TI) return TI;
  TI = new Map();
  for (const t of D.T) {
    const k = titleKey(t.title);
    if (!k) continue;
    if (!TI.has(k)) TI.set(k, []);
    TI.get(k).push(t.i);
  }
  return TI;
}
function matchTrack(artist, title, hint) {
  const cands = titleIndex().get(titleKey(title));
  if (!cands) return null;
  const fa = words(artist);
  let best = null, bs = 0;
  for (const i of cands) {
    const t = D.T[i];
    const ta = words(t.an);
    let inter = 0;
    for (const w of ta) if (fa.has(w)) inter++;
    // artista: tutte le parole del nome più corto devono esserci («Sizzla» in «Sizzla Kalonji»);
    // altrimenti conta la sovrapposizione sul totale, così «Junior Reid» non diventa «Junior Kelly»
    const lo = Math.min(ta.size, fa.size);
    let sc = !lo ? 0 : inter === lo ? 1 : inter / (ta.size + fa.size - inter);
    if (hint) {
      const r = D.rById.get(t.riddim);
      if (r && r.nn.length >= 3 && (r.nn === hint || wordIn(hint, r.n) || wordIn(r.nn, hint))) sc += 0.6;
    }
    // stesso titolo completo (anche ciò che sta tra parentesi): vince sull'omonimo
    const ft = norm(title), tt = norm(t.title);
    if (ft === tt) sc += 0.15;
    // una versione dub o strumentale non va abbinata all'originale cantato, e viceversa
    if (VERSION_RE.test(ft.replace(/\b(riddim|rhythm)\b.*$/, '')) !== VERSION_RE.test(tt.replace(/\b(riddim|rhythm)\b.*$/, ''))) sc -= 0.4;
    if (sc > bs) { bs = sc; best = t; }
  }
  if (!fa.size && cands.length === 1 && bs >= 0.6) return best;
  return bs >= 0.5 ? best : null;
}
function riddimHint(path, album) {
  const parts = [album || '', ...path.split('/')];
  for (const p of parts) {
    const m = String(p).match(/(.+?)\s+(riddim|rhythm)\b/i);
    if (m) return norm(m[1].replace(/^.*[\(\[]/, ''));
  }
  return '';
}
// artista e titolo dal nome del file, in più letture possibili: «01 - Artista - Titolo», «Artista - Titolo», «01 Titolo»
function parseNames(path) {
  const raw = path.split('/').pop().replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const out = [];
  const add = (artist, title) => { title = (title || '').trim(); if (title && !out.some(o => o.artist === artist && o.title === title)) out.push({ artist: (artist || '').trim(), title }); };
  for (const base of [raw.replace(/^\s*\d{1,3}\s*[-._)]\s*/, ''), raw.replace(/^\s*\d{1,3}\s+(?=\D)/, ''), raw]) {
    const parts = base.split(/\s+[-–—]\s+/);
    if (parts.length >= 3) { add(parts[0], parts[1]); add(parts[0], parts.slice(1).join(' - ')); add(parts[1], parts[2]); }
    else if (parts.length === 2) add(parts[0], parts[1]);
    add('', base);
  }
  return out;
}
function parseName(path) { return parseNames(path)[0] || { artist: '', title: '' }; }
function recomputeOwn() {
  LIB.ownByRiddim = new Map();
  for (const tid of LIB.byTune.keys()) {
    const t = D.tById.get(tid);
    if (t) LIB.ownByRiddim.set(t.riddim, (LIB.ownByRiddim.get(t.riddim) || 0) + 1);
  }
}
async function saveLib() {
  await idb.set('lib', { entries: [...LIB.byTune.entries()], unmatched: LIB.unmatched.slice(0, 2000), rbUnmatched: LIB.rbUnmatched.slice(0, 2000), scanned: LIB.scanned, total: LIB.total, rbTotal: LIB.rbTotal });
}
async function loadLib() {
  const v = await idb.get('lib');
  if (v && v.entries) { LIB.byTune = new Map(v.entries); LIB.unmatched = v.unmatched || []; LIB.rbUnmatched = v.rbUnmatched || []; LIB.scanned = v.scanned || ''; LIB.total = v.total || 0; LIB.rbTotal = v.rbTotal || 0; }
  const d = await idb.get('dir');
  if (d) LIB.dir = d;
  recomputeOwn();
}
const noAudio = () => L('In questa cartella non ci sono file audio: la libreria resta com\'era.', 'There are no audio files in this folder: your library stays as it was.');
const when = v => typeof v === 'number' ? new Date(v).toLocaleString(loc(), { dateStyle: 'long', timeStyle: 'short' }) : v;
async function scanFiles(items) { // items: [{path, getFile}]
  const st = $('#l-status'), bw = $('#l-barwrap'), bar = $('#l-bar');
  if (!items.length) {
    st.textContent = noAudio();
    return;
  }
  bw.hidden = false;
  // quello che arriva da rekordbox (percorso assoluto, BPM, tonalità) sopravvive a una nuova scansione
  const keep = new Map([...LIB.byTune.entries()].filter(([, e]) => e.a).map(([id, e]) => [id, { p: e.a.split('/').pop(), a: e.a, b: e.rb || e.b, k: e.rk || e.k, rb: e.rb, rk: e.rk, s: 'rb' }]));
  const unmatched = [], found = new Set();
  let done = 0;
  for (const it of items) {
    let file;
    try { file = await it.getFile(); } catch (e) { done++; unmatched.push(it.path); continue; }
    const tags = (await window.readAudioTags(file)) || {};
    const fns = parseNames(it.path);
    const hint = riddimHint(it.path, tags.album);
    let t = null;
    if (tags.title) t = matchTrack(tags.artist || (fns[0] || {}).artist || '', tags.title, hint);
    for (const fn of fns) { if (t) break; t = matchTrack(fn.artist, fn.title, hint); }
    if (t) {
      const o = keep.get(t.id) || {};
      // due file per lo stesso brano: si tiene quello con BPM e tonalità
      if (found.has(t.id) && parseBpm(o.b) && !parseBpm(tags.bpm)) { done++; continue; }
      const bpm = parseBpm(tags.bpm) ? tags.bpm : '';
      const was = LIB.byTune.get(t.id), mx = was && was.mx && was.p === it.path ? was : null; // già misurato in una scansione precedente
      keep.set(t.id, { p: it.path, a: o.a, rb: o.rb, rk: o.rk, b: bpm || o.rb || (mx ? mx.b : ''), k: tags.key || o.rk || (mx ? mx.k : ''), mx: mx ? 1 : undefined, s: 'dir' });
      found.add(t.id);
    } else unmatched.push(it.path);
    done++;
    if (done % 25 === 0 || done === items.length) {
      bar.style.width = (done / items.length * 100).toFixed(1) + '%';
      st.textContent = L(`Analizzo i file… ${fmt(done)} di ${fmt(items.length)} · riconosciuti ${fmt(found.size)}`, `Reading the files… ${fmt(done)} of ${fmt(items.length)} · ${fmt(found.size)} recognised`);
      await new Promise(r => setTimeout(r, 0));
    }
  }
  LIB.byTune = keep; LIB.unmatched = unmatched; LIB.total = items.length;
  LIB.scanned = Date.now();
  recomputeOwn();
  await saveLib();
  bw.hidden = true;
  st.textContent = `${L('Fatto', 'Done')}: ${plur(found.size, 'brano riconosciuto', 'brani riconosciuti')} ${L('su', 'out of')} ${plur(items.length, 'file audio', 'file audio')}.`;
  renderLibrary(); renderList(true);
}
async function* walkDir(dir, prefix) {
  for await (const [name, h] of dir.entries()) {
    if (name.startsWith('.')) continue;
    if (h.kind === 'directory') { try { yield* walkDir(h, prefix + name + '/'); } catch (e) { /* sottocartella illeggibile: si salta */ } }
    else if (AUDIO_RE.test(name)) yield { path: prefix + name, getFile: () => h.getFile() };
  }
}
async function ensurePerm(h) {
  try {
    if ((await h.queryPermission({ mode: 'read' })) === 'granted') return true;
    return (await h.requestPermission({ mode: 'read' })) === 'granted';
  } catch (e) { return false; }
}
// una sola analisi alla volta: due scansioni insieme, o rekordbox durante una scansione, si cancellerebbero a vicenda
let LIB_BUSY = false;
async function libTask(fn) {
  if (LIB_BUSY) { toast(L('Aspetta: sto ancora analizzando la libreria.', 'Hold on: I am still reading your library.')); return; }
  LIB_BUSY = true;
  $$('#v-libreria .lib-actions button, #v-libreria .lib-actions input').forEach(b => { b.disabled = true; });
  try { await fn(); }
  catch (e) { $('#l-status').textContent = L('Qualcosa è andato storto durante l\'analisi (', 'Something went wrong while reading (') + (e && e.message || e) + L('). La libreria resta com\'era: riprova.', '). Your library stays as it was: try again.'); $('#l-barwrap').hidden = true; }
  finally { LIB_BUSY = false; $$('#v-libreria .lib-actions button, #v-libreria .lib-actions input').forEach(b => { b.disabled = false; }); }
}
async function pickDir() {
  if (LIB_BUSY) return;
  if (!window.showDirectoryPicker) { $('#l-dir2').click(); return; }
  let h;
  try { h = await window.showDirectoryPicker({ id: 'riddimario-music', mode: 'read' }); }
  catch (e) { if (e && e.name !== 'AbortError') $('#l-dir2').click(); return; } // bloccato (es. pagina in un riquadro): metodo alternativo
  await libTask(async () => {
    $('#l-status').textContent = L('Elenco i file della cartella…', 'Listing the files in the folder…');
    const items = [];
    for await (const it of walkDir(h, '')) items.push(it);
    if (!items.length) { $('#l-status').textContent = noAudio(); return; }
    LIB.dir = h; LIB.files.clear();
    await idb.set('dir', h);
    await scanFiles(items);
  });
}
async function pickDirFallback(fileList) {
  await libTask(async () => {
    const items = [], files = new Map();
    for (const f of fileList) {
      const full = f.webkitRelativePath || f.name;
      if (!AUDIO_RE.test(f.name) || full.split('/').some(seg => seg.startsWith('.'))) continue;
      const rel = full.split('/').slice(1).join('/') || f.name;
      files.set(rel, f);
      items.push({ path: rel, getFile: async () => f });
    }
    if (!items.length) { $('#l-status').textContent = noAudio(); return; }
    LIB.files = files; LIB.dir = null; await idb.del('dir');
    await scanFiles(items);
  });
}
async function importRekordbox(file) { await libTask(() => importRekordboxNow(file)); }
async function importRekordboxNow(file) {
  const st = $('#l-status');
  st.textContent = L('Leggo la collezione di rekordbox…', 'Reading the rekordbox collection…');
  const doc = new DOMParser().parseFromString(await file.text(), 'application/xml');
  const tracks = [...doc.querySelectorAll('COLLECTION > TRACK')];
  if (!tracks.length) { st.textContent = L('Il file non sembra un XML di rekordbox (File › Esporta collezione in formato xml).', 'This does not look like a rekordbox XML file (File › Export Collection in xml format).'); return; }
  let matched = 0;
  const miss = [];
  // una nuova collezione sostituisce quella vecchia: via i brani che venivano solo da rekordbox
  for (const [id, e] of [...LIB.byTune.entries()]) {
    if (e.s === 'rb') LIB.byTune.delete(id);
    else if (e.a) LIB.byTune.set(id, { ...e, a: '', rb: '', rk: '' });
  }
  for (const el of tracks) {
    const loc = el.getAttribute('Location') || '';
    let abs = '';
    const bare = loc.replace(/^file:\/\/localhost/, '').replace(/^file:\/\//, '');
    try { abs = decodeURIComponent(bare); } catch (e) { abs = bare.replace(/%20/g, ' '); } // un «%» vero nel nome del file
    if (/^\/[A-Za-z]:\//.test(abs)) abs = abs.slice(1);
    const artist = el.getAttribute('Artist') || '', title = el.getAttribute('Name') || '';
    const t = matchTrack(artist, title, riddimHint(abs, el.getAttribute('Album') || ''));
    if (!t) { miss.push([artist, title].filter(Boolean).join(' – ') || abs); continue; }
    const prev = LIB.byTune.get(t.id) || {};
    const rb0 = el.getAttribute('AverageBpm') || '', rb = parseBpm(rb0) ? rb0 : '', rk = el.getAttribute('Tonality') || '';
    LIB.byTune.set(t.id, { p: prev.p || abs.split('/').pop(), a: abs, rb, rk, b: prev.s === 'dir' && prev.b ? prev.b : rb || prev.b || '', k: prev.s === 'dir' && prev.k ? prev.k : rk || prev.k || '', s: prev.s || 'rb' });
    matched++;
  }
  LIB.rbTotal = tracks.length; LIB.rbUnmatched = miss;
  LIB.scanned = Date.now();
  recomputeOwn(); await saveLib();
  st.textContent = `${L('Collezione rekordbox', 'rekordbox collection')}: ${plur(matched, 'brano riconosciuto', 'brani riconosciuti')} ${L('su', 'out of')} ${fmt(tracks.length)}. ${L('BPM e tonalità importati.', 'BPM and keys imported.')}`;
  renderLibrary(); renderList(true);
}
async function localFile(tid) {
  const e = LIB.byTune.get(tid);
  if (!e || e.s === 'rb' && !e.p) return null;
  if (LIB.files.has(e.p)) return LIB.files.get(e.p);
  if (LIB.dir && e.s === 'dir') {
    if (!(await ensurePerm(LIB.dir))) return null;
    try {
      let h = LIB.dir;
      const segs = e.p.split('/');
      for (const s of segs.slice(0, -1)) h = await h.getDirectoryHandle(s);
      return await (await h.getFileHandle(segs[segs.length - 1])).getFile();
    } catch (err) { return null; }
  }
  return null;
}
function renderLibrary() {
  const n = LIB.byTune.size;
  const rids = LIB.ownByRiddim.size;
  const withBpm = [...LIB.byTune.values()].filter(e => parseBpm(e.b)).length;
  const cell = (v, l) => `<div><b>${fmt(v)}</b>${l}</div>`;
  $('#l-stats').innerHTML = n ? cell(n, noun(n, 'brano riconosciuto', 'brani riconosciuti')) + cell(rids, noun(rids, 'riddim coperto', 'riddim coperti'))
    + (LIB.total ? cell(LIB.total, L('file nella cartella', 'files in the folder')) : '') + (LIB.rbTotal ? cell(LIB.rbTotal, L('brani in rekordbox', 'tunes in rekordbox')) : '')
    + cell(withBpm, L('con BPM noto', 'with a known BPM')) : '';
  if (!$('#l-status').textContent) $('#l-status').textContent = n ? `${L('Ultima analisi', 'Last read')}: ${when(LIB.scanned)}.${LIB.dir ? L(' Cartella collegata: ', ' Connected folder: ') + LIB.dir.name + '.' : ''}` : L('Nessuna libreria collegata.', 'No library connected.');
  const miss = missingMix().length, mb = $('#l-meas');
  if (!M.run) { mb.hidden = !miss; mb.textContent = `${L('Misura BPM e tonalità di', 'Measure BPM and key of')} ${plur(miss, 'brano', 'brani')}`; }
  const um = LIB.unmatched.length + LIB.rbUnmatched.length;
  $('#l-unmatched-n').textContent = um ? `(${fmt(um)})` : '';
  $('#l-unmatched').innerHTML = LIB.unmatched.slice(0, 500).map(p => `<li>${esc(p)}</li>`).join('')
    + LIB.rbUnmatched.slice(0, 500).map(p => `<li>${esc(p)} <span class="dim">· rekordbox</span></li>`).join('');
  $('#l-unmatched-wrap').hidden = !um;
  $('#l-root').value = store.get('root', '');
}

/* ---------- lettore ---------- */
const P = { q: [], pos: -1, url: '', tok: 0 };
/* Due «piatti», come un DJ: mentre uno suona, l'altro carica il brano dopo, ne ascolta l'inizio in silenzio per misurarne il volume e torna a capo.
   Così il passaggio è immediato e il livello è giusto dalla prima nota. `audio` è sempre il piatto che si sente. */
const deck = el => ({ el, node: null, src: null, id: 0, from: null, tok: 0, pre: false, level: null, sec: 0, ok: false, heard: 0, even: '', raw: '' });
const MIXER = [$('#audio'), $('#audio2')].map(deck), PLAIN = [$('#audio3'), $('#audio4')].map(deck); // PLAIN: uscita diretta (vedi «direct»)
let DK = MIXER, cur = 0, audio = DK[0].el;
const loaded = () => ![null, SILENT].includes(audio.getAttribute('src'));
const idle = () => DK[1 - cur], use = k => { cur = k; audio = DK[k].el; };
/* ---------- volume uniforme (misura e guadagno in lib/level-worklet.js) ----------
   L'audio passa da un nodo che misura quanto suona forte e lo porta allo stesso livello per tutti. Serve anche perché su iPhone una pagina non può
   cambiare il volume del lettore. Si aggancia solo quando il motore audio è davvero in funzione: se il browser non lo permette, si ascolta come prima. */
const LV = { ctx: null, on: false, busy: false, msg: null, mem: okObj(store.get('lev', {})) };
const SILENT = (() => { // un decimo di secondo di silenzio, 8 kHz
  const n = 800, u = v => String.fromCharCode(v & 255, v >> 8 & 255, v >> 16 & 255, v >> 24 & 255), h = v => u(v).slice(0, 2);
  return 'data:audio/wav;base64,' + btoa('RIFF' + u(36 + n) + 'WAVEfmt ' + u(16) + h(1) + h(1) + u(8000) + u(8000) + h(1) + h(8) + 'data' + u(n) + '\x80'.repeat(n));
})();
const PLAYERS = '[data-play],[data-sp],[data-gp],[data-qi],#g-play,#g-go,#g-again,#s-play,#c-play,#player button';
function levelInit(e) { // va chiamata dentro un tocco o un clic su un comando d'ascolto: prima i browser non lo consentono
  if (e && !(e.target.closest && e.target.closest(PLAYERS))) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (LV.off || !Ctx || !window.AudioWorkletNode) return;
  if (!LV.on) session('playback');
  // su iPhone ogni lettore va avviato una volta dentro un tocco, poi si può comandare da solo: un attimo di silenzio su entrambi
  for (const d of [...MIXER, ...PLAIN]) if (!d.ok && d.el !== (P.src && audio) && [null, SILENT].includes(d.el.getAttribute('src'))) { d.el.src = SILENT; d.el.play().then(() => { d.ok = true; if (d.el.getAttribute('src') === SILENT) { d.el.pause(); hush(d); } }).catch(() => {}); }
  if (LV.back && !(e && e.target.closest('#p-out'))) { direct(''); return; } // non si è più collegati ad AirPlay
  if (LV.direct) return;
  const v = document.documentElement.dataset.v, ctx = LV.ctx = LV.ctx || new Ctx();
  if (LV.on) return; // già pronto: lo risveglia «free» quando si suona davvero, non un tocco qualsiasi
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (LV.busy) return;
  ctx.addEventListener('statechange', () => cutCheck());
  LV.busy = true;
  // Un dito che scorre la pagina partendo da un tasto non vale come tocco: il motore resta fermo. Si aspetta che parta davvero, al tocco buono.
  const running = new Promise(ok => { const f = () => { if (ctx.state === 'running') { ctx.removeEventListener('statechange', f); ok(); } }; ctx.addEventListener('statechange', f); f(); });
  Promise.all([running, ctx.audioWorklet.addModule('lib/level-worklet.js' + (v ? '?v=' + v : ''))]).then(() => {
    if (LV.ctx !== ctx) return; // nel frattempo si è passati all'uscita diretta
    for (const d of MIXER) {
      d.node = new AudioWorkletNode(ctx, 'riddimario-level', { numberOfInputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
      d.node.port.onmessage = e => {
        const { id, level, sec, pre, live, late, beat } = e.data;
        if (beat !== undefined) { if (beat > 0.0005) d.heard = Date.now(); return; }
        if (live) { d.late = late; if (H && H.d === d && H.t.id === live) land(); return; }
        if (!Number.isFinite(level)) return;
        if (pre) { if (d.pre && d.id === id) { d.level = level; d.sec = sec; if (sec >= (LV.mem[id] ? 1 : 6)) rewind(d); } return; }
        if (sec < 12) return;
        LV.mem[id] = Math.round(level * 10) / 10; // si ricorda solo il numero: la volta dopo il livello è giusto dalla prima nota
        const ks = Object.keys(LV.mem); if (ks.length > 4000) ks.slice(0, 500).forEach(k => { delete LV.mem[k]; });
        store.set('lev', LV.mem);
      };
      d.src = ctx.createMediaElementSource(d.el); d.src.connect(d.node); d.node.connect(ctx.destination);
    }
    LV.on = true;
    if (LV.msg) levelTell(LV.msg);
    if (audio.paused) levelTell({ hold: true });
    if (cue.want) cue(cue.want);
  }).catch(() => { if (LV.ctx !== ctx) return; LV.busy = false; LV.off = true; });
}
/* Interruzioni. Quando un'altra app vuole l'audio (dettatura, telefonata, Siri) il telefono ferma i lettori di sua iniziativa (vedi
   «pause» in deckEvents) o mette solo il motore in stato «interrupted»; navigator.audioSession.state oggi in Safari non c'è, ma se c'è vale. Da lì non si riparte mai
   da soli: ogni riavvio toglierebbe il microfono all'altra app. Si ferma tutto, si annullano le attese in corso e si aspetta un comando di chi ascolta. */
const session = t => { try { const a = navigator.audioSession; if (a && a.type !== t) a.type = t; } catch (e) { /* solo Safari */ } };
const searching = () => P.src === 'find' || P.src === 'load' || P.src === 'wait';
// motore fermo e sessione non più esclusiva
function sleep() {
  clearTimeout(rest.h);
  const d = idle(); if (d.pre) rewind(d);
  if (LV.on && LV.ctx.state !== 'suspended') LV.ctx.suspend().catch(() => {});
  session('auto');
}
// in pausa il motore non resta acceso; si aspetta un attimo, perché tra un brano e l'altro il lettore si ferma e riparte
function rest() { clearTimeout(rest.h); rest.h = setTimeout(() => { if (audio.paused && !H && !(P.fill && P.fill === P.tok) && P.src !== 'find' && P.src !== 'load') sleep(); }, 1500); }
function halt() {
  if (P.halt || !P.src || $('#player').hidden) return;
  const redo = searching();
  unhand(); P.halt = true; P.redo = redo;
  P.tok++; P.fill = P.wait = 0; P.tries = 0; // le attese in corso si riconoscono scadute
  clearTimeout(cueNext.h); clearTimeout(handSoon.h);
  if (M.stop) M.stop();
  for (const d of [...MIXER, ...PLAIN]) { if (d.pre) rewind(d); d.tok++; d.el.pause(); }
  sleep();
  if (redo) showPlayer(D.tById.get(P.q[P.pos]), 'cut'); else playState();
}
// da chiamare solo per un comando di chi ascolta, o passando al brano dopo mentre si suona
function free() {
  P.halt = false; clearTimeout(rest.h); session('playback');
  if (LV.ctx && !LV.direct && LV.ctx.state !== 'running') LV.ctx.resume().catch(() => {});
}
function carryOn() {
  const slept = LV.on && !LV.direct && LV.ctx.state !== 'running';
  free();
  if (slept && !P.redo) levelTell({ flush: true, skip: 0.35 }); // al risveglio Safari fa uscire un avanzo di poco prima: si tace finché non è passato
  if (P.redo || audio.error) { P.redo = false; P.wait = P.tok; again(P.tok); }
  else if (loaded()) audio.play().catch(() => {}); else playAt(P.pos);
}
function cutCheck() {
  let a = null; try { a = navigator.audioSession; } catch (e) { /* solo Safari */ }
  if (a && a.state === 'interrupted') halt();
  /* Uscita diretta: nessun motore che lo dica, e in secondo piano Safari non ferma nemmeno i lettori. Arriva solo questo avviso, senza dettagli: se nessuno qui ha appena
     avviato o fermato qualcosa, è un'altra app. Bisogna fermarsi subito: già il caricamento del brano dopo farebbe riprendere l'audio a Safari. */
  else if (!LV.ctx && document.hidden && !audio.paused && !audio.ended && Date.now() - (P.act || 0) > 1000) halt();
  else if (LV.ctx && LV.ctx.state === 'interrupted') halt(); // subito, anche se il lettore risulta in moto: in secondo piano Safari lo interrompe senza mandare «pause»
}
/* Uscita diretta. AirPlay (HomePod, Apple TV) trasmette il suono del lettore, ma qui il suono viene catturato per uniformare il volume: alla cassa può
   arrivare solo silenzio. Anche in Bluetooth il motore audio di Safari ha difetti noti quando cambia l'uscita. Un lettore già catturato non si può liberare:
   perciò ce ne sono altri due, mai catturati, che suonano da soli. Provato su un HomePod (1/1/2027): nessuna uscita del motore audio si sente, solo i lettori
   semplici, e il volume scritto nel file viene ignorato. Il volume uniforme si ottiene allora correggendo il suono prima (vedi «even»). Resta un breve stacco.
   why: 'air' (AirPlay), 'deaf' (il motore non riceve suono), 'hand' (tasto), '' per tornare al motore audio. */
LV.direct = ''; LV.air = LV.back = false;
/* Riceve l'anteprima in memoria, la porta al livello comune (lib/even.js) e restituisce l'indirizzo del suono corretto, o '' se non si può: allora si suona
   com'è. Non si salva nulla, nemmeno nella memoria del browser; il suono corretto sparisce quando il lettore passa oltre. */
async function even(t, url) {
  const ctl = new AbortController();
  let tm = 0; const alive = () => { clearTimeout(tm); tm = setTimeout(() => ctl.abort(), 6000); }; // rete ferma da sei secondi: si rinuncia
  try {
    alive();
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' }), rd = res.ok && res.body.getReader(), parts = [];
    if (!rd) return '';
    for (;;) { const x = await rd.read(); if (x.done) break; parts.push(x.value); alive(); }
    clearTimeout(tm);
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, a = await new Off(2, 1, 44100).decodeAudioData(await new Blob(parts).arrayBuffer());
    const l = a.getChannelData(0).slice(), r = (a.numberOfChannels > 1 ? a.getChannelData(1) : l).slice(), id = even.n = (even.n || 0) + 1;
    if (!even.w) { const v = document.documentElement.dataset.v; even.w = new Worker('lib/even.js' + (v ? '?v=' + v : '')); }
    const x = await new Promise((ok, no) => {
      const w = even.w, end = f => y => { clearTimeout(h); w.removeEventListener('message', got); w.removeEventListener('error', bad); f(y); }, good = end(ok), bad = end(no), got = e => { if (e.data.id === id) good(e.data); }, h = setTimeout(bad, 8000);
      w.addEventListener('message', got); w.addEventListener('error', bad);
      w.postMessage({ id, l, r, sr: a.sampleRate }, [l.buffer, r.buffer]);
    });
    if (Number.isFinite(x.level)) { LV.mem[t.id] = Math.round(x.level * 10) / 10; store.set('lev', LV.mem); }
    return URL.createObjectURL(new Blob([x.buf], { type: 'audio/wav' }));
  } catch (e) { return ''; } finally { clearTimeout(tm); }
}
// il suono corretto di un piatto: quello di prima si butta via
function keepEven(d, u = '', raw = '') { if (d.even && d.even !== u) URL.revokeObjectURL(d.even); d.even = u; d.raw = raw; }
const wireless = d => !!d.el.webkitCurrentPlaybackTargetIsWireless;
/* Con l'uscita diretta il motore si chiude del tutto: anche sospeso resterebbe agganciato all'audio del telefono. Un lettore catturato non si può liberare,
   perciò i due del motore si rifanno da capo: quando si torna indietro, il tocco sul tasto li riavvia. */
function engineOff() {
  const ctx = LV.ctx;
  LV.ctx = null; LV.on = LV.busy = false;
  for (const d of MIXER) {
    const el = d.el.cloneNode(false);
    el.removeAttribute('src'); el.removeAttribute('crossorigin');
    if (d.node) d.node.port.onmessage = null;
    d.el.replaceWith(el);
    Object.assign(d, { el, node: null, src: null, ok: false, level: null, sec: 0, late: 0 });
    deckEvents(d);
  }
  if (M.ctx === ctx) M.ctx = null;
  if (ctx) ctx.close().catch(() => {});
}
async function direct(why) {
  if (!!why === !!LV.direct) return;
  unhand(); clearTimeout(cueNext.h);
  if (M.stop) M.stop();
  const old = DK, was = !audio.paused || !!P.fill && P.fill === P.tok, at = audio.ended ? 0 : audio.currentTime || 0, now = audio.getAttribute('src'), my = P.tok;
  let src = now && now === DK[cur].even ? DK[cur].raw : now;
  LV.direct = why; LV.air = LV.back = false;
  $('#p-out').setAttribute('aria-pressed', String(!!why));
  DK = why ? PLAIN : MIXER; use(0); // da qui gli eventi dei lettori di prima non contano più
  const el = audio;
  for (const d of old) { d.tok++; d.id = 0; d.pre = false; d.el.pause(); d.el.removeAttribute('src'); d.el.load(); keepEven(d); }
  if (why) engineOff(); else { levelInit(); if (was) free(); }
  if (!src || src === SILENT) { playState(); return; }
  if (was) P.fill = my;
  if (why && P.src !== 'file' && !document.hidden) { // a schermo spento non si aspetta: un telefono senza suono addormenta la pagina
    P.bake = my; playState();
    const raw = src, u = await even(D.tById.get(P.q[P.pos]), raw);
    if (P.bake === my) P.bake = 0;
    if (my !== P.tok || el !== audio) { if (u) URL.revokeObjectURL(u); return; }
    if (u) { keepEven(DK[cur], u, raw); src = u; }
  }
  const mine = () => my === P.tok && el === audio && el.getAttribute('src') === src;
  levelTell({ ...LV.msg, hold: true }); levelTell({ flush: true });
  if (P.src === 'file') el.removeAttribute('crossorigin'); else el.crossOrigin = 'anonymous';
  el.preload = 'auto'; el.src = src;
  if (was && P.fill === my) el.play().catch(() => {});
  if (at > 0.3) {
    if (!el.readyState) await new Promise(ok => { el.addEventListener('loadedmetadata', ok, { once: true }); setTimeout(ok, 6000); });
    if (mine() && el.readyState) el.currentTime = at;
  }
  if (mine() && P.fill === my) { P.fill = 0; if (el.paused && !el.error) el.play().catch(() => {}); }
  if (mine()) { playState(); cueSoon(); }
}
const OUT = {
  air: () => L('Suono su AirPlay: il volume resta uniforme, tra un brano e l\'altro c\'è un breve stacco.', 'Playing over AirPlay: the volume stays even, with a short gap between tunes.'),
  deaf: () => L('Il suono non passava: sono passato all\'uscita diretta. Se ancora non senti, controlla il volume della cassa.', 'No sound was getting through: I switched to direct output. If you still hear nothing, check the volume of the speaker.'),
  hand: () => L('Uscita diretta per casse e auto: volume uniforme, breve stacco tra i brani. Tocca di nuovo per tornare come prima.', 'Direct output for speakers and cars: even volume, short gap between tunes. Tap again to go back.'),
  '': () => L('Passaggi senza stacco di nuovo attivi.', 'Gapless playback is back on.')
};
const goDirect = why => { direct(why); toast(OUT[why](), 5000); };
/* Il brano va avanti ma al motore audio non arriva suono: dopo due secondi si prova a risvegliarlo, dopo quattro si passa all'uscita diretta. */
function deaf() {
  const d = DK[cur], t = audio.currentTime, live = LV.on && !LV.direct && !audio.paused && !audio.ended && !audio.seeking && !H && !P.fill && P.src !== 'find';
  if (!live || deaf.d !== d || deaf.tok !== P.tok || t <= deaf.t || Date.now() - d.heard < 1500) deaf.n = 0; else deaf.n++;
  deaf.d = d; deaf.t = t; deaf.tok = P.tok;
  const cut = LV.on && LV.ctx.state === 'interrupted' && document.hidden; // l'audio può servire a un'altra app: non lo si contende
  if (deaf.n === 2 && !cut) LV.ctx.resume().catch(() => {});
  if (deaf.n >= 4) { deaf.n = 0; if (cut) halt(); else goDirect('deaf'); }
}
function airplay(d) {
  const w = wireless(d);
  if (d.el !== audio) return;
  if (!LV.direct) { if (w) goDirect('air'); } else if (w) { LV.air = true; LV.back = false; } else if (LV.air && LV.direct === 'air') LV.back = true;
}
const levelTell = (m, d = DK[cur]) => { if (d.node) d.node.port.postMessage(m); };
// livello di partenza: già misurato, misurato in silenzio poco fa, oppure quello tipico degli anni (i master recenti sono molto più forti)
function levelOf(t, d) {
  const y = t.year || 1990, m = { track: t.id, flush: true, guess: y < 1980 ? -14 : y < 1992 ? -13 : y < 2000 ? -11.5 : -10 };
  if (LIB.byTune.has(t.id)) return m;
  if (Number.isFinite(LV.mem[t.id])) m.known = LV.mem[t.id];
  else if (d && d.id === t.id && d.level !== null && d.sec >= 1) { m.guess = d.level; m.trust = Math.min(40, 1.2 * d.sec * d.sec); }
  return m;
}
/* Passaggio senza buchi. Avviare un lettore richiede tempo (su iPhone fino a mezzo secondo): perciò il brano dopo parte, muto, poco prima che finisca
   quello che suona, e il motore audio lo fa entrare all'istante giusto con una breve sovrapposizione. Se qualcosa non torna, si cambia come prima. */
const LEAD = 1.4, MIX = 0.35; // secondi: anticipo della partenza, sovrapposizione
let H = null; // passaggio in corso: { d, t, pos }
function nextUp() { for (let i = P.pos + 1; i < P.q.length && i < P.pos + 12; i++) { const t = D.tById.get(P.q[i]); if (t && canPlay(t) !== 0) return i; } return -1; }
function handSoon() {
  clearTimeout(handSoon.h);
  const n = dur();
  if (H || !n || audio.paused || !LV.on || LV.direct || LV.ctx.state !== 'running') return;
  const left = n - audio.currentTime + (DK[cur].late || 0) - LEAD;
  if (left < 1) handSoon.h = setTimeout(hand, Math.max(0, left * 1000));
}
function hand() {
  if (P.halt) return;
  const pos = nextUp(), t = pos < 0 ? null : D.tById.get(P.q[pos]), d = idle();
  if (H || !t || P.fill || P.seeking || audio.paused || audio.ended || !LV.on || LV.ctx.state !== 'running') return;
  if (d.id !== t.id || !d.node || LIB.byTune.has(t.id) || d.el.error || d.el.seeking || ahead(d.el) < 8) return; // non è pronto: si cambia come prima
  const left = dur() - audio.currentTime + (DK[cur].late || 0), now = LV.ctx.currentTime;
  if (left < MIX + 0.2) return;
  if (d.pre || d.el.currentTime > 0.05) { rewind(d); if (d.el.seeking) { d.el.addEventListener('seeked', hand, { once: true }); return; } }
  H = { d, t, pos, msg: levelOf(t, d) };
  levelTell({ ...H.msg, flush: undefined, at: now + left - MIX, mix: MIX }, d);
  levelTell({ out: [now + left - MIX, now + left] });
  d.el.play().catch(() => { if (H && H.d === d) unhand(); });
}
// si annulla: pausa, salto o altro brano scelto proprio negli ultimi istanti
function unhand() {
  clearTimeout(handSoon.h);
  if (!H) return;
  const d = H.d; H = null;
  levelTell({ ...levelOf(D.tById.get(d.id) || {}, d), flush: undefined, hold: true }, d); rewind(d);
  levelTell({ out: null });
}
// il brano dopo è entrato: da qui è lui quello che suona
function land() {
  const { d, t, pos, msg } = H, my = ++P.tok, old = DK[cur];
  H = null;
  clearTimeout(cueNext.h); clearTimeout(handSoon.h);
  if (M.stop) M.stop();
  old.id = 0; old.tok++; d.tok++;
  use(1 - cur);
  P.pos = pos; P.at = 0; P.fill = P.tries = P.miss = P.waits = 0; P.from = d.from[1] || '';
  LV.msg = msg; cue.want = null;
  if (P.url) { const u = P.url; P.url = ''; setTimeout(() => URL.revokeObjectURL(u), 3000); }
  showPlayer(t, 'apple');
  warm(P.q.slice(pos, pos + 58));
  playState(); mediaSession(t); measure(t, my); cueSoon();
}
function rewind(d) { d.pre = false; d.el.pause(); try { d.el.currentTime = 0; } catch (e) { /* non ancora caricato */ } }
// prepara un brano sul piatto libero
async function cue(t) {
  const d = idle();
  cue.want = t;
  if (!t || d.id === t.id || LIB.byTune.has(t.id) || canPlay(t) === 0) return;
  const my = ++d.tok;
  if (d.pre) rewind(d);
  d.id = 0; d.level = null; d.sec = 0;
  const x = await previewUrl(t);
  if (my !== d.tok || d.el === audio || !x) return;
  if (LV.direct) {
    const u = await even(t, x[0]);
    if (my !== d.tok || d.el === audio) { if (u) URL.revokeObjectURL(u); return; }
    if (!u) return;
    keepEven(d, u, x[0]);
    hush(d);
    d.id = t.id; d.from = x; d.el.removeAttribute('crossorigin'); d.el.preload = 'auto'; d.el.src = u; d.el.load();
    return;
  }
  hush(d);
  d.id = t.id; d.from = x; d.el.crossOrigin = 'anonymous'; d.el.preload = 'auto'; d.el.src = x[0];
  if (!d.node) { d.el.load(); return; }
  d.pre = true;
  levelTell({ ...levelOf(t), pre: true }, d);
  d.el.play().catch(() => { d.pre = false; }); // se il browser non lo lascia partire da solo, resta comunque caricato
}
function cueNext() {
  const i = nextUp();
  if (i > 0) cue(D.tById.get(P.q[i]));
}
// secondi già scaricati davanti al punto d'ascolto; Infinity se il resto del brano è tutto arrivato
function ahead(el) {
  const b = el.buffered, t = el.currentTime, n = el.duration;
  for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.3 && b.end(i) > t) return Number.isFinite(n) && b.end(i) >= n - 0.5 ? Infinity : b.end(i) - t;
  return 0;
}
/* Il brano dopo si scarica solo quando quello che suona è arrivato tutto: con poca rete i due si rubavano la banda e l'ascolto si spezzava all'inizio.
   Se il browser non dice mai «tutto arrivato», si parte comunque negli ultimi quattro secondi. */
function cueSoon() {
  clearTimeout(cueNext.h);
  cueNext.h = setTimeout(() => {
    if (audio.paused) return; // riparte con «playing»
    if (P.src === 'file' || ahead(audio) === Infinity || (dur() && dur() - audio.currentTime < 4)) cueNext(); else cueSoon();
  }, 700);
}
// il piatto libero smette di scaricare
function drop(d) { d.tok++; d.id = 0; d.pre = false; d.el.pause(); d.el.removeAttribute('src'); d.el.load(); }
/* Aspetta una scorta sufficiente per suonare senza interruzioni: quanta, dipende da quanto corre la rete (di solito un attimo, al massimo 8 secondi di musica).
   A schermo spento non si aspetta mai: un telefono senza suono addormenta la pagina. */
async function fill(el, alive) {
  const t0 = Date.now();
  let a0 = 0, t1 = 0, last = 0, seen = t0;
  while (alive() && el.paused && !el.error && !document.hidden) {
    const a = ahead(el), now = Date.now(), n = Number.isFinite(el.duration) ? el.duration - el.currentTime : 30;
    if (a >= 8) return;
    if (a > last + 0.05) { if (!t1) { t1 = now; a0 = a; } last = a; seen = now; }
    const rate = now - t1 > 250 ? (a - a0) / ((now - t1) / 1000) : 0;
    if (t1 && a >= Math.max(1.5, Math.min(8, n * (1 - 0.8 * rate)))) return;
    if (now - t0 > 12000 || now - seen > 5000) return; // rete ferma: si prova lo stesso
    await new Promise(ok => setTimeout(ok, 80));
  }
}
// rimasto senza dati a metà brano: meglio una sosta sola che tanti singhiozzi
async function refill() {
  const my = P.tok, el = audio, alive = () => my === P.tok && P.fill === my && el === audio;
  P.fill = my;
  const d = idle();
  if (d.id && ahead(d.el) !== Infinity) drop(d);
  el.pause();
  await fill(el, alive);
  if (!alive()) return;
  P.fill = 0;
  if (!el.error) el.play().catch(() => {});
}
/* La linea è caduta a metà brano (galleria, ascensore): si ricarica e si riprende da dov'era. Safari in questi casi non segnala nulla e resterebbe fermo
   per sempre: per questo ogni secondo si guarda se arriva qualcosa. Dopo tre tentativi si passa al brano dopo; senza rete si aspetta che torni. */
async function rescue() {
  const my = P.tok, el = audio, at = Math.max(P.at || 0, el.currentTime || 0), src = el.getAttribute('src');
  P.tries = (P.tries || 0) + 1;
  P.fill = my; P.still = Date.now();
  el.pause(); playState();
  await new Promise(ok => { el.addEventListener('loadedmetadata', ok, { once: true }); setTimeout(ok, 6000); el.src = src; el.load(); });
  const alive = () => my === P.tok && P.fill === my && el === audio;
  if (!alive()) return;
  if (at > 0.3 && el.readyState) { el.currentTime = at; await new Promise(ok => { el.addEventListener('seeked', ok, { once: true }); setTimeout(ok, 3000); }); }
  await fill(el, alive);
  if (!alive()) return;
  P.fill = 0;
  el.play().then(() => { if (my === P.tok && P.src === 'load') showPlayer(D.tById.get(P.q[P.pos]), 'apple'); }).catch(() => {});
}
// l'anteprima non era raggiungibile: si riprova lo stesso brano, se nel frattempo non se n'è scelto un altro
function again(tok) {
  if (tok !== P.tok || P.wait !== tok) return;
  if (navigator.onLine === false) { setTimeout(again, 15000, tok); return; }
  P.wait = 0; S.netBlocked = 0;
  if (P.at > 0 && loaded()) { P.tries = 0; showPlayer(D.tById.get(P.q[P.pos]), 'load'); rescue(); } else playAt(P.pos);
}
function watch() {
  deaf();
  const live = (P.src === 'apple' || P.src === 'load') && !(P.bake && P.bake === P.tok) && !audio.ended && (!audio.paused || P.fill && P.fill === P.tok), sig = P.tok + ' ' + audio.currentTime + ' ' + ahead(audio);
  if (!live || sig !== P.sig || navigator.onLine === false) { P.sig = sig; P.still = Date.now(); return; }
  // Safari dice «zero dati» finché l'anteprima non è arrivata tutta: con poca rete non è una linea caduta, e ricominciare da capo la farebbe non arrivare mai
  const held = document.hidden && !P.fill && ahead(audio) > 2; // fermo con i dati già arrivati: non è la rete, è un'altra app
  if (Date.now() - P.still < (held && audio.currentTime > 0.5 ? 1900 : audio.networkState === 2 && audio.readyState < 2 ? 15000 : 6000)) return;
  P.still = Date.now();
  if (held) { halt(); return; }
  if ((P.tries || 0) < 3) rescue(); else giveUp();
}
// il brano non si riesce a suonare: si avvisa e si passa oltre
function giveUp() {
  const t = D.tById.get(P.q[P.pos]);
  P.fill = 0;
  audio.pause();
  toast(L(`Non riesco a riprodurre ${t ? '«' + esc(t.title) + '»' : 'questo brano'}: il formato non è letto da questo browser o il file non è raggiungibile.`, `I cannot play ${t ? '“' + esc(t.title) + '”' : 'this tune'}: this browser does not read the format, or the file cannot be reached.`), 5000);
  if ((P.src === 'apple' || P.src === 'load') && t && navigator.onLine !== false) { delete U.prev[t.id]; store.set('prev', U.prev); } // indirizzo scaduto: la prossima volta si ricerca
  showPlayer(t, 'bad');
  const my = P.tok;
  if (P.pos < P.q.length - 1) setTimeout(() => { if (my === P.tok) playAt(P.pos + 1); }, 1500);
}
const playable = id => { const t = D.tById.get(id); return !!t && canPlay(t) !== 0; };
async function apple(kind, params, quiet) { // quiet: richiesta fatta in anticipo; se va male non blocca l'ascolto
  let res;
  try {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = ctl && setTimeout(() => ctl.abort(), 8000);
    res = await fetch(`https://itunes.apple.com/${kind}?` + new URLSearchParams(params), ctl ? { signal: ctl.signal } : {});
    clearTimeout(tm);
    if (!res.ok) { if (!quiet) S.busy = Date.now(); return null; } // servizio occupato: pausa di un minuto, niente in memoria
    const j = await res.json();
    S.netBlocked = 0;
    return j && Array.isArray(j.results) ? j.results : null;
  } catch (e) {
    // rete assente o richiesta bloccata (succede dentro claude.ai): si riprova tra un minuto
    if (!quiet) S.netBlocked = Date.now();
    return null;
  }
}
function keepPrev(t, best) {
  U.prev[t.id] = best;
  U.prevOrder = (U.prevOrder || store.get('prevOrder', [])).filter(x => x !== t.id).concat(t.id);
  if (U.prevOrder.length > 4000) U.prevOrder.splice(0, 1000).forEach(k => { delete U.prev[k]; });
  clearTimeout(keepPrev.h);
  keepPrev.h = setTimeout(() => { store.set('prev', U.prev); store.set('prevOrder', U.prevOrder); }, 1500);
}
const asPrev = (x, id) => [x.previewUrl, x.collectionName ? `“${x.collectionName}”${parseInt(x.releaseDate, 10) ? ` (${parseInt(x.releaseDate, 10)})` : ''}` : '', id];
/* Indirizzi delle anteprime chiesti in anticipo, tanti in una volta sola: i primi 8 subito, poi a gruppi di 50. Apple accetta circa 20 richieste
   al minuto: qui se ne usano al massimo 8, le altre restano per i brani scelti a mano. */
const WARM = new Map(), warmAt = [];
async function warm(ids) {
  const l = [...new Set(ids)].map(id => D.tById.get(id)).filter(t => t && t.pv && U.prev[t.id] === undefined && !WARM.has(t.id) && !LIB.byTune.has(t.id));
  for (let i = 0, n = 8; i < l.length; i += n, n = 50) {
    while (warmAt.length && Date.now() - warmAt[0] > 60000) warmAt.shift();
    if (warmAt.length >= 8 || Date.now() - Math.max(S.netBlocked || 0, S.busy || 0) < 60000) return;
    warmAt.push(Date.now());
    const part = l.slice(i, i ? i + 50 : 8).filter(t => U.prev[t.id] === undefined);
    if (!part.length) continue;
    const p = apple('lookup', { id: part.map(t => t.pv).join(',') }, true).then(r => {
      const by = new Map((r || []).filter(x => x.previewUrl).map(x => [x.trackId, x]));
      for (const t of part) { WARM.delete(t.id); if (by.has(t.pv) && U.prev[t.id] === undefined) keepPrev(t, asPrev(by.get(t.pv), t.pv)); }
    });
    for (const t of part) WARM.set(t.id, p);
    await p;
  }
}
const warmSoon = ids => { clearTimeout(warmSoon.h); warmSoon.h = setTimeout(() => warm(ids), 500); }; // dopo mezzo secondo sulla pagina: chi scorre veloce non consuma richieste
async function previewUrl(t) {
  if (U.prev[t.id] === undefined && WARM.has(t.id)) await Promise.race([WARM.get(t.id), new Promise(ok => setTimeout(ok, 600))]);
  if (U.prev[t.id] !== undefined) return U.prev[t.id];
  if (t.pv === 0) return '';
  if (Date.now() - Math.max(S.netBlocked || 0, S.busy || 0) < 60000) return '';
  S.netBlocked = S.busy = 0;
  let best = '';
  if (t.pv) { // brano già riconosciuto: si chiede ad Apple proprio quello
    const r = await apple('lookup', { id: t.pv });
    if (!r) return '';
    const x = r.find(x => x.previewUrl);
    if (x) best = asPrev(x, t.pv);
  } else {
    const title = t.title.replace(/\(.*?\)|\[.*?\]/g, ' ');
    // Senza «media=music»: con quel parametro Apple rimanda gli iPhone all'app Musica e il browser non riceve i risultati.
    const r = await apple('search', { term: (names(t.artists) + ' ' + title).slice(0, 120), entity: 'song', limit: '25' });
    if (!r) return '';
    best = bestPreview(t, r.map(x => ({ title: x.trackName, artist: x.artistName, url: x.previewUrl, album: x.collectionName, date: x.releaseDate })));
    if (best) best[2] = (r.find(x => x.previewUrl === best[0]) || {}).trackId || 0;
  }
  keepPrev(t, best);
  return best;
}
// --- quale risultato è davvero la stessa incisione. Prima bastava un titolo simile, e «Clothes» faceva sentire
// «Bad Inna New Clothes» o un remix: sembrava sbagliato il riddim, ed era sbagliata l'anteprima.
const RX = {
  rework: /\b(remix(?:es|ed)?|rmx|refix|bootleg|live|acoustic|unplugged|cover|karaoke|tribute|medley|mega ?mix|mash ?up|sped up|slowed|nightcore|remake|re ?record(?:ed|ing)|demo|rehearsal|sessions?|reprise|acapella|a cappella|vip|rework(?:ed)?|dubstep|jungle|drum and bass|dnb|house|club|edit|flip|lo ?fi|orchestral|piano|mixed)\b/,
  same: /\b(radio|single|album|original) edit\b/,
  dub: /\b(dub|dubs|dubwise|version|instrumental|instr|riddim|rhythm)\b/,
  vocal: /\b(radio|album|single|lp|original|12|7|45|inch|long|full|extended|vocal|uk|jamaican|ja) version\b/
};
// titolo senza parentesi né code dopo il trattino, e a parte ciò che contengono
function splitTitle(x) {
  let base = String(x || ''), extra = '';
  base = base.replace(/\(([^)]*)\)|\[([^\]]*)\]/g, (m, a, b) => { extra += ' ' + (a || b || ''); return ' '; });
  const m = base.match(/\s[-–—]\s(.*)$/);
  if (m) { extra += ' ' + m[1]; base = base.slice(0, m.index); }
  base = base.replace(/\s(feat|ft|featuring)\.?\s.*$/i, '');
  return [norm(base.replace(/['’]/g, '')), norm(extra)];
}
const variant = x => !x ? 0 : RX.rework.test(x) && !RX.same.test(x) ? 1 : RX.dub.test(x) && !RX.vocal.test(x) ? 2 : 0;
// quanto due titoli coincidono a meno di piccole differenze di grafia (da 0 a 1)
function closeness(a, b) {
  a = a.replace(/ /g, ''); b = b.replace(/ /g, '');
  if (a === b) return 1;
  if (!a || !b || Math.abs(a.length - b.length) > 3) return 0;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return 1 - p[b.length] / Math.max(a.length, b.length);
}
const ridKey = n => norm(String(n || '').replace(/\(\d+\)\s*$/, '')).replace(/\b(the|riddim|rhythm)\b/g, ' ').replace(/ +/g, ' ').trim();
const bareName = n => norm(n).replace(/^(the|papa|daddy|mr|dj|mc) (?=.)/, '').replace(/ /g, '');
let RIDNAMES = null;
// riddim nominati dal titolo di un disco («Diwali Riddim», «Riddim Driven: Diwali»): insieme di famiglie, vuoto se non ne nomina
function discFamilies(album) {
  if (!/riddim|rhythm (album|track)/i.test(album || '')) return new Set();
  if (!RIDNAMES) { RIDNAMES = new Map(); for (const r of D.R) for (const n of [r.name, ...(r.alt || [])]) { const k = ridKey(n); if (k.length > 2) { if (!RIDNAMES.has(k)) RIDNAMES.set(k, new Set()); RIDNAMES.get(k).add(r.root); } } }
  let x = album.replace(/^.*(riddim driven|rhythm album|rhythm track|riddim rider)[^:\-–]*[:\-–]?/i, '');
  x = x.replace(/\b(riddims?|rhythm)\b.*$/i, '');
  const out = new Set();
  for (const part of [x, ...x.split(/\s*(?:\/|&|\band\b|:|-)\s*/i)]) for (const f of RIDNAMES.get(ridKey(part.replace(/,?\s*(vol|volume|part|pt)\.?\s*\d+.*$/i, ''))) || []) out.add(f);
  return out;
}
// il risultato che è la stessa incisione del brano: titolo uguale, un artista uguale, nessun remix o versione dal vivo;
// a parità vince il disco intitolato al riddim giusto o dell'anno giusto. Un disco intitolato a un altro riddim è escluso.
function bestPreview(t, results) {
  const [tb, tx] = splitTitle(t.title), tv = t.flags & 2 ? 2 : variant(tx);
  const arts = t.artists.map(a => norm((D.P.get(a) || {}).name)).filter(x => x.length > 1);
  const root = (D.rById.get(t.riddim) || {}).root, rk = ridKey((D.rById.get(t.riddim) || {}).name);
  let best = '', bs = 0;
  for (const x of results) {
    if (!x.url) continue;
    const [xb, xx] = splitTitle(x.title), xv = variant(xx), c = closeness(tb, xb);
    if (c < 0.85) continue;
    if (xv !== tv && !(tv === 2 && xv === 0 && !xx)) continue;
    if (xv === 1 && !hasAll(tx.split(' ').filter(w => w.length > 2), xx)) continue;
    const xa = ' ' + norm(x.artist) + ' ', xc = xa.replace(/ /g, '');
    // un nome di una parola sola dev'essere identico (Ghost non è Ghost Quartet); quelli più lunghi basta che ci siano
    const xp = String(x.artist || '').split(/\s*(?:,|&|\+|\/|\b(?:and|feat|ft|featuring|with|meets|vs|x)\b\.?)\s*/i).map(bareName);
    const na = arts.filter(a => { const c = bareName(a); return xp.includes(c) || bareName(x.artist) === c || / /.test(a) && (xa.includes(' ' + a + ' ') || c.length > 4 && xc.includes(c)); }).length;
    if (arts.length && !na) continue;
    const fam = discFamilies(x.album), al = ' ' + ridKey(x.album) + ' ', y = parseInt(x.date, 10) || 0;
    const right = fam.has(root) || rk.length > 2 && /riddim|rhythm/i.test(x.album || '') && al.includes(' ' + rk + ' ');
    if (fam.size && !right) continue;
    const named = !right && /\briddim\b/i.test(x.album || ''); // intitolato a un riddim che l'archivio non riconosce: solo se non c'è altro
    const s = c * 2 + (arts.length ? na / arts.length : 0) + (right ? 3 : named ? -1.5 : 0) + (y && t.year && Math.abs(y - t.year) <= 1 ? 1 : 0);
    if (s > bs) { bs = s; best = [x.url, x.album ? `“${x.album}”${y ? ` (${y})` : ''}` : '']; }
  }
  return best;
}
/* ---------- misura di BPM e tonalità ---------- */
const centerOf = t => ({ mento: 110, ska: 125, rocksteady: 80, early: 82, roots: 76, lovers: 78, earlydh: 82, digital: 95, dancehall: 100, onedrop: 78, soca: 130 })[(D.rById.get(t.riddim) || {}).style] || 90;
// Ascolta l'anteprima mentre suona e ne ricava BPM e tonalità: restano solo i due valori, l'audio non viene conservato.
// Funziona dove il browser sa «ascoltare» il lettore (Chrome, Edge, Firefox, Android); su Safari e iPhone il brano suona e basta.
const M = { ctx: null, stop: null };
function measure(t, my) {
  if (M.stop) M.stop();
  const cap = audio.captureStream || audio.mozCaptureStream;
  if (!cap || !window.analyzeAudio || t.bpm && t.key || (U.an[t.id] || [])[4] === 2 || LIB.byTune.has(t.id)) return;
  try {
    M.ctx = DK[cur].src ? LV.ctx : M.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (M.ctx.state === 'suspended') M.ctx.resume().catch(() => {});
    const own = !DK[cur].src, src = own ? M.ctx.createMediaStreamSource(cap.call(audio)) : DK[cur].src, node = M.ctx.createScriptProcessor(8192, 1, 1), sr = M.ctx.sampleRate;
    const parts = [];
    let n = 0, on = true;
    const stop = () => {
      if (!on) return;
      on = false; M.stop = null;
      if (own) src.disconnect(); else src.disconnect(node);
      node.disconnect(); node.onaudioprocess = null;
      if (n < sr * 15) return; // troppo poco per una misura affidabile
      const x = new Float32Array(n);
      let o = 0;
      for (const p of parts) { x.set(p, o); o += p.length; }
      parts.length = 0;
      setTimeout(() => {
        const r = window.analyzeAudio(x, sr, centerOf(t));
        if (!r || !(r.bpm || r.key)) return;
        U.an[t.id] = [r.bpmConf >= 0.05 ? r.bpm : 0, r.keyConf >= 0.05 ? r.key : '', Math.round(r.bpmConf * 100) / 100, Math.round(r.keyConf * 100) / 100, 2]; // 2 = versione del metodo: le misure più vecchie si rifanno al prossimo ascolto
        store.set('an', U.an); S.meas.add(t.riddim);
        const s = [U.an[t.id][0] ? `${Math.round(r.bpm)} BPM` : '', U.an[t.id][1] && U.an[t.id][1] + '?'].filter(Boolean).join(' · ');
        if (my === P.tok && s && !$('#player').hidden) $('#p-sub').textContent += ` · ${s} ${L('misurati ora', 'just measured')}`;
        if (S.view === 'riddim' && S.curR === t.riddim) {
          const note = $('#r-detail .mix .note'); if (note) note.innerHTML = mixNote(riddimMix(t.riddim));
          renderTunes(); renderCompat(t.riddim);
        }
      }, 50);
    };
    node.onaudioprocess = e => { if (audio.paused || !on) return; const c = e.inputBuffer.getChannelData(0); parts.push(new Float32Array(c)); n += c.length; if (n > sr * 27) stop(); };
    src.connect(node); node.connect(M.ctx.destination); // il nodo non emette suono: serve solo a tenerlo attivo
    M.stop = stop;
  } catch (e) { /* il browser non lo permette: si ascolta senza misurare */ }
}
// BPM e tonalità dei tuoi file che non li hanno nei tag: si analizzano i 90 secondi centrali
async function measureFile(file, t) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx || !window.analyzeAudio) return null;
  const buf = await new Ctx(1, 1, 22050).decodeAudioData(await file.arrayBuffer());
  const len = Math.min(buf.length, Math.round(buf.sampleRate * 90)), at = Math.floor((buf.length - len) / 2), x = new Float32Array(len);
  for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) x[i] += d[at + i] / Math.min(2, buf.numberOfChannels); }
  return window.analyzeAudio(x, buf.sampleRate, centerOf(t));
}
const missingMix = () => [...LIB.byTune.entries()].filter(([, e]) => e.s === 'dir' && !e.mx && !(parseBpm(e.b) && camelot(e.k)));
async function measureLibrary() {
  const st = $('#l-status'), bw = $('#l-barwrap'), bar = $('#l-bar'), todo = missingMix();
  let done = 0, ok = 0, bad = 0;
  if (LIB.dir && !LIB.files.size && !(await ensurePerm(LIB.dir))) { toast(L('Per misurare i brani serve il permesso di leggere la cartella.', 'To measure the tunes I need permission to read the folder.')); return; }
  bw.hidden = false; M.halt = false; M.run = true; $('#l-meas').textContent = L('Ferma la misura', 'Stop measuring');
  for (const [tid, e] of todo) {
    if (M.halt) break;
    try {
      const f = await localFile(tid), r = f && await measureFile(f, D.tById.get(tid));
      if (r) { if (!parseBpm(e.b) && r.bpm) e.b = String(r.bpm); if (!camelot(e.k) && r.key) e.k = r.key; e.mx = 1; ok++; } else bad++;
    } catch (err) { bad++; }
    done++;
    bar.style.width = (done / todo.length * 100).toFixed(1) + '%';
    st.textContent = L(`Misuro BPM e tonalità… ${fmt(done)} di ${fmt(todo.length)}`, `Measuring BPM and key… ${fmt(done)} of ${fmt(todo.length)}`);
    if (done % 20 === 0) await saveLib();
    await new Promise(r => setTimeout(r, 0));
  }
  M.run = false;
  await saveLib();
  bw.hidden = true;
  st.textContent = `${L('Misurati', 'Measured')} ${plur(ok, 'brano', 'brani')}${bad ? `; ${plur(bad, 'file non leggibile', 'file non leggibili')} ${L('da questo browser', 'by this browser')}` : ''}.`;
  renderLibrary(); renderList(true);
}

// da dove viene il suono, nella lingua scelta; si riscrive anche quando si cambia lingua
function srcText() {
  const k = P.src, from = P.from ? L(' da ', ' from ') + L(P.from.replace(/“/g, '«').replace(/”/g, '»'), P.from) : '';
  return { find: L('cerco…', 'searching…'), load: L('carico…', 'loading…'), wait: L('aspetto la rete…', 'waiting for the network…'), cut: L('interrotto · tocca play', 'interrupted · tap play'), file: L('file locale', 'local file'), apple: L('anteprima Apple Music', 'Apple Music preview') + from, none: L('non disponibile', 'not available'), bad: L('non riproducibile', 'cannot be played') }[k]
    + (P.tap ? L(' · tocca play per avviare', ' · tap play to start') : '');
}
function showPlayer(t, src, tap) {
  P.src = src; P.tap = !!tap;
  $('#player').hidden = false; document.body.classList.add('has-player');
  $('#p-disc').style.setProperty('--c', `var(--s-${t ? (D.rById.get(t.riddim) || {}).style || 'unknown' : 'unknown'})`);
  $('#p-title').textContent = t ? `${t.title} — ${names(t.artists)}` : '';
  $('#p-title').href = t ? '#brano-' + t.id : '#';
  $('#p-sub').textContent = t ? `${(D.rById.get(t.riddim) || {}).name || ''} riddim${t.year ? ' · ' + t.year : ''} · ${srcText()}` : '';
  const a = $('#p-store'), u = t && src === 'apple' ? storeUrl(t) : '';
  a.hidden = !u; if (u) a.href = u;
  renderQueue();
}
// dir: verso cui saltare i brani senza anteprima (+1 avanti, −1 quando si torna indietro)
async function playAt(pos, dir = 1) {
  if (pos < 0 || pos >= P.q.length) return;
  const t = D.tById.get(P.q[pos]);
  if (!t) { if (pos + dir >= 0 && pos + dir < P.q.length) playAt(pos + dir, dir); return; }
  unhand(); free(); P.redo = false;
  const my = ++P.tok;
  clearTimeout(cueNext.h); // il brano dopo si prepara solo quando questo suona: prima gli toglierebbe banda
  P.pos = pos; P.at = 0; P.fill = 0; P.tries = 0;
  const d = idle(), hot = d.id === t.id && !LIB.byTune.has(t.id); // già pronto sull'altro piatto
  LV.msg = levelOf(t, d);
  if (!audio.ended) levelTell({ flush: true, hold: true }); // a fine brano si lascia finire la coda, se si salta no
  audio.pause();
  if (hot) {
    P.from = d.from[1] || '';
    DK[cur].id = 0; DK[cur].tok++; d.tok++;
    if (d.pre || d.el.currentTime > 0.05) rewind(d);
    use(1 - cur);
  } else { if (d.pre) { d.tok++; d.id = 0; rewind(d); } DK[cur].id = 0; }
  DK[cur].late = 0;
  levelTell({ ...LV.msg, hold: true }); // muto fino a «play»: nulla del pre-ascolto deve sfuggire
  cue.want = null;
  if (M.stop) M.stop();
  if (P.url) { URL.revokeObjectURL(P.url); P.url = ''; }
  showPlayer(t, hot ? 'apple' : 'find');
  warm(P.q.slice(pos, pos + 58));
  const f = hot ? null : await localFile(t.id);
  if (my !== P.tok) return;
  let src = '', label = '';
  if (f) { P.url = URL.createObjectURL(f); src = P.url; label = 'file'; }
  else {
    const e = LIB.byTune.get(t.id);
    if (e && e.s === 'dir' && !LIB.files.size && !P.relinkNoted) { P.relinkNoted = true; toast(L('Questo brano è nella tua libreria, ma il browser ha dimenticato la cartella: ricollegala dalla pagina Libreria. Intanto suona l\'anteprima.', 'This tune is in your library, but the browser has forgotten the folder: connect it again on the Library page. Meanwhile here is the preview.'), 7000); }
    src = hot ? d.from : await previewUrl(t);
    if (my !== P.tok) return;
    label = 'apple';
    if (src) { P.from = src[1] || ''; src = src[0]; }
  }
  if (!src) {
    const offline = !!S.netBlocked, busy = !!S.busy;
    P.miss = (P.miss || 0) + 1;
    const tired = P.miss >= 12; // succede solo con brani non ancora controllati: non si interroga Apple all'infinito
    const why = busy ? L('Apple Music non accetta altre richieste per ora: riprova tra un minuto.', 'Apple Music is not accepting more requests right now: try again in a minute.')
      : tired ? L('Dodici brani di fila senza anteprima: mi fermo qui. Premi avanti per continuare.', 'Twelve tunes in a row without a preview: stopping here. Press next to carry on.') : offline ? L('Le anteprime non si caricano: controlla la connessione. Dentro claude.ai sono bloccate: funzionano sul sito nicdalic.github.io/riddimario-web.', 'Previews are not loading: check your connection. They are blocked inside claude.ai: they work on nicdalic.github.io/riddimario-web.') : L('Nessuna anteprima trovata per questo brano.', 'No preview found for this tune.');
    const skip = P.q.length > 1 && pos + dir >= 0 && pos + dir < P.q.length && !offline && !busy && !tired;
    if (!skip && !(offline && P.waits)) toast(`${esc(why)} ${ytLink(t)}`, 6000);
    if (!skip) discs().then(() => { ytSync(); checkVideo(t); });
    audio.removeAttribute('src'); audio.load();
    if (offline && !busy && (P.waits || 0) < 20) { // in galleria: il set non si ferma, si riprova ogni 15 secondi e appena la rete torna
      P.wait = my; P.waits = (P.waits || 0) + 1;
      showPlayer(t, 'wait');
      setTimeout(again, 15000, my);
      return;
    }
    showPlayer(t, 'none');
    if (skip) setTimeout(() => { if (my === P.tok) playAt(pos + dir, dir); }, 250);
    if (tired) P.miss = 0;
    return;
  }
  P.miss = P.waits = 0;
  const apple = label === 'apple';
  if (apple && LV.direct && !hot && !document.hidden) { // uscita diretta: prima si porta al livello giusto
    P.fill = P.bake = my; audio.removeAttribute('src'); audio.load();
    showPlayer(t, 'load'); playState();
    const raw = src, u = await even(t, raw);
    if (P.bake === my) P.bake = 0;
    if (my !== P.tok || P.fill !== my) { if (u) URL.revokeObjectURL(u); return; } // altro brano, oppure pausa: il prossimo «play» riparte da qui
    P.fill = 0;
    if (u) { keepEven(DK[cur], u, raw); src = u; }
  }
  const load = () => { if (apple) audio.crossOrigin = 'anonymous'; else audio.removeAttribute('crossorigin'); audio.preload = 'auto'; audio.src = src; };
  if (!hot) load();
  let blocked = false;
  const alive = () => my === P.tok && P.fill === my;
  const go = async () => {
    blocked = false;
    if (audio.seeking) await new Promise(ok => { audio.addEventListener('seeked', ok, { once: true }); setTimeout(ok, 400); }); // tornato a capo dal pre-ascolto: prima si finisce di riavvolgere
    if (apple && my === P.tok && LV.ctx && !LV.off && !LV.direct) { P.fill = my; if (ahead(audio) < 8) showPlayer(t, 'load'); playState(); await fill(audio, alive); if (!alive()) return; P.fill = 0; if (audio.error) return; }
    if (my !== P.tok) return;
    if (hot) levelTell(LV.msg); // da qui si sente
    try { await audio.play(); } catch (e) { blocked = e && e.name === 'NotAllowedError'; }
    if (my === P.tok && P.wait === my) return; // la rete è caduta proprio ora: ci pensa «again»
  };
  await go();
  if (blocked && hot && my === P.tok) { use(1 - cur); levelTell(LV.msg); load(); await go(); } // il secondo piatto non può partire da solo: si torna al primo
  if (my !== P.tok) return;
  showPlayer(t, label, blocked);
  if (apple) measure(t, my);
  mediaSession(t);
}
const dur = () => Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
// gli eventi di un piatto contano solo quando è quello che si sente
function deckEvents(d) {
  const on = (ev, f) => d.el.addEventListener(ev, () => { if (d.el === audio && d.el.getAttribute('src') !== SILENT) f(); });
  d.el.addEventListener('play', () => { if (P.halt) d.el.pause(); }); // finita l'interruzione il telefono riavvia i lettori da solo: no
  on('play', () => { if (P.halt) return; clearTimeout(rest.h); playState(); if (LV.on && !LV.direct && LV.ctx.state !== 'running') LV.ctx.resume().catch(() => {}); levelTell({ hold: false }); });
  d.el.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', () => airplay(d));
  on('playing', () => { airplay(d); lockState(); cueSoon(); });
  on('waiting', () => { if (P.src === 'apple' && !P.fill && !audio.error && audio.currentTime > 0.05 && !audio.ended && !audio.seeking && !document.hidden) refill(); });
  // una pausa che nessuno qui ha chiesto viene dal telefono: un'altra app ha preso l'audio, o si sono staccate le cuffie
  const pause = d.el.pause.bind(d.el); d.el.pause = () => { d.asked = true; P.act = Date.now(); pause(); };
  const play = d.el.play.bind(d.el); d.el.play = () => { d.el.muted = false; P.act = Date.now(); return play(); };
  d.el.addEventListener('ended', () => { P.act = Date.now(); });
  d.el.addEventListener('play', () => { d.asked = false; });
  on('pause', () => { if (!d.asked && !audio.ended && dur() - audio.currentTime > 0.1) { halt(); return; } playState(); rest(); if (!audio.ended && !(H && dur() - audio.currentTime < 0.1)) { unhand(); levelTell({ hold: true }); } });
  on('seeking', () => { unhand(); if (audio.currentTime > 0.05 || !audio.paused) levelTell({ flush: true }); });
  on('ended', () => {
    if (M.stop) M.stop();
    const next = () => { if (P.halt) return; if (P.pos < P.q.length - 1) playAt(P.pos + 1); };
    if (!H) next(); else { const h = H; setTimeout(() => { if (H === h) next(); }, 1500); } // il passaggio è già avviato: se non arriva in fondo, si cambia come prima
  });
  on('loadstart', () => { $('#p-seek').value = '0'; });
  on('timeupdate', () => {
    if (audio.currentTime > 0) P.at = audio.currentTime;
    handSoon();
    const n = dur();
    if (!n || P.seeking) return;
    $('#p-seek').value = String(Math.round(audio.currentTime / n * 1000));
    const mm = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
    $('#p-seek').setAttribute('aria-valuetext', `${mm(audio.currentTime)} ${L('di', 'of')} ${mm(n)}`);
  });
  // file che il browser non sa leggere (es. ogg su Safari) o anteprima non più valida: si avvisa e si passa oltre
  on('error', () => {
    if (P.halt) return;
    if (!audio.getAttribute('src')) return;
    if ((P.src === 'apple' || P.src === 'load') && navigator.onLine === false) { // senza rete non si scorre a vuoto tutta la scaletta: si aspetta
      P.fill = 0; P.wait = P.tok;
      audio.pause(); showPlayer(D.tById.get(P.q[P.pos]), 'wait'); playState();
      setTimeout(again, 15000, P.tok);
      toast(L('Sei senza rete: riprendo da qui appena torna.', 'You are offline: I will pick up from here when the connection is back.'), 5000);
      return;
    }
    const net = (P.src === 'apple' || P.src === 'load') && (audio.error && audio.error.code === 2 || P.at > 0);
    if (net && (P.tries || 0) < 3) { const my = P.tok; setTimeout(() => { if (my === P.tok && audio.error) rescue(); }, 800); } else giveUp();
  });
  // il pre-ascolto dell'altro piatto fa cambiare idea al telefono: finito quello, si ribadisce che cosa sta suonando
  for (const ev of ['play', 'pause', 'loadedmetadata']) d.el.addEventListener(ev, () => {
    if (d.el === audio || audio.paused || P.halt) return;
    if (d.asked && ev === 'pause') hush(d);
    lockState();
  });
  d.el.addEventListener('error', () => { if (d.el !== audio && d.id) { if (navigator.onLine !== false && !(d.el.error && d.el.error.code === 2)) delete U.prev[d.id]; d.id = 0; d.pre = false; } });
  d.el.addEventListener('ended', () => { if (d.el !== audio && d.pre) rewind(d); });
}
/* Safari capisce da solo se si suona o no. Scrivergli playbackState = 'playing' mentre l'altro lettore si è appena fermato gli fa aprire una sessione in più che
   niente chiude, nemmeno la pausa: il telefono crede che si suoni ancora e non cede l'audio, né il microfono, alle altre app (registri di WebKit, 2/1/2027). */
const SAFARI = 'audioSession' in navigator;
/* Safari dice a telefono e auto che cosa si suona guardando l'ultimo lettore toccato, anche se è quello che sta solo caricando il brano dopo: risultava «in pausa»
   mentre si ascoltava. Un lettore muto invece non lo guarda: chi non suona resta muto, e «play» (vedi deckEvents) gli ridà la voce. */
function hush(d) { if (SAFARI) d.el.muted = true; }
function lockState() { // stato e posizione per la schermata di blocco
  if (!('mediaSession' in navigator)) return;
  try {
    if (!SAFARI) navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
    if (dur()) navigator.mediaSession.setPositionState({ duration: dur(), position: Math.min(audio.currentTime, dur()), playbackRate: 1 });
  } catch (e) { /* non supportato */ }
}
// comandi e titolo sulla schermata di blocco del telefono
function mediaSession(t) {
  if (!('mediaSession' in navigator) || !t) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: names(t.artists), album: ((D.rById.get(t.riddim) || {}).name || '') + ' riddim' });
    navigator.mediaSession.setActionHandler('nexttrack', () => playAt(P.pos + 1));
    navigator.mediaSession.setActionHandler('previoustrack', () => playAt(P.pos - 1, -1));
    // con due lettori il telefono può scegliere quello fermo: play e pausa si indirizzano sempre a quello che si sente
    navigator.mediaSession.setActionHandler('play', carryOn);
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('seekto', e => { if (Number.isFinite(e.seekTime)) audio.currentTime = e.seekTime; });
    lockState();
  } catch (e) { /* non supportato */ }
}
function playList(tids, start = 0) {
  if (!tids.length) { toast(L('Nessun brano da ascoltare.', 'No tunes to play.')); return; }
  tids = tids.filter(playable);
  P.miss = 0;
  if (!tids.length) { toast(L('Nessuno di questi brani ha un\'anteprima.', 'None of these tunes has a preview.')); return; }
  const lib = tids.filter(id => LIB.byTune.has(id));
  const from = Math.max(0, start - 50);
  P.q = Object.assign(tids.slice(from, from + 400), { off: from, all: tids.length });
  if (lib.length && start === 0) P.q = Object.assign([...lib, ...tids.filter(id => !LIB.byTune.has(id))].slice(0, 400), { all: tids.length });
  playAt(start - from);
}
function renderQueue() {
  // a che punto siamo: le liste lunghe si caricano a pezzi, ma il conto è sull'elenco intero
  const all = P.q.all || P.q.length;
  $('#p-n').textContent = all > 1 && P.pos >= 0 ? `${(P.q.off || 0) + P.pos + 1} ${L('di', 'of')} ${all}` : '';
  const ql = $('#p-queue');
  ql.start = (P.q.off || 0) + 1;
  ql.innerHTML = P.q.map((id, i) => { const t = D.tById.get(id); return t ? `<li><button type="button" data-qi="${i}" class="${i === P.pos ? 'cur' : ''}"${i === P.pos ? ' aria-current="true"' : ''}>${esc(t.title)} — ${esc(names(t.artists))}</button></li>` : ''; }).join('');
  const cur = ql.querySelector('.cur');
  if (cur && !ql.hidden) cur.scrollIntoView({ block: 'nearest' });
  playState();
}
function playState() {
  const off = audio.paused && !(P.fill && P.fill === P.tok); // mentre aspetta i dati è «in riproduzione»
  $('#p-play').innerHTML = icon(off ? 'play' : 'pause');
  $('#p-play').setAttribute('aria-label', off ? L('Riproduci', 'Play') : L('Pausa', 'Pause'));
  document.body.classList.toggle('playing', !off);
  if (audio.getAttribute('src') && audio.getAttribute('src') !== SILENT) lockState();
}

/* ---------- classifiche ---------- */
const C = sane({ n: 50, style: '', per: '', from: '', to: '', scene: '', crit: 'tunes', pick: 'orig', fam: true }, store.get('chart', {}));
const PERIOD = { '': [0, 0], 1950: [0, 1959], 1960: [1960, 1969], 1970: [1970, 1979], 1980: [1980, 1989], 1990: [1990, 1999], 2000: [2000, 2009], 2010: [2010, 2019], 2020: [2020, 0] };
const CRIT = {
  tunes: { head: ['Brani', 'Tunes'], unit: ['brano', 'brani'], note: ['Più incisi: quanti brani sono stati incisi sul riddim. È la misura più diretta di quanto cantanti e deejay lo hanno usato.', 'Most recorded: how many tunes were cut on the riddim. It is the most direct measure of how much singers and deejays have used it.'] },
  years: { head: ['Anni', 'Years'], unit: ['anno', 'anni'], note: ['Incisi più a lungo: in quanti anni diversi qualcuno ci ha inciso sopra. Premia i classici che tornano e lascia indietro le compilation uscite tutte insieme.', 'Longest running: in how many different years someone recorded on it. It rewards the classics that keep coming back over compilations released all at once.'] },
  pop: { head: ['Ascolti', 'Plays'], unit: ['ascolto', 'ascolti'], note: ['Più ascoltati: la somma degli ascolti registrati da ListenBrainz per i brani del riddim. Misura cosa si ascolta oggi in streaming e nelle collezioni digitali: i vinili mai ristampati restano indietro.', 'Most listened to: total plays recorded by ListenBrainz for the tunes on the riddim. It shows what people stream and play from digital collections today: vinyl that was never reissued falls behind.'] },
  versions: { head: ['Versioni', 'Versions'], unit: ['versione', 'versioni'], note: ['Più rifatti: quante versioni ha avuto il riddim madre, cioè quante volte è stato risuonato in studio. Sono i cosiddetti foundation riddim, quelli di fondazione.', 'Most re-played: how many versions the original riddim has had, that is, how many times it was played again in the studio. These are the so-called foundation riddims.'] }
};
C.who = Number.isInteger((store.get('chart', {}) || {}).who) ? store.get('chart', {}).who : null;
if (!CRIT[C.crit]) C.crit = 'tunes';
if (!(C.per in PERIOD) && C.per !== 'custom') C.per = '';
if (![30, 50, 100].includes(C.n)) C.n = 50;
function yearsOf(r) {
  if (r._yrs == null) { const s = new Set(); for (const t of D.tByRiddim.get(r.id) || []) if (t.year) s.add(t.year); r._yrs = s.size; }
  return r._yrs;
}
function chartMetric(r) {
  if (C.crit === 'years') return yearsOf(r);
  if (C.crit === 'versions') return (D.rById.get(r.root) || r).familyVersions || 0;
  if (C.crit === 'pop') return r.pop || 0;
  return r.tunes;
}
function chartYears() {
  if (C.per === 'custom') {
    let a = +C.from || 0, b = +C.to || 0;
    if (a && b && a > b) [a, b] = [b, a];
    return [a, b];
  }
  return PERIOD[C.per] || [0, 0];
}
function perLabel() {
  if (C.per !== 'custom') { const o = C.per && $(`#c-per option[value="${C.per}"]`); return o ? o.textContent : ''; }
  const [a, b] = chartYears();
  return a && b ? (a === b ? String(a) : `${a}–${b}`) : a ? `${L('dal', 'since')} ${a}` : b ? `${L('fino al', 'up to')} ${b}` : '';
}
// brano da cui partire: quello scelto da te, poi l'originale, poi uno dei tuoi file, poi la prima incisione nota
function keyTune(r, own) {
  const ts = own && own.length ? own : (D.tByRiddim.get(r.id) || []);
  const mine = D.tById.get(U.pick[r.id]);
  if (mine && ts.includes(mine)) return mine;
  const pool = ts.filter(t => !(t.flags & 2));
  return (pool.length ? pool : ts.slice()).sort(tuneOrder)[0];
}
function pickSelect(r, cur) {
  const all = D.tByRiddim.get(r.id) || [];
  const ts = (all.some(t => !(t.flags & 2)) ? all.filter(t => !(t.flags & 2)) : all.slice()).sort(tuneOrder);
  if (cur && !ts.some(t => t.id === cur)) { const c = D.tById.get(cur); if (c) ts.unshift(c); }
  return `<select data-pick="${r.id}" aria-label="${L('Scegli il brano per', 'Choose the tune for')} ${esc(r.name)}">
    ${U.pick[r.id] ? `<option value="">${L('Torna alla scelta automatica', 'Back to the automatic choice')}</option>` : ''}
    ${ts.map(t => `<option value="${t.id}"${t.id === cur ? ' selected' : ''}>${esc(t.title)} — ${esc(names(t.artists) || '?')}${t.year ? ' · ' + t.year : ''}${t.flags & 1 ? L(' · originale', ' · original') : ''}${t.pop ? ' · ' + plur(t.pop, 'ascolto', 'ascolti') : ''}${LIB.byTune.has(t.id) ? ' · ' + inLib() : ''}</option>`).join('')}</select>`;
}
const lib01 = t => LIB.byTune.has(t.id) ? 1 : 0;
// ordine dei brani di un riddim per le classifiche: più ascoltato o originale, poi file in libreria, poi anno
function tuneOrder(a, b) {
  const orig = ((b.flags & 1) - (a.flags & 1)) || lib01(b) - lib01(a) || (a.year || 9999) - (b.year || 9999) || a.id - b.id;
  return C.pick === 'pop' ? ((b.pop || 0) - (a.pop || 0)) || orig : orig;
}
function chartRows() {
  const [from, to] = chartYears();
  const who = C.who != null ? D.P.get(C.who) : null;
  let pool = D.R, mine = null;
  if (who) {
    // riddim su cui la persona ha inciso o che ha prodotto; i suoi brani vengono prima di quelli prodotti
    mine = new Map();
    const add = (rid, t) => { if (!mine.has(rid)) mine.set(rid, []); if (t) mine.get(rid).push(t); };
    for (const t of D.tByArtist.get(who.id) || []) add(t.riddim, t);
    for (const t of D.tByProd.get(who.id) || []) if (!(mine.get(t.riddim) || []).some(x => x.artists.includes(who.id))) add(t.riddim, t);
    for (const rid of D.rByProd.get(who.id) || []) add(rid);
    pool = [...mine.keys()].map(id => D.rById.get(id)).filter(Boolean);
  }
  let list = pool.filter(r => !r.unnamed && r.tunes > 0
    && (!C.style || r.style === C.style) && (!C.scene || r.scene === C.scene)
    && (!from || (r.year && r.year >= from)) && (!to || (r.year && r.year <= to)));
  // con un artista scelto, «più ascoltati» conta gli ascolti dei suoi brani su quel riddim
  for (const r of list) r._m = C.crit === 'pop' && mine ? (mine.get(r.id) || []).reduce((s, t) => s + (t.pop || 0), 0) : chartMetric(r);
  if (C.crit === 'pop') list = list.filter(r => r._m > 0);
  const dedupe = C.fam || C.crit === 'versions';
  list.sort((a, b) => b._m - a._m || (dedupe ? (a.id === a.root ? 0 : 1) - (b.id === b.root ? 0 : 1) : 0) || b.tunes - a.tunes || (a.year || 9999) - (b.year || 9999) || a.name.localeCompare(b.name));
  const out = [], fams = new Set();
  for (const r of list) {
    if (dedupe && fams.has(r.root)) continue;
    fams.add(r.root);
    const t = keyTune(r, mine && mine.get(r.id));
    if (!t) continue;
    out.push({ r, t, m: r._m });
    if (out.length >= C.n) break;
  }
  return { out, who };
}
function chartTitle(who) {
  return [`Top ${C.n}`, C.style && styleName(C.style), perLabel(), C.scene && sceneName(C.scene), who && who.name].filter(Boolean).join(' · ');
}
function writeChart() {
  $$('#c-form [data-n]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === C.n)));
  $('#c-style').value = C.style; $('#c-per').value = C.per; $('#c-scene').value = C.scene; $('#c-crit').value = C.crit; $('#c-pick').value = C.pick;
  $('#c-from').value = C.from; $('#c-to').value = C.to; $('#c-fam').checked = C.fam;
  $('#c-years').hidden = C.per !== 'custom';
  const who = C.who != null ? D.P.get(C.who) : null;
  if (who && document.activeElement !== $('#c-who')) $('#c-who').value = who.name;
}
function renderChart() {
  store.set('chart', C);
  if (/^#classifiche-artista-/.test(location.hash) && location.hash !== '#classifiche-artista-' + C.who) history.replaceState(null, '', '#classifiche');
  const { out, who } = chartRows();
  S.chart = out;
  const cr = CRIT[C.crit];
  const [from, to] = chartYears();
  const late = (from || 0) >= 2011 || C.per === '2010' || C.per === '2020';
  $('#c-note').textContent = L(...cr.note) + (late ? L(' Dopo il 2010 l\'archivio è più rado: per questi anni la classifica è indicativa.', ' After 2010 the archive is thinner: for these years the chart is only indicative.') : '')
    + (C.crit === 'versions' ? L(' Con questo criterio ogni famiglia compare una volta sola.', ' With this ranking each family appears only once.') : '');
  $('#c-fam').disabled = C.crit === 'versions';
  $('#c-mh').textContent = L(...cr.head);
  const title = chartTitle(who);
  $('#c-title').textContent = title;
  $('#c-count').textContent = !out.length ? '' : out.length < C.n ? L(`Con questi filtri trovo ${plur(out.length, 'riddim', 'riddim')}.`, `These filters match ${plur(out.length, 'riddim', 'riddim')}.`) : '';
  $('#c-play').disabled = $('#c-save').disabled = $('#c-copy').disabled = !out.length;
  const inSet = new Set(curSet().items);
  $('#c-list').innerHTML = out.length ? out.map(({ r, t, m }, i) => {
    const e = LIB.byTune.get(t.id);
    const own = LIB.ownByRiddim.get(r.id) || 0;
    const prods = r.producers.slice(0, 2).map(p => esc((D.P.get(p) || {}).name || '')).filter(Boolean).join(', ');
    const flags = (t.flags & 1 ? `<span class="flag o">${L('originale', 'original')}</span>` : '') + (e ? `<span class="flag l">${inLib()}</span>` : '');
    const artists = t.artists.map(a => `<a href="#artista-${a}">${esc((D.P.get(a) || {}).name || '?')}</a>`).join(' & ') || `<span class="m">${unkArtist()}</span>`;
    return `<tr data-t="${t.id}">
      <td class="rk">${i + 1}</td>
      <td class="rd"><a href="#riddim-${r.id}"><b>${esc(r.name)}</b></a> <span class="m nw">· ${r.year || noYear()}</span><br><span class="m">${dot(r.style)} ${esc(styleName(r.style))}${prods ? ' · ' + prods : ''}${own ? ` <span class="own nw">· ${plur(own, 'tuo file', 'tuoi file')}</span>` : ''}</span></td>
      <td class="tn"><b><a class="tt-l" href="#brano-${t.id}">${esc(t.title)}</a></b>${flags}${U.pick[r.id] === t.id ? `<span class="flag p">${L('scelto da te', 'your pick')}</span>` : ''}<br>${artists} <span class="m nw">· ${t.year || noYear()}</span>${t.pop && !(C.crit === 'pop' && t.pop === m) ? ` <span class="m nw">· ${plur(t.pop, 'ascolto', 'ascolti')}</span>` : ''}${who ? '' : `<br><button type="button" class="link small" data-change="${r.id}">${L('Cambia brano', 'Change tune')}</button>`}</td>
      <td class="mt"${m >= 10000 ? ` title="${plur(m, ...cr.unit)}"` : ''}><b>${short(m)}</b><span class="m"> ${noun(m, ...cr.unit)}</span></td>
      <td class="act"><button type="button" class="ib${canPlay(t) === 0 ? ' no' : ''}" data-play="${t.id}" aria-label="${L('Ascolta', 'Play')} ${esc(t.title)}${canPlay(t) === 0 ? L(' (nessuna anteprima)', ' (no preview)') : ''}">${icon('play')}</button>
        <button type="button" class="ib${inSet.has(t.id) ? ' on' : ''}" data-add="${t.id}" aria-pressed="${inSet.has(t.id)}" aria-label="${setLabel(inSet.has(t.id))}">${inSet.has(t.id) ? '✓' : '+'}</button>
        ${ytLink(t, 'ib')}</td></tr>`;
  }).join('') : `<tr><td colspan="5"><div class="empty">${L('Nessun riddim con questi filtri', 'No riddims match these filters')}${who ? ` ${L('per', 'for')} ${esc(who.name)}` : ''}. ${L('Prova ad allargare il periodo o a togliere il genere.', 'Try a wider period or remove the genre.')}</div></td></tr>`;
  if (out.length && !DG.map) discs().then(ytSync);
}
function renderWho() {
  const v = $('#c-who').value;
  const who = C.who != null ? D.P.get(C.who) : null;
  const q = norm(v);
  if (!q || (who && v === who.name)) { $('#c-whosug').innerHTML = ''; return; }
  const ppl = q.length < 2 ? [] : [...D.P.values()].filter(p => p.nt + p.np + p.nr > 0 && p.n.includes(q))
    .sort((a, b) => ((b.n === q) - (a.n === q)) || ((b.n.startsWith(q)) - (a.n.startsWith(q))) || (b.nt + b.np) - (a.nt + a.np)).slice(0, 6);
  $('#c-whosug').innerHTML = ppl.length ? ppl.map(p => `<button type="button" class="chip" data-who="${p.id}">${esc(p.name)} <span class="m">${fmt(p.nt + p.np)}</span></button>`).join('')
    : (q.length >= 2 ? `<span class="m">${L('Nessun artista o produttore con questo nome.', 'No artist or producer with this name.')}</span>` : '');
}
function chartText() {
  return chartTitle(C.who != null ? D.P.get(C.who) : null) + '\n' + S.chart.map(({ r, t }, i) =>
    `${i + 1}. ${names(t.artists) || unkArtist()} – ${t.title} (${t.year || noYear()}) · ${r.name} riddim${r.year && r.year !== t.year ? ' (' + r.year + ')' : ''}`).join('\n');
}
function bindChart() {
  const f = $('#c-form');
  f.addEventListener('submit', e => e.preventDefault());
  f.addEventListener('click', e => {
    const b = e.target.closest('[data-n],[data-who]');
    if (!b) return;
    if (b.dataset.n) C.n = +b.dataset.n;
    else { C.who = +b.dataset.who; $('#c-who').value = (D.P.get(C.who) || {}).name || ''; $('#c-whosug').innerHTML = ''; $('#c-who').blur(); }
    writeChart(); renderChart();
  });
  let deb;
  f.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'c-who') {
      const who = C.who != null ? D.P.get(C.who) : null;
      if (who && e.target.value !== who.name) { C.who = null; renderChart(); }
      clearTimeout(deb); deb = setTimeout(renderWho, 150);
      return;
    }
    C.style = $('#c-style').value; C.scene = $('#c-scene').value; C.crit = $('#c-crit').value; C.pick = $('#c-pick').value; C.fam = $('#c-fam').checked;
    C.per = $('#c-per').value; C.from = $('#c-from').value.trim(); C.to = $('#c-to').value.trim();
    writeChart();
    if (id === 'c-from' || id === 'c-to') { clearTimeout(deb); deb = setTimeout(renderChart, 300); } else renderChart();
  });
  $('#c-who').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const b = $('#c-whosug [data-who]');
    if (b) b.click();
  });
  $('#c-list').addEventListener('click', e => {
    const b = e.target.closest('[data-change]');
    if (!b) return;
    const r = D.rById.get(+b.dataset.change);
    const tr = b.closest('tr');
    b.outerHTML = pickSelect(r, +tr.dataset.t);
    $('select[data-pick]', tr).focus();
  });
  $('#c-list').addEventListener('change', e => {
    const sel = e.target.closest('select[data-pick]');
    if (!sel) return;
    const rid = +sel.dataset.pick;
    if (sel.value) U.pick[rid] = +sel.value; else delete U.pick[rid];
    saveUser(); renderChart();
    toast(sel.value ? L('Brano salvato: lo ritrovi in tutte le classifiche', 'Tune saved: you will find it in every chart') : L('Torno alla scelta automatica', 'Back to the automatic choice'), 2400);
  });
  $('#c-play').addEventListener('click', () => { if (S.chart.length) { P.q = S.chart.map(x => x.t.id); playAt(0); } });
  $('#c-copy').addEventListener('click', () => copyText(chartText(), L('Classifica copiata negli appunti', 'Chart copied to the clipboard')));
  $('#c-save').addEventListener('click', () => {
    if (!S.chart.length) return;
    const name = chartTitle(C.who != null ? D.P.get(C.who) : null) + ' · ' + ($('#c-crit option:checked') || {}).textContent;
    const s = { id: 's' + Date.now(), name, items: S.chart.map(x => x.t.id) };
    U.sets.list.push(s); U.sets.cur = s.id; saveUser();
    toast(L(`Creato il set «${esc(name)}» con ${plur(s.items.length, 'brano', 'brani')}: ora è il set attivo, il tasto + aggiunge lì. <a href="#set">Apri il set</a>`, `Set “${esc(name)}” created with ${plur(s.items.length, 'brano', 'brani')}: it is now the active set, the + button adds there. <a href="#set">Open the set</a>`), 7000);
    renderChart();
  });
}
function initChart() {
  const counts = {};
  for (const r of D.R) if (!r.unnamed) counts[r.style] = (counts[r.style] || 0) + 1;
  $('#c-style').innerHTML = `<option value="">${L('Tutti i generi', 'All genres')}</option>` + Object.keys(D.meta.styles).filter(s => counts[s]).map(s => `<option value="${s}">${esc(styleName(s))}</option>`).join('');
  const sc = new Set(D.R.map(r => r.scene));
  $('#c-scene').innerHTML = `<option value="">${L('Tutte', 'All')}</option>` + Object.keys(D.meta.scenes).filter(s => sc.has(s)).map(s => `<option value="${s}">${esc(sceneName(s))}</option>`).join('');
  if (![30, 50, 100].includes(C.n)) C.n = 50;
  if (C.style && !counts[C.style]) C.style = '';
  writeChart();
}

/* ---------- fonti ---------- */
// numeri grandi in forma breve per la colonna delle classifiche: 1,2 mln, 843 mila
const short = n => n >= 999500 ? dec((Math.round(n / 1e5) / 10).toFixed(1).replace(/\.0$/, '')) + L(' mln', 'M') : n >= 1e4 ? Math.round(n / 1e3) + L(' mila', 'K') : fmt(n);
const longDate = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' }) : d; };
function renderFonti() {
  const m = D.meta;
  const st = {};
  const byYear = {};
  D.R.forEach(r => { st[r.styleAuto] = (st[r.styleAuto] || 0) + 1; if (r.year) byYear[r.year] = (byYear[r.year] || 0) + 1; });
  const o = m.online || {};
  $('#fonti-body').innerHTML = LANG === 'en' ? aboutEn(m, o, st, byYear) : `
    <p class="lead">Riddimario raccoglie ${fmt(m.counts.riddims)} riddim e ${fmt(m.counts.tunes)} brani, aggiornati al ${esc(longDate(m.built))}. I dati vengono dal database <a href="https://riddim-id.com" target="_blank" rel="noopener">Riddim-ID</a>, consultato tramite la sua API pubblica, che ne consente l'uso non commerciale citando la fonte.</p>
    <h2>Le parole del sound system</h2>
    <dl class="gloss">
      <div><dt>Riddim</dt><dd>La base strumentale di un brano, cioè soprattutto basso e batteria. In Giamaica la stessa base viene usata da molti cantanti: è l'idea su cui è costruito questo archivio.</dd></div>
      <div><dt>Version</dt><dd>Il lato B dei 45 giri: la base senza la voce, o quasi. Era ciò che serviva ai deejay per parlarci sopra.</dd></div>
      <div><dt>Dub</dt><dd>La version rielaborata al mixer con eco, riverbero e strumenti che entrano ed escono. King Tubby ne è il maestro riconosciuto.</dd></div>
      <div><dt>Deejay e selector</dt><dd>In Giamaica il deejay è chi parla o canta sul riddim, il toasting; chi sceglie e mette i dischi è il selector.</dd></div>
      <div><dt>Sound system</dt><dd>L'impianto, la squadra che lo porta in giro e la serata stessa. È lì che i riddim si provano davanti al pubblico.</dd></div>
      <div><dt>Juggling</dt><dd>Mettere di seguito brani diversi sullo stesso riddim, senza fermare il ballo.</dd></div>
      <div><dt>Dubplate</dt><dd>Un'incisione unica, fatta apposta per un sound system, spesso con il suo nome nel testo.</dd></div>
      <div><dt>Relick</dt><dd>Un riddim già noto risuonato da capo in studio.</dd></div>
    </dl>
    <p>I colori del sito vengono da qui: rosso, oro e verde sono i colori della bandiera etiope, che il movimento rastafari ha fatto propri insieme al Leone di Giuda, simbolo dell'imperatore Hailé Selassié. Verde, oro e nero sono quelli della bandiera giamaicana. I dischi hanno il foro largo dei 45 giri giamaicani, con l'etichetta del colore del genere.</p>
    <figure class="lionfig"><img src="img/leone.webp" width="900" height="872" loading="lazy" alt=""><figcaption>Il Leone di Giuda di queste pagine è una statua che si trova ad Addis Abeba. L'iscrizione sul basamento dice che fu donata a Tafari Makonnen, il futuro Hailé Selassié, per la sua incoronazione, dalla Compagnia della ferrovia franco-etiopica. Da Ras Tafari viene il nome del movimento.</figcaption></figure>
    <h2>Da dove vengono i dati</h2>
    <p>Riddim-ID nasce nel 2010 dalle raccolte storiche di Pupa Vlado (circa 34.000 brani, sito reggae-riddims.com, fino al 2003) e dal Camphouse Riddim Index di Robert Camphouse (altri 12.000 brani). Da allora è aggiornato e verificato su più fonti: i libri <i>Rhythm Wise</i> di Ray Hurford e Jean Scrivener, <i>Never Grow Old</i> di Rob Chapman sullo Studio One, Discogs, Reggaeville, Jamaica Gleaner e decine di negozi e archivi specializzati.</p>
    <p>Altri archivi controllati: Riddimguide (4.878 riddim, 57.875 brani) si basa sulle stesse raccolte ed è più piccolo; RiddimsWorld dichiara 24.366 riddim ma non consente l'accesso automatico ai dati, quindi non è stato usato.</p>
    <h2>Attribuzioni verificate</h2>
    <p>Ogni brano è assegnato al suo riddim da Riddim-ID. Riddimario confronta queste attribuzioni con due fonti indipendenti: i dischi intitolati a un riddim schedati da MusicBrainz e l'analisi audio di AcousticBrainz, che misura se tempo, note e accordi di un brano somigliano a quelli degli altri sullo stesso riddim.${m.online && m.online.links_ok ? ` Finora ${fmt(m.online.links_ok)} brani sono confermati.${m.online.links_fixed ? ` ${plur(m.online.links_fixed, 'attribuzione è stata corretta', 'attribuzioni sono state corrette')}.` : ' Dove il confronto è possibile non è emerso nessun errore certo.'} ${plur(m.online.links_doubt, 'brano è segnato', 'brani sono segnati')} «da verificare», quasi sempre perché lo stesso disco è schedato su due riddim diversi. Per tutti gli altri non esiste ancora una seconda fonte.` : ''} Se trovi un errore, spunta «Correggi i riddim» nella scheda e sposta il brano: la correzione resta nel tuo browser e nella copia dei tuoi dati.</p>
    <h2>Copertura</h2>
    <p>La copertura è ottima dagli anni Sessanta alla fine degli anni Duemila. Dal 2011 in poi l'archivio è più rado: ci sono i riddim più importanti ma non tutte le uscite digitali minori (riddim schedati: ${[2005, 2010, 2011, 2015, 2020, 2024].map(y => fmt(byYear[y] || 0) + ' nel ' + y).join(', ')}). Sono compresi anche i riddim precedenti al 1960 (mento, calypso e R&B giamaicano) e i riddim soca dei Caraibi.</p>
    <h2>Come è stimato il genere</h2>
    <p>La fonte non indica il genere, quindi Riddimario lo ricava da dati verificabili, e lo segna sempre come stima:</p>
    <table><tr><th>Anno del riddim</th><th>Genere</th></tr>
      <tr><td>fino al 1959</td><td>Mento, calypso e R&amp;B</td></tr><tr><td>1960–1965</td><td>Ska</td></tr><tr><td>1966–1968</td><td>Rocksteady</td></tr><tr><td>1969–1972</td><td>Early reggae</td></tr>
      <tr><td>1973–1979</td><td>Roots reggae (lovers rock quando lo incidono soprattutto cantanti lovers)</td></tr>
      <tr><td>1980–1984</td><td>Early dancehall, oppure roots se lo incidono soprattutto cantanti roots</td></tr>
      <tr><td>1985–1994</td><td>Digital e ragga, oppure one drop e nu roots</td></tr>
      <tr><td>dal 1995</td><td>Dancehall oppure one drop e nu roots</td></tr>
      <tr><td>dal 1975</td><td>Soca, se lo incidono soprattutto artisti di Trinidad, Barbados e delle altre isole della soca</td></tr></table>
    <p>Per gli anni dal 1980 conta chi ci canta sopra: un gruppo di circa 350 artisti di riferimento (da Yellowman a Vybz Kartel per il dancehall, da Burning Spear a Chronixx per il roots) dà la direzione, che poi si estende a tutti gli altri artisti attraverso i riddim che hanno in comune. Il paese di artisti e produttori indica la scena (Giamaica, Regno Unito, Europa, altri Caraibi). Un riddim caraibico è stimato soca solo se lo incidono soprattutto artisti dei paesi della soca e non cantanti reggae: Trinidad e le Isole Vergini hanno anche una scena reggae (Jah Bami, Midnite), e quei riddim restano reggae. Il lovers rock compare in pochi riddim: è quasi sempre fatto di brani originali, non di basi condivise, e la fonte ne raccoglie poco. L'affidabilità della stima è indicata in ogni scheda; puoi correggere il genere dal menu nella scheda, e la correzione resta salvata nel tuo browser.</p>
    <p>Conteggio attuale: ${Object.keys(m.styles).filter(s => st[s]).map(s => `${esc(styleName(s))} ${fmt(st[s])}`).join(', ')}.</p>
    <h2>Riddim madre, versioni e famiglie</h2>
    <p>Un riddim rifatto in studio (relick) è una «versione» del riddim madre: Riddim-ID le collega, e Riddimario le raggruppa in famiglie. Lo Sleng Teng, per esempio, ha 26 versioni e oltre 600 brani in tutto. Con il filtro «Solo riddim madre» l'elenco conta i brani di tutta la famiglia.</p>
    <h2>Classifiche</h2>
    <p>Le classifiche ordinano i riddim con dati misurabili, senza giudizi: <b>più incisi</b> conta i brani incisi sul riddim; <b>incisi più a lungo</b> conta gli anni diversi in cui qualcuno ci ha inciso sopra, e così le compilation uscite tutte nello stesso anno scendono; <b>più rifatti</b> conta le versioni del riddim madre; <b>più ascoltati</b> somma gli ascolti online dei suoi brani (vedi sotto). Per gli anni dal 2011 in poi, dove l'archivio è più rado, sono indicative. Il brano proposto per ogni riddim è l'originale, cioè la prima incisione (o quella segnata come originale dalla fonte), oppure il più ascoltato online, come scegli tu: il più ascoltato a volte è una cover fuori dal reggae; con «Cambia brano» puoi fissare il tuo.</p>
    <h2>Ascolti, BPM e tonalità</h2>
    <p>Gli ascolti vengono da <a href="https://listenbrainz.org" target="_blank" rel="noopener">ListenBrainz</a>, l'archivio aperto della fondazione MetaBrainz che registra cosa ascoltano i suoi utenti da Spotify, dai lettori musicali e da altri servizi. Per ogni brano Riddimario somma gli ascolti delle sue edizioni (album, singolo, ristampe), escluse le versioni remix, live e dub. È un campione: dice cosa si ascolta oggi in digitale, non cosa vendeva in Giamaica negli anni Settanta, e i dischi mai ristampati restano indietro. Pesano molto i successi internazionali (Bob Marley, Sean Paul, Rihanna) e, poiché il pubblico di ListenBrainz è soprattutto europeo, anche artisti come Gentleman e Seeed. Gli ascolti di un brano comprendono le reincisioni dello stesso artista con lo stesso titolo. Le classifiche giamaicane e inglesi di quegli anni non esistono in forma di dati consultabili.</p>
    <p>BPM e tonalità vengono da <a href="https://acousticbrainz.org" target="_blank" rel="noopener">AcousticBrainz</a>, il progetto dell'Universitat Pompeu Fabra e di MetaBrainz che dal 2014 al 2022 ha raccolto milioni di analisi audio, pubblicate come dati liberi (licenza CC0). I brani di un riddim condividono basso e accordi: per questo la tonalità è calcolata sull'insieme dei brani, sommando le note e gli accordi misurati in ognuno, e non brano per brano. Il BPM è il valore attorno a cui si raccolgono più brani, riportato alla fascia tipica del genere (76 e non 152 per un roots). Il valore che scrivi tu nella scheda prevale sempre.</p>
    ${m.online && m.online.gs_tunes ? `<p>Dove AcousticBrainz non arriva, il BPM di ${fmt(m.online.gs_tunes)} brani viene da <a href="https://getsongbpm.com" target="_blank" rel="noopener">GetSongBPM</a> (licenza <a href="https://creativecommons.org/licenses/by/4.0/deed.it" target="_blank" rel="noopener">CC BY 4.0</a>), riportato alla fascia tipica del genere. A volte GetSongBPM misura un'altra incisione, per esempio quella dell'album invece del 45 giri. Per questo ogni valore è confrontato con i brani dello stesso riddim usciti entro due anni: ${fmt(m.online.gs_dropped)} non concordavano e sono stati scartati, ${fmt(m.online.gs_unsure)} non hanno un termine di confronto e portano un punto di domanda. Le sue tonalità coincidono con le nostre solo in tre casi su dieci: sono indicate come probabili quando almeno due brani del riddim concordano, altrimenti come incerte, e non contano nei mix.</p>` : ''}
    <p>I brani mai analizzati mostrano una <b>stima</b>: il tempo degli altri brani dello stesso riddim usciti entro due anni, se almeno sei su dieci concordano. In una prova su 4.078 brani già misurati la stima del BPM era giusta nell'84% dei casi. Dove non ci sono brani vicini o i tempi non concordano, il dato resta vuoto.</p>
    ${m.online && m.online.key_levels ? `<p>Per sapere quanto fidarsi, i brani di ogni riddim sono stati divisi in due metà e la tonalità calcolata su ciascuna: dove il risultato è netto le due metà concordano almeno sette volte su dieci, ed è la tonalità che la scheda chiama affidabile (${fmt(m.online.key_levels[3])} riddim). Per altri ${fmt(m.online.key_levels[2])} è probabile, per ${fmt(m.online.key_levels[1])} incerta e per ${fmt(m.online.key_levels[0])} viene da un solo brano. Tra i riddim compatibili entrano solo le tonalità affidabili. I riddim più longevi sono stati risuonati in tonalità e tempi diversi: lì un solo valore non può valere per tutti i brani.</p>` : ''}
    <p>Quando nessun archivio ha analizzato un brano, Riddimario lo misura mentre ascolti la sua anteprima di Apple Music: restano salvati nel tuo browser solo BPM e tonalità, preceduti dal segno ≈. In una prova su 133 brani il BPM era giusto in 9 casi su 10 e la tonalità in poco più di 6 su 10: per questo la tonalità è segnata con «?» e conta per il mix quando almeno due brani dello stesso riddim concordano. Su iPhone e Safari il browser non lo permette. Dalla pagina Libreria puoi misurare anche i tuoi file senza BPM o tonalità nei tag.</p>
    <p>Per collegare i brani a questi archivi Riddimario confronta artista e titolo con <a href="https://musicbrainz.org" target="_blank" rel="noopener">MusicBrainz</a>, comprese le grafie alternative degli artisti. Se lo stesso artista ha inciso lo stesso titolo su riddim diversi, e non su versioni dello stesso riddim, BPM e tonalità di quel brano non vengono usati, e gli ascolti vanno a uno dei due solo se il titolo o gli artisti dicono quale: altrimenti non vanno a nessuno.${m.online ? ` Copertura al ${esc(longDate(m.online.built))}: ascolti per ${fmt(m.online.tunes_with_listens)} brani e ${fmt(m.online.riddims_with_listens)} riddim, BPM per ${fmt(m.online.riddims_with_bpm)} riddim, tonalità per ${fmt(m.online.riddims_with_key)}.` : ''}</p>
    <p>Deezer pubblica un indice di popolarità per brano, ma le sue condizioni d'uso vietano di salvarne i dati in un archivio: per questo non è usata per gli ascolti. Non è usata nemmeno per le anteprime, che ammette solo dal proprio lettore.</p>
    <h2>Ascolto</h2>
    <p>Il tasto play suona prima i tuoi file, se hai collegato la libreria; altrimenti cerca un'anteprima di 30 secondi nel catalogo Apple Music. Accetta solo la stessa incisione, con titolo e artista uguali e senza remix o versioni dal vivo, e preferisce il disco intitolato al riddim; il lettore scrive da quale disco viene. Spotify, YouTube e SoundCloud non sono interrogati perché richiedono una chiave personale. I tuoi file non lasciano mai il tuo dispositivo. Un controllo fatto in anticipo segna quali brani hanno l'anteprima: quelli senza hanno il tasto play tratteggiato e non entrano nella coda. Riddimario conserva solo questa informazione e il collegamento al brano su Apple Music, mai l'audio. Il volume è uniforme: mentre un brano suona ne misuro la sonorità (norma ITU-R BS.1770) e lo porto allo stesso livello degli altri. Mentre un brano suona, il successivo viene caricato e misurato in silenzio, così è pronto a partire subito e al volume giusto. In questo browser resta solo il livello misurato.</p>
    <h2>Dischi e video</h2>
    <p>Il disco di riferimento nella pagina del brano e i link ai video YouTube vengono dall'archivio mensile di <a href="https://www.discogs.com" target="_blank" rel="noopener">Discogs</a> (dicembre 2026, CC0). L'abbinamento è automatico: stesso titolo, stesso artista e stesso tipo di versione, con precedenza a etichetta e anno uguali e al vinile. Può indicare una ristampa o una raccolta, quindi controlla sempre il disco prima di comprare. I video li hanno collegati gli utenti di Discogs; se uno non è più su YouTube resta la ricerca. Dove manca un abbinamento ci sono solo le ricerche.</p>
    <h2>Set automatici</h2>
    <p>Da un brano di partenza Riddimario propone una scaletta, ragionando sulle singole incisioni: lo stesso riddim del 1968 e del 1991 sono due suoni diversi. Le regole vengono dallo studio di ${fmt(694)} mixtape e CD mixati dell'archivio Discogs: chi seleziona resta quasi sempre sulla stessa incisione (stesso anno nel 95% dei casi) e quando cambia riddim resta vicino per epoca, tempo e produttore. BPM e timbro dei brani vengono da AcousticBrainz. Per non saltare da un genere all'altro non basta l'etichetta «dancehall», che copre sia Luciano sia Bounty Killer: guardo quali artisti stanno negli stessi dischi, i generi assegnati a quei dischi su Discogs e chi altro canta sulla stessa incisione. Ogni brano deve legare con gli ultimi suonati, non solo con quello prima, e l'alternanza tra cantanti e deejay è dosata come nei mixtape. Conta anche come sono registrati i brani: un rocksteady, un digital e un dancehall degli anni '90 suonano diversi anche allo stesso tempo. Il genere di registrazione viene dall'anno, dal suono misurato e, dopo il 1988, dal confronto con riddim one drop e dancehall noti; può sbagliare, soprattutto sulle ristampe. Con «Stesso genere e BPM» entrano solo brani dello stesso genere di registrazione, entro il 2,5% dal tempo di partenza; se non bastano la fascia arriva al 6%, ma il genere non cambia. Negli altri set un passaggio resta entro il 5% di BPM, salvo quando non c'è altra scelta, e tutto il set segue una linea di tempo, epoca e suono. Nei mixtape studiati la tonalità conta poco, ma ascoltando i brani uno dopo l’altro il cambio si sente: perciò si scelgono tonalità uguali o vicine sulla ruota Camelot. La tonalità è quella dell’incisione, ricavata da tutte le registrazioni disponibili; con una sola registrazione è giusta o vicina circa tre volte su quattro, con quattro o più quasi nove su dieci. Il punto interrogativo segna quelle meno sicure. L’energia, da 1 a 10, dice quanto un brano spinge la pista. Il riferimento sono 1.313 brani noti valutati uno per uno da un’intelligenza artificiale in base a ciò che si sa di loro, non all’ascolto; agli altri brani arriva attraverso il suono misurato da AcousticBrainz, la stessa incisione, la voce, il genere e l’epoca. È quindi un’indicazione, non una misura; la tilde (~) segna i brani di cui manca il suono. «Costante» la tiene vicina a quella di partenza, «In crescendo» la fa salire poco per volta, «A ondate» la fa salire e respirare più volte. Il numero di riddim cresce con la lunghezza: circa 4 su 10 brani, 9 su 30, 36 o più su 200, di solito da 2 a 12 brani l’uno, mai tutti uguali. Una serie resta sulla stessa incisione finché ci sono brani; poi può continuare con un’altra versione dello stesso riddim, vicina per anni, genere e suono. Per ska, rocksteady e primo roots le versioni ascoltabili sono poche e le serie restano più corte. «Come una serata» divide il set in capitoli di genere, ognuno con il suo tempo, la sua epoca e il suo picco: segue la pratica dei sound system, perché nei mixtape studiati l’energia resta quasi piatta. Entrano solo i brani di cui conosco il tempo. Se manca l'anno, lo stimo dalla carriera dell'artista. Le anteprime si ascoltano una dopo l'altra, senza mixaggio. È una bozza: l'ultima parola è tua.</p>
    <h2>Le tue aggiunte</h2>
    <p>BPM, tonalità, preferiti, set e correzioni di riddim e genere sono salvati in questo browser. Dalla pagina Libreria puoi farne una copia e ripristinarla altrove.</p>
    <h2>Immagini</h2>
    <p>Il sound system in apertura è un'illustrazione generata con Canva. Le altre immagini sono fotografie a licenza libera, rielaborate come stampe serigrafiche. Leone di Giuda: <a href="https://commons.wikimedia.org/w/index.php?curid=21918840" target="_blank" rel="noopener">A. Davey</a> (<a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>). Giradischi: <a href="https://commons.wikimedia.org/wiki/File:Plattenspieler_Technics_SL-1200MK2.jpg" target="_blank" rel="noopener">Fst76</a> (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>). Due piatti e mixer: <a href="https://commons.wikimedia.org/wiki/File:Turntables_and_mixer.jpg" target="_blank" rel="noopener">Baskoner</a> (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>). Microfono e dischi: rawpixel (CC0). Banco di missaggio: Pixel.la (CC0).</p>
    <h2>Privacy</h2>
    <p>Riddimario non ha account, cookie o strumenti di tracciamento. Il sito è ospitato da GitHub Pages; i caratteri tipografici arrivano da Google Fonts; quando premi play su un brano che non hai in libreria, il titolo e l'artista vengono cercati nel catalogo Apple; per farle partire subito, le anteprime dei brani in coda e quelle di un set aperto si cercano in anticipo; quando apri la pagina o i dettagli di un brano con un video, o ti avvicini al suo tasto YT nelle classifiche, la sua miniatura viene chiesta a YouTube per sapere se il video c'è ancora. Questi servizi ricevono il tuo indirizzo IP, come ogni sito che visiti.</p>`;
}

// la stessa pagina in inglese
function aboutEn(m, o, st, byYear) {
  const a = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  return `
    <p class="lead">Riddimario brings together ${fmt(m.counts.riddims)} riddims and ${fmt(m.counts.tunes)} tunes, updated on ${esc(longDate(m.built))}. The data comes from the ${a('https://riddim-id.com', 'Riddim-ID')} database through its public API, which allows non-commercial use as long as the source is credited.</p>
    <h2>Sound system words</h2>
    <dl class="gloss">
      <div><dt>Riddim</dt><dd>The instrumental backing of a tune, mostly bass and drums. In Jamaica many singers use the same one: that is the idea this archive is built on.</dd></div>
      <div><dt>Version</dt><dd>The B-side of a 45: the backing without the vocal, or nearly so. It gave deejays something to talk over.</dd></div>
      <div><dt>Dub</dt><dd>The version reworked at the mixing desk with echo, reverb and instruments dropping in and out. King Tubby is its acknowledged master.</dd></div>
      <div><dt>Deejay and selector</dt><dd>In Jamaica the deejay is the one who talks or sings over the riddim, known as toasting; the person who picks and plays the records is the selector.</dd></div>
      <div><dt>Sound system</dt><dd>The equipment, the crew that runs it and the dance itself. It is where riddims are tried out in front of a crowd.</dd></div>
      <div><dt>Juggling</dt><dd>Playing different tunes on the same riddim back to back, without stopping the dance.</dd></div>
      <div><dt>Dubplate</dt><dd>A one-off recording made for a particular sound system, often with its name in the lyrics.</dd></div>
      <div><dt>Relick</dt><dd>A known riddim played again from scratch in the studio.</dd></div>
    </dl>
    <p>The colours of the site come from here: red, gold and green are the colours of the Ethiopian flag, which the Rastafari movement took as its own together with the Lion of Judah, the symbol of Emperor Haile Selassie. Green, gold and black are those of the Jamaican flag. The records have the wide centre hole of Jamaican 45s, with a label in the colour of the genre.</p>
    <figure class="lionfig"><img src="img/leone.webp" width="900" height="872" loading="lazy" alt=""><figcaption>The Lion of Judah on these pages is a statue in Addis Ababa. The inscription on its base says it was given to Tafari Makonnen, the future Haile Selassie, for his coronation by the Franco-Ethiopian Railway Company. The movement takes its name from Ras Tafari.</figcaption></figure>
    <h2>Where the data comes from</h2>
    <p>Riddim-ID was born in 2010 from the historic collections of Pupa Vlado (about 34,000 tunes, from the reggae-riddims.com site, up to 2003) and the Camphouse Riddim Index by Robert Camphouse (another 12,000 tunes). Since then it has been updated and checked against several sources: the books <i>Rhythm Wise</i> by Ray Hurford and Jean Scrivener and <i>Never Grow Old</i> by Rob Chapman on Studio One, Discogs, Reggaeville, the Jamaica Gleaner and dozens of specialist shops and archives.</p>
    <p>Other archives considered: Riddimguide (4,878 riddims, 57,875 tunes) is based on the same collections and is smaller; RiddimsWorld lists 24,366 riddims but does not allow automated access to its data, so it was not used.</p>
    <h2>Checked credits</h2>
    <p>Riddim-ID assigns each tune to its riddim. Riddimario compares these credits with two independent sources: records named after a riddim in MusicBrainz, and the AcousticBrainz audio analysis, which measures whether the tempo, notes and chords of a tune resemble those of the others on the same riddim.${o.links_ok ? ` So far ${fmt(o.links_ok)} tunes are confirmed.${o.links_fixed ? ` ${plur(o.links_fixed, 'attribuzione è stata corretta')}.` : ' Where a comparison is possible, no definite error has emerged.'} ${plur(o.links_doubt, 'brano è segnato')} “to be checked”, almost always because the same record is filed under two different riddims. For all the others there is no second source yet.` : ''} If you find a mistake, tick “Correct riddims” on the riddim page and move the tune: the correction stays in your browser and in the copy of your data.</p>
    <h2>Coverage</h2>
    <p>Coverage is excellent from the 1960s to the end of the 2000s. From 2011 onwards the archive is thinner: the most important riddims are there, but not every minor digital release (riddims listed: ${[2005, 2010, 2011, 2015, 2020, 2024].map(y => fmt(byYear[y] || 0) + ' in ' + y).join(', ')}). Riddims from before 1960 (mento, calypso and Jamaican R&amp;B) and Caribbean soca riddims are included too.</p>
    <h2>How the genre is estimated</h2>
    <p>The source does not state the genre, so Riddimario works it out from verifiable data, and always marks it as an estimate:</p>
    <table><tr><th>Year of the riddim</th><th>Genre</th></tr>
      <tr><td>up to 1959</td><td>Mento, calypso and R&amp;B</td></tr><tr><td>1960–1965</td><td>Ska</td></tr><tr><td>1966–1968</td><td>Rocksteady</td></tr><tr><td>1969–1972</td><td>Early reggae</td></tr>
      <tr><td>1973–1979</td><td>Roots reggae (lovers rock when it is mostly recorded by lovers singers)</td></tr>
      <tr><td>1980–1984</td><td>Early dancehall, or roots if it is mostly recorded by roots singers</td></tr>
      <tr><td>1985–1994</td><td>Digital and ragga, or one drop and new roots</td></tr>
      <tr><td>since 1995</td><td>Dancehall, or one drop and new roots</td></tr>
      <tr><td>since 1975</td><td>Soca, if it is mostly recorded by artists from Trinidad, Barbados and the other soca islands</td></tr></table>
    <p>From 1980 on, what counts is who sings on it: a group of about 350 reference artists (from Yellowman to Vybz Kartel for dancehall, from Burning Spear to Chronixx for roots) sets the direction, which then spreads to all the other artists through the riddims they share. The country of artists and producers gives the scene (Jamaica, United Kingdom, Europe, other Caribbean). A Caribbean riddim is estimated as soca only if it is mostly recorded by artists from soca countries and not by reggae singers: Trinidad and the Virgin Islands also have a reggae scene (Jah Bami, Midnite), and those riddims stay reggae. Lovers rock appears on few riddims: it is almost always made of original songs rather than shared backings, and the source holds little of it. How reliable the estimate is appears on every page; you can correct the genre from the menu there, and your correction is saved in your browser.</p>
    <p>Current count: ${Object.keys(m.styles).filter(s => st[s]).map(s => `${esc(styleName(s))} ${fmt(st[s])}`).join(', ')}.</p>
    <h2>Original riddims, versions and families</h2>
    <p>A riddim played again in the studio (a relick) is a “version” of the original riddim: Riddim-ID links them, and Riddimario groups them into families. Sleng Teng, for example, has 26 versions and over 600 tunes in all. With the “Original riddims only” filter the list counts the tunes of the whole family.</p>
    <h2>Charts</h2>
    <p>The charts rank riddims by measurable data, without judgements: <b>most recorded</b> counts the tunes cut on the riddim; <b>longest running</b> counts the different years in which someone recorded on it, so compilations released all in one year drop down; <b>most re-played</b> counts the versions of the original riddim; <b>most listened to</b> adds up the online plays of its tunes (see below). For the years from 2011 on, where the archive is thinner, they are only indicative. The tune suggested for each riddim is the original, that is the first recording (or the one the source marks as original), or the most played online, as you choose: the most played is sometimes a cover from outside reggae; with “Change tune” you can set your own.</p>
    <h2>Plays, BPM and keys</h2>
    <p>Plays come from ${a('https://listenbrainz.org', 'ListenBrainz')}, the open archive of the MetaBrainz Foundation that records what its users listen to on Spotify, music players and other services. For each tune Riddimario adds up the plays of its editions (album, single, reissues), leaving out remixes, live and dub versions. It is a sample: it tells you what people listen to digitally today, not what was selling in Jamaica in the seventies, and records that were never reissued fall behind. International hits weigh heavily (Bob Marley, Sean Paul, Rihanna) and, since the ListenBrainz audience is mostly European, so do artists like Gentleman and Seeed. The plays of a tune include re-recordings by the same artist with the same title. The Jamaican and British charts of those years do not exist as searchable data.</p>
    <p>BPM and keys come from ${a('https://acousticbrainz.org', 'AcousticBrainz')}, the project by Universitat Pompeu Fabra and MetaBrainz that collected millions of audio analyses between 2014 and 2022, released as open data (CC0 licence). The tunes on a riddim share bass and chords: that is why the key is worked out on all the tunes together, adding up the notes and chords measured in each one, rather than tune by tune. The BPM is the value most tunes gather around, brought into the typical range of the genre (76 rather than 152 for a roots tune). The value you type in yourself always wins.</p>
    ${o.gs_tunes ? `<p>Where AcousticBrainz has nothing, the BPM of ${fmt(o.gs_tunes)} tunes comes from ${a('https://getsongbpm.com', 'GetSongBPM')} (${a('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')} licence), brought into the typical range of the genre. GetSongBPM sometimes measures a different recording, for example the album cut instead of the 45. So each value is compared with the tunes on the same riddim released within two years: ${fmt(o.gs_dropped)} did not agree and were discarded, ${fmt(o.gs_unsure)} have nothing to be compared with and carry a question mark. Its keys match ours only three times out of ten: they are shown as likely when at least two tunes on the riddim agree, otherwise as uncertain, and they do not count for mixing.</p>` : ''}
    <p>Tunes that were never analysed show an <b>estimate</b>: the tempo of the other tunes on the same riddim released within two years, if at least six out of ten agree. In a test on 4,078 tunes already measured, the BPM estimate was right 84% of the time. Where there are no tunes close enough, or the tempos disagree, the value is left blank.</p>
    ${o.key_levels ? `<p>To find out how far to trust them, the tunes of each riddim were split into two halves and the key worked out on each: where the result is clear the two halves agree at least seven times out of ten, and that is the key the page calls reliable (${fmt(o.key_levels[3])} riddims). For another ${fmt(o.key_levels[2])} it is likely, for ${fmt(o.key_levels[1])} uncertain, and for ${fmt(o.key_levels[0])} it comes from a single tune. Only reliable keys are used to find compatible riddims. The longest-lived riddims have been played again in different keys and tempos: no single value can hold for all their tunes.</p>` : ''}
    <p>When no archive has analysed a tune, Riddimario measures it while you listen to its Apple Music preview: only BPM and key are saved in your browser, marked with ≈. In a test on 133 tunes the BPM was right 9 times out of 10 and the key a little over 6 out of 10: that is why the key carries a “?” and counts for mixing only when at least two tunes on the same riddim agree. On iPhone and Safari the browser does not allow it. From the Library page you can also measure your own files that have no BPM or key in their tags.</p>
    <p>To link tunes to these archives Riddimario compares artist and title with ${a('https://musicbrainz.org', 'MusicBrainz')}, including alternative spellings of artist names. If the same artist recorded the same title on different riddims, and not on versions of the same one, the BPM and key of that tune are not used, and its plays go to one of the two only if the title or the artists tell which: otherwise they go to neither.${m.online ? ` Coverage on ${esc(longDate(o.built))}: plays for ${fmt(o.tunes_with_listens)} tunes and ${fmt(o.riddims_with_listens)} riddims, BPM for ${fmt(o.riddims_with_bpm)} riddims, keys for ${fmt(o.riddims_with_key)}.` : ''}</p>
    <p>Deezer publishes a popularity index for each tune, but its terms do not allow storing the data in an archive: so it is not used for plays. Nor is it used for previews, which it allows only in its own player.</p>
    <h2>Listening</h2>
    <p>The play button starts with your own files, if you have connected your library; otherwise it looks for a 30-second preview in the Apple Music catalogue. It only accepts the same recording, with matching title and artist and no remixes or live versions, and prefers the record named after the riddim; the player tells you which record it comes from. Spotify, YouTube and SoundCloud are not queried because they require a personal key. Your files never leave your device. Tunes are checked in advance for a preview: those without one have a dashed play button and stay out of the queue. Riddimario keeps only this information and the link to the tune on Apple Music, never the audio. Volume is evened out: while a tune plays I measure its loudness (ITU-R BS.1770) and bring it to the same level as the others. While one tune plays, the next is loaded and measured silently, so it can start at once and at the right volume. Only the measured level stays in this browser.</p>
    <h2>Records and videos</h2>
    <p>The reference record on a tune's page and the links to YouTube videos come from the monthly ${a('https://www.discogs.com', 'Discogs')} data dump (December 2026, CC0). Matching is automatic: same title, same artist and same type of version, giving priority to a matching label and year and to vinyl. It may point to a reissue or a compilation, so always check the record before buying. The videos were linked by Discogs users; if one is no longer on YouTube, the search remains. Where there is no match you only get the searches.</p>
    <h2>Automatic sets</h2>
    <p>From a starting tune, Riddimario suggests a running order, working with individual recordings: the same riddim in 1968 and in 1991 makes two different sounds. The rules come from studying ${fmt(694)} mixtapes and mixed CDs in the Discogs data dump: selectors nearly always stay on the same recording of a riddim (same year 95% of the time) and, when they switch riddims, stay close in era, tempo and producer. BPM and timbre come from AcousticBrainz. The “dancehall” label alone cannot stop a set jumping between genres, since it covers both Luciano and Bounty Killer. So I look at which artists share the same records, the genres given to those records on Discogs, and who else sings on the same recording of a riddim. Each tune has to fit the last few played, not just the one before, and singers and deejays alternate about as often as on the mixtapes. The way tunes were recorded matters too: a rocksteady, a digital and a ’90s dancehall tune sound different even at the same tempo. The recording genre comes from the year, the measured sound and, after 1988, a comparison with known one drop and dancehall riddims; it can be wrong, especially on reissues. “Same genre and BPM” only uses tunes of the same recording genre, within 2.5% of the starting tempo; if there are not enough, the range widens to 6%, but the genre stays the same. In the other sets a switch stays within 5% BPM unless there is no other choice, and the whole set follows one line of tempo, era and sound. On the mixtapes studied key counts for little, but when tunes play one after the other you hear the change, so I pick keys that are the same or close on the Camelot wheel. The key belongs to the recording and comes from every available copy of it; with a single copy it is right or close about three times out of four, with four or more almost nine out of ten. A question mark flags the less certain ones. Energy, from 1 to 10, says how hard a tune pushes the dancefloor. The reference is 1,313 well-known tunes rated one by one by an artificial intelligence from what is known about them, not by listening; the other tunes get theirs through the sound measured by AcousticBrainz, the same recording, the voice, the genre and the era. So it is a guide, not a measurement; a tilde (~) marks tunes whose sound is missing. “Steady” keeps it close to the starting tune, “Building up” raises it little by little, “In waves” lifts it and lets it breathe several times. The number of riddims grows with the length: about 4 for 10 tunes, 9 for 30, 36 or more for 200, usually with 2 to 12 tunes each, never all the same. A run stays on the same recording as long as there are tunes; then it can go on with another version of the same riddim, close in years, genre and sound. For ska, rocksteady and early roots there are few playable versions, so runs stay shorter. “Like a night out” splits the set into chapters by genre, each with its own tempo, era and peak: it follows sound system practice, since on the mixtapes studied the energy stays almost flat. Only tunes with a known tempo are used. When the year is missing, I estimate it from the artist’s career. Previews play one after the other, unmixed. It is a draft: the last word is yours.</p>
    <h2>What you add</h2>
    <p>BPM, keys, favourites, sets and your corrections of riddims and genres are saved in this browser. From the Library page you can save a copy and restore it elsewhere.</p>
    <h2>Images</h2>
    <p>The sound system on the home page is an illustration generated with Canva. The other images are freely licensed photographs, reworked as screenprints. Lion of Judah: <a href="https://commons.wikimedia.org/w/index.php?curid=21918840" target="_blank" rel="noopener">A. Davey</a> (<a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>). Turntable: <a href="https://commons.wikimedia.org/wiki/File:Plattenspieler_Technics_SL-1200MK2.jpg" target="_blank" rel="noopener">Fst76</a> (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>). Two decks and mixer: <a href="https://commons.wikimedia.org/wiki/File:Turntables_and_mixer.jpg" target="_blank" rel="noopener">Baskoner</a> (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>). Microphone and records: rawpixel (CC0). Mixing desk: Pixel.la (CC0).</p>
    <h2>Privacy</h2>
    <p>Riddimario has no accounts, cookies or tracking. The site is hosted on GitHub Pages; the typefaces come from Google Fonts; when you press play on a tune you do not have in your library, its title and artist are looked up in the Apple catalogue; so that they start at once, previews for queued tunes and for an open set are looked up in advance; when you open the page or the details of a tune with a video, or point at its YT button in the charts, its thumbnail is requested from YouTube to check that the video still exists. These services receive your IP address, like any site you visit.</p>`;
}

/* ---------- navigazione ---------- */
function setHeaderVar() { document.documentElement.style.setProperty('--hdr', document.querySelector('header').offsetHeight + 'px'); }
addEventListener('resize', setHeaderVar);
addEventListener('online', () => { S.netBlocked = 0; again(P.tok); });
const VIEW_TITLE = { riddim: ['Riddim', 'Riddims'], artisti: ['Artisti', 'Artists'], classifiche: ['Classifiche', 'Charts'], set: ['Il mio set', 'My set'], libreria: ['Libreria', 'Library'], fonti: ['Fonti', 'About'] };
const HOME_TITLE = () => 'Riddimario · ' + L('Archivio dei riddim reggae, dub e dancehall', 'The archive of reggae, dub and dancehall riddims');
const viewTitle = v => v === 'riddim' ? HOME_TITLE() : `${L(...(VIEW_TITLE[v] || ['', '']))} · Riddimario`;
function show(v) {
  setHeaderVar();
  document.title = viewTitle(v); // le schede lo sostituiscono con il proprio nome
  if (S.view !== v) hideToast();
  if (S.view && S.view !== v) scrollTo(0, 0);
  S.view = v;
  $$('.view').forEach(s => { s.hidden = s.id !== 'v-' + v; });
  $$('#nav a').forEach(a => a.setAttribute('aria-current', a.dataset.v === (v === 'brano' ? 'riddim' : v) ? 'page' : 'false'));
  if (v === 'set') renderSet();
  if (v === 'libreria') renderLibrary();
  if (v === 'fonti') renderFonti();
  if (v === 'classifiche') renderChart();
  if (v === 'artisti' && !S.aList.length) renderPeople();
}
// aperta una scheda: titolo della pagina, fuoco sul nome (per chi usa la tastiera o un lettore di schermo)
// e, sul telefono dove la scheda prende il posto dell'elenco, si parte dall'alto
function focusDetail(sel, suffix) {
  const h1 = $(sel + ' .title');
  if (!h1) return;
  document.title = `${h1.textContent}${suffix} · Riddimario`;
  if (matchMedia('(max-width:900px)').matches) {
    const top = $(sel).getBoundingClientRect().top + scrollY - $('header').offsetHeight - 8;
    scrollTo(0, Math.max(0, top));
  }
  try { h1.focus({ preventScroll: true }); } catch (e) { /* vecchi browser */ }
}
// indirizzo di una scheda che non c'è: lo si dice e si torna all'elenco
function lost(hash, msg) { history.replaceState(null, '', hash || location.pathname + location.search); S.prevHash = hash.slice(1); toast(msg, 6000); }
function route() {
  let h = location.hash.slice(1);
  try { h = decodeURIComponent(h); } catch (e) { /* indirizzo malformato: lo uso così com'è */ }
  let m;
  const prev = S.prevHash; S.prevHash = h;
  S.backable = false;
  // dalla pagina di un brano si torna indietro esattamente dov'eri nell'elenco
  const tune = /^brano-/;
  if (tune.test(h) && !tune.test(prev || '') && S.view) S.from = { h: prev, view: S.view, y: scrollY, title: document.title };
  else if (S.from && S.from.h === h && tune.test(prev || '')) {
    const f = S.from; S.from = null;
    show(f.view); document.title = f.title;
    if (f.view === 'riddim' && S.curR) renderTunes();
    scrollTo(0, f.y); requestAnimationFrame(() => scrollTo(0, f.y));
    return;
  }
  if ((m = h.match(/^riddim-(\d+)$/))) { S.backable = prev === '' && S.view === 'riddim'; show('riddim'); openRiddim(+m[1]); focusDetail('#r-detail', ' riddim'); if (!D.rById.has(+m[1])) lost('', L('Questo riddim non esiste: ecco l\'archivio completo.', 'This riddim does not exist: here is the full archive.')); }
  else if ((m = h.match(/^artista-(\d+)$/))) { S.backable = prev === 'artisti'; show('artisti'); openPerson(+m[1]); focusDetail('#a-detail', ''); if (!D.P.has(+m[1])) lost('#artisti', L('Questa scheda non esiste: cerca un nome nell\'elenco.', 'This page does not exist: search for a name in the list.')); }
  else if ((m = h.match(/^brano-(\d+)$/))) { show('brano'); openTune(+m[1]); scrollTo(0, 0); if (S.curT) focusDetail('#t-detail', ' · ' + names(D.tById.get(S.curT).artists)); else { lost('', L('Questo brano non esiste: ecco l\'archivio completo.', 'This tune does not exist: here is the full archive.')); show('riddim'); openRiddim(null); } }
  else if ((m = h.match(/^classifiche(?:-artista-(\d+))?$/))) {
    if (m[1] && D.P.has(+m[1])) {
      Object.assign(C, { who: +m[1], style: '', per: '', from: '', to: '', scene: '' });
      $('#c-who').value = D.P.get(C.who).name; $('#c-whosug').innerHTML = ''; writeChart();
    }
    show('classifiche');
  }
  else if (['artisti', 'set', 'libreria', 'fonti'].includes(h)) { show(h); if (h === 'artisti') { S.curP = null; openPerson(null); $$('#a-list a[aria-current="true"]').forEach(a => a.setAttribute('aria-current', 'false')); } }
  else { show('riddim'); S.curR = null; openRiddim(null); }
}

/* ---------- apertura, suggerimenti di ricerca, lingua ---------- */
function renderHero() {
  const ys = D.R.map(r => r.year).filter(Boolean);
  $('#hero-sub').textContent = L(`${fmt(D.R.length)} riddim e ${fmt(D.T.length)} brani dal ${Math.min(...ys)} a oggi. Cerca una base, scopri chi ci ha cantato, ascolta e prepara il set.`,
    `${fmt(D.R.length)} riddims and ${fmt(D.T.length)} tunes from ${Math.min(...ys)} to today. Find a riddim, see who voiced it, listen and build your set.`);
  const top = ['Real Rock', 'Sleng Teng', 'Stalag', 'Satta Massagana', 'Diwali'].map(n => D.R.filter(r => r.name === n).sort((a, b) => b.tunes - a.tunes)[0]).filter(Boolean);
  $('#tryit').innerHTML = `<span>${L('Per cominciare:', 'Start with:')}</span> ` + top.map(r => `<a href="#riddim-${r.id}">${esc(r.name)}</a>`).join(' ');
}
const SUG = { i: -1 };
function closeSug() { const b = $('#f-sug'), q = $('#f-q'); SUG.i = -1; b.hidden = true; b.innerHTML = ''; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); }
// prime corrispondenze mentre si scrive: riddim, artisti, brani. Invio senza sceglierne una mostra tutti i risultati
function suggest() {
  const q = norm($('#f-q').value), box = $('#f-sug');
  if (q.length < 2) return closeSug();
  const ws = qWords(q), rank = n => n === q ? 3 : n.startsWith(q) ? 2 : (' ' + n).includes(' ' + q) ? 1 : 0;
  const best = (list, name, key, max, weight) => list.filter(x => name(x).includes(q) || hasAll(ws, name(x))).sort((a, b) => rank(key(b)) - rank(key(a)) || weight(b) - weight(a)).slice(0, max);
  const rs = best(D.R.filter(r => !r.unnamed), r => r.n, r => r.nn, 5, r => r.tunes);
  const ps = best([...D.P.values()].filter(p => p.nt + p.np > 0 && !p.name.startsWith('[')), p => p.n, p => p.n, 3, p => p.nt + p.np);
  const ts = best(D.T, t => t.tn, t => t.tn, 4, t => (t.pop || 0) + (t.flags & 1 ? 1 : 0));
  const row = (href, lead, name, sub) => `<li role="option" aria-selected="false" data-go="${href}">${lead}<span><b>${esc(name)}</b> <span class="m">${sub}</span></span></li>`;
  const html = rs.map(r => row(`#riddim-${r.id}`, disc(r.style), r.name, `${L('riddim', 'riddim')} · ${r.year || noYear()} · ${plur(r.tunes, 'brano', 'brani')}`)).join('')
    + ps.map(p => row(`#artista-${p.id}`, '<span class="who" aria-hidden="true"></span>', p.name, `${L('artista', 'artist')} · ${plur(p.nt + p.np, 'brano', 'brani')}`)).join('')
    + ts.map(t => row(`#brano-${t.id}`, '<span class="note" aria-hidden="true">♪</span>', t.title, `${esc(names(t.artists) || unkArtist())} · ${L('su', 'on')} ${rName(t.riddim)}`)).join('');
  if (!html) return closeSug();
  box.innerHTML = html + `<li role="option" aria-selected="false" data-go="" class="all">${L('Vedi tutti i risultati', 'See all results')} ↓</li>`;
  $$('li', box).forEach((li, i) => { li.id = 'sg' + i; });
  SUG.i = -1; box.hidden = false; $('#f-q').setAttribute('aria-expanded', 'true'); $('#f-q').removeAttribute('aria-activedescendant');
}
function moveSug(d) {
  const it = $$('#f-sug li');
  if (!it.length) return;
  SUG.i = SUG.i < 0 && d < 0 ? it.length - 1 : (SUG.i + d + it.length) % it.length;
  it.forEach((li, i) => li.setAttribute('aria-selected', String(i === SUG.i)));
  $('#f-q').setAttribute('aria-activedescendant', it[SUG.i].id);
  it[SUG.i].scrollIntoView({ block: 'nearest' });
}
function goResults() {
  closeSug(); toList(); refresh();
  $('#f-q').blur(); setTimeout(() => scrollToEl($('#r-count'), !matchMedia('(prefers-reduced-motion:reduce)').matches), 60);
}
function goSug(li) {
  if (!li.dataset.go) return goResults();
  // si va alla scheda scelta e la ricerca scritta a metà non resta come filtro dell'elenco
  closeSug(); F.q = ''; writeFilters(); refresh(); $('#f-q').blur();
  if (location.hash === li.dataset.go) route(); else location.hash = li.dataset.go;
}
// cambio di lingua senza ricaricare: la musica non si ferma e la pagina resta dov'è
function setLang(k) {
  if (k === LANG || !['it', 'en'].includes(k)) return;
  LANG = k; store.set('lang', k);
  if (/[?&]lang=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  applyLang();
  if (!S.ready) return;
  hideToast(); closeSug();
  const y = scrollY, keep = {};
  for (const id of ['d-tq', 'd-tkind', 'd-tsort']) keep[id] = ($('#' + id) || {}).value;
  const famOn = ($('#d-tfam') || {}).checked;
  D.R.forEach(r => { if (r.un !== undefined) nameRiddim(r); });
  renderHero(); renderLegend(); writeFilters(); initChart(); renderTimeline(); renderList(true); markToggle(); renderPeople();
  if (!LIB_BUSY) { $('#l-status').textContent = ''; }
  renderLibrary();
  openRiddim(S.curR, true);
  for (const id in keep) if ($('#' + id) && keep[id]) $('#' + id).value = keep[id];
  if (famOn && $('#d-tfam')) $('#d-tfam').checked = true;
  if (S.curR) renderTunes();
  openPerson(S.curP, true);
  show(S.view);
  if (S.view === 'brano') openTune(S.curT);
  const h1 = S.view === 'riddim' && S.curR ? $('#r-detail .title') : S.view === 'artisti' && S.curP ? $('#a-detail .title') : S.view === 'brano' ? $('#t-detail .title') : null;
  if (h1) document.title = `${h1.textContent}${S.view === 'riddim' ? ' riddim' : S.view === 'brano' ? ' · ' + names(D.tById.get(S.curT).artists) : ''} · Riddimario`;
  if (!$('#player').hidden) showPlayer(D.tById.get(P.q[P.pos]), P.src, P.tap);
  setHeaderVar(); scrollTo(0, y);
}
const shareRiddim = r => shareLink('#riddim-' + r.id, `${r.name} riddim · Riddimario`);
async function shareLink(hash, title) {
  const url = location.href.split(/[?#]/)[0] + hash;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  copyText(url, L('Link copiato: incollalo dove vuoi', 'Link copied: paste it anywhere'));
}

/* ---------- eventi ---------- */
function bind() {
  let deb;
  $('#filters').addEventListener('input', () => { toList(); refresh(); });
  $('#filters').addEventListener('change', e => { if (e.target.tagName === 'SELECT') toList(); });
  $('#filters').addEventListener('submit', e => e.preventDefault());
  $('#f-toggle').addEventListener('click', () => {
    const open = $('#filters').classList.toggle('open');
    $('#f-toggle').setAttribute('aria-expanded', String(open));
  });
  const fq = $('#f-q');
  fq.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { toList(); refresh(); if (document.activeElement === fq) suggest(); }, 160); });
  // sul telefono: il campo sale in cima così i suggerimenti restano visibili sopra la tastiera
  fq.addEventListener('focus', () => { if (narrow()) setTimeout(() => scrollToEl($('.search'), true), 300); if (fq.value) suggest(); });
  fq.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== fq) closeSug(); }, 150));
  fq.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if ($('#f-sug').hidden) suggest(); moveSug(e.key === 'ArrowDown' ? 1 : -1); return; }
    if (e.key === 'Escape' && !$('#f-sug').hidden) { e.preventDefault(); closeSug(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault(); clearTimeout(deb);
    const li = SUG.i >= 0 && $$('#f-sug li')[SUG.i];
    if (li) goSug(li); else goResults();
  });
  $('#f-sug').addEventListener('pointerdown', e => e.preventDefault()); // il campo non perde il fuoco prima del clic
  $('#f-sug').addEventListener('click', e => { const li = e.target.closest('li'); if (li) { clearTimeout(deb); goSug(li); } });
  $('#f-styles').addEventListener('click', e => {
    const b = e.target.closest('.chip');
    if (!b) return;
    const s = b.dataset.s;
    if (s === '_fav') F.fav = !F.fav;
    else F.styles = F.styles.includes(s) ? F.styles.filter(x => x !== s) : [...F.styles, s];
    toList(); writeFilters(); refresh();
  });
  $('#f-reset').addEventListener('click', () => {
    Object.assign(F, { q: '', where: 'all', from: '', to: '', scene: '', min: 1, sort: 'tunes', styles: [], fam: false, unnamed: false, own: false, fav: false, bmin: '', bmax: '', key: '', kmode: 'compat', kall: false });
    toList(); writeFilters(); refresh();
  });
  $('#tl').addEventListener('keydown', e => {
    const b = e.target.closest('button'), step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -999, End: 999 }[e.key];
    if (!b || !step) return;
    e.preventDefault();
    const all = $$('#tl button'), to = all[Math.max(0, Math.min(all.length - 1, all.indexOf(b) + step))];
    b.tabIndex = -1; to.tabIndex = 0; to.focus();
  });
  $('#tl').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const y = b.dataset.y;
    if (F.from === y && F.to === y) { F.from = ''; F.to = ''; } else { F.from = y; F.to = y; }
    toList(); writeFilters(); refresh();
    $('#r-count').scrollIntoView({ block: 'nearest' });
  });
  $('#r-more').addEventListener('click', () => { S.page += 300; renderList(true); });

  document.addEventListener('click', async e => {
    if (e.target.closest('[data-undo]')) {
      const u = S.undo, s = u && U.sets.list.find(x => x.id === u.set);
      if (s && !s.items.includes(u.id)) { s.items.splice(Math.min(u.i, s.items.length), 0, u.id); saveUser(); if (S.view === 'set') renderSet(); }
      S.undo = null; hideToast(); return;
    }
    if (e.target.closest('#toast')) { hideToast(); return; }
    if (e.target.closest('[data-clearyear]')) { F.from = ''; F.to = ''; writeFilters(); refresh(); return; }
    const fx = e.target.closest('[data-fix]');
    if (fx) { openFix(+fx.dataset.fix); return; }
    const mo = e.target.closest('[data-more]');
    if (mo) { toggleMore(+mo.dataset.more); return; }
    const el = e.target.closest('[data-play],[data-add],[data-back],[data-sadd],[data-sp],[data-su],[data-sd],[data-sx],[data-qi]');
    if (!el) return;
    if (el.dataset.play) {
      const tid = +el.dataset.play;
      const row = el.closest('tbody');
      const ids = row ? $$('tr[data-t]', row).map(tr => +tr.dataset.t) : [tid];
      const q = ids.filter(id => id === tid || playable(id)); // i brani senza anteprima non entrano nella coda
      const start = Math.max(0, q.indexOf(tid)), from = Math.max(0, start - 50);
      P.q = Object.assign(q.slice(from, from + 400), { off: from, all: q.length }); P.miss = 0; playAt(start - from);
    } else if (el.dataset.add) {
      const added = toggleInSet(+el.dataset.add);
      el.classList.toggle('on', added); el.textContent = added ? '✓' : '+';
      el.setAttribute('aria-pressed', String(added)); el.setAttribute('aria-label', setLabel(added));
      toast(added ? `${L('Aggiunto a', 'Added to')} ${quot(esc(curSet().name))}` : L('Tolto dal set', 'Removed from the set'), 1800);
    } else if (el.dataset.back !== undefined) {
      if (S.backable) { history.back(); return; }
      history.pushState(null, '', S.view === 'artisti' ? '#artisti' : '#');
      if (S.view === 'artisti') { S.curP = null; openPerson(null); } else { S.curR = null; openRiddim(null); }
    } else if (el.dataset.sadd) {
      toggleInSet(+el.dataset.sadd); renderSet();
    } else if (el.dataset.sp !== undefined) {
      const items = curSet().items, tid = items[+el.dataset.sp];
      P.q = items.filter(id => id === tid || playable(id)); P.miss = 0; playAt(P.q.indexOf(tid));
    } else if (el.dataset.su !== undefined || el.dataset.sd !== undefined) {
      const it = curSet().items;
      const i = +(el.dataset.su ?? el.dataset.sd), j = el.dataset.su !== undefined ? i - 1 : i + 1;
      if (j >= 0 && j < it.length) {
        [it[i], it[j]] = [it[j], it[i]]; saveUser(); renderSet();
        const again = $(`#s-list [${el.dataset.su !== undefined ? 'data-su' : 'data-sd'}="${j}"]`) || $(`#s-list [data-sp="${j}"]`);
        if (again) again.focus();
      }
    } else if (el.dataset.sx !== undefined) {
      const s = curSet(), i = +el.dataset.sx, id = s.items[i], t = D.tById.get(id);
      s.items.splice(i, 1); saveUser(); renderSet();
      S.undo = { set: s.id, i, id };
      toast(`${L(`Tolto ${t ? '«' + esc(t.title) + '»' : 'il brano'} dal set.`, `Removed ${t ? '“' + esc(t.title) + '”' : 'the tune'} from the set.`)} <button type="button" class="link" data-undo>${L('Annulla', 'Undo')}</button>`, 6000);
    } else if (el.dataset.qi !== undefined) playAt(+el.dataset.qi);
  });

  // correzione del riddim di un brano
  const applyFix = rid => {
    const tid = +$('#fix').dataset.t, t = D.tById.get(tid), from = t.riddim;
    if ($('#fix').close) $('#fix').close(); else $('#fix').removeAttribute('open');
    moveTune(tid, rid);
    toast(from === t.riddim ? L('Il brano è già su questo riddim.', 'The tune is already on this riddim.') : `${quot(esc(t.title))} ${L('ora è su', 'is now on')} <a href="#riddim-${t.riddim}">${rName(t.riddim)}</a>.`);
    if (S.curR && S.view === 'riddim') { const y = scrollY; openRiddim(S.curR); scrollTo(0, y); }
    if (S.view === 'artisti' && S.curP) openPerson(S.curP);
    if (S.view === 'brano' && S.curT) { const y = scrollY; openTune(S.curT); scrollTo(0, y); }
    if (S.view === 'set') renderSet();
    renderList(true);
    const back = $(`#v-${S.view} [data-fix="${tid}"]`) || $(`#v-${S.view} .title`);
    if (back) back.focus({ preventScroll: true });
  };
  $('#fix-q').addEventListener('input', e => fixList(fixSearch(e.target.value)));
  $('#fix-q').addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  $('#fix-l').addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) applyFix(+b.dataset.to); });
  $('#fix-back').addEventListener('click', () => applyFix(0));

  // scheda riddim
  $('#r-detail').addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'd-tfix') { S.fixing = e.target.checked; renderTunes(); }
    if (id === 'd-tq' || id === 'd-tkind' || id === 'd-tsort' || id === 'd-tfam') renderTunes();
    if (/^d-t(q|kind|sort|fam)$/.test(id)) tunesTop();
    if (id === 'd-bpm' || id === 'd-key') {
      const rid = S.curR;
      const u = U.rk[rid] || {};
      if (id === 'd-bpm') u.b = e.target.value.trim(); else u.k = e.target.value.trim();
      if (u.b || u.k) U.rk[rid] = u; else delete U.rk[rid];
      saveUser();
      clearTimeout(bind.mixT); bind.mixT = setTimeout(() => {
        if (S.curR !== rid) return;
        const note = $('#r-detail .mix .note');
        if (note) note.innerHTML = mixNote(riddimMix(rid), u);
        renderCompat(rid); renderList(true);
      }, 300);
    }
    if (id === 'd-style') {
      const r = D.rById.get(S.curR);
      if (e.target.value === r.styleAuto) delete U.styleFix[r.id]; else U.styleFix[r.id] = e.target.value;
      r.style = e.target.value; saveUser(); renderLegend(); writeFilters(); renderTimeline(); renderList(true);
      const badge = e.target.closest('.stylebadge'); const dt = badge && badge.querySelector('.dot');
      if (dt) dt.outerHTML = dot(r.style);
    }
  });
  $('#r-detail').addEventListener('click', e => {
    const r = D.rById.get(S.curR);
    if (!r) return;
    if (e.target.id === 'd-fav') {
      if (U.fav.has(r.id)) U.fav.delete(r.id); else U.fav.add(r.id);
      saveUser();
      const on = U.fav.has(r.id);
      e.target.textContent = favLabel(on); e.target.setAttribute('aria-pressed', String(on));
      if (F.fav) renderTimeline();
      renderList(true);
    } else if (e.target.id === 'd-totunes') {
      scrollToEl($('.tunes-h'), calm());
    } else if (e.target.closest('#d-tpv')) {
      const x = $('#d-jump').scrollLeft;
      S.pvOnly = !S.pvOnly; renderTunes(); $('#d-jump').scrollLeft = x; $('#d-tpv').focus({ preventScroll: true }); tunesTop();
    } else if (e.target.id === 'd-topt') {
      const on = $('#d-tools').classList.toggle('open');
      e.target.setAttribute('aria-expanded', String(on));
    } else if (e.target.closest('[data-jump]')) {
      const g = $('#g-' + e.target.closest('[data-jump]').dataset.jump);
      if (g) scrollTo({ top: g.getBoundingClientRect().top + scrollY - toolsBottom(), behavior: 'auto' });
    } else if (e.target.closest('#d-share')) {
      shareRiddim(r);
    } else if (e.target.closest('#d-playall,#d-play')) {
      playList(detailTunes().ts.map(t => t.id));
    } else if (e.target.id === 'd-addall') {
      const s = curSet();
      let n = 0;
      detailTunes().ts.forEach(t => { if (!s.items.includes(t.id)) { s.items.push(t.id); n++; } });
      saveUser(); renderTunes(); toast(n ? `${plur(n, 'brano aggiunto', 'brani aggiunti')} ${L('a', 'to')} ${quot(esc(s.name))}` : `${L('Questi brani sono già tutti in', 'These tunes are all already in')} ${quot(esc(s.name))}`);
    } else if (e.target.id === 'd-m3u') {
      exportM3U(detailTunes().ts.map(t => t.id), r.name + ' riddim');
    }
  });

  // pagina del brano
  $('#t-detail').addEventListener('click', e => {
    const t = D.tById.get(S.curT);
    if (!t) return;
    if (e.target.id === 't-set') {
      const added = toggleInSet(t.id);
      e.target.textContent = added ? '✓ ' + L('Nel set', 'In the set') : '+ ' + setLabel(false);
      e.target.setAttribute('aria-pressed', String(added));
      toast(added ? `${L('Aggiunto a', 'Added to')} ${quot(esc(curSet().name))}` : L('Tolto dal set', 'Removed from the set'), 1800);
    } else if (e.target.id === 't-gen') { gStart(t.id); gOpen(true); location.hash = 'set'; gMake(true);
    } else if (e.target.closest('#t-share')) shareLink('#brano-' + t.id, `${t.title} — ${names(t.artists)} · Riddimario`);
  });

  // artisti
  let adeb;
  $('#a-q').addEventListener('input', () => { clearTimeout(adeb); adeb = setTimeout(renderPeople, 180); });

  // set
  setupGen();
  $('#s-pick').addEventListener('change', e => { U.sets.cur = e.target.value; saveUser(); renderSet(); });
  $('#s-new').addEventListener('click', async () => {
    const name = await ask(L('Nome del nuovo set', 'Name of the new set'), L('Serata ', 'Session ') + new Date().toLocaleDateString(loc()));
    if (!name) return;
    const id = 's' + Date.now();
    U.sets.list.push({ id, name, items: [] }); U.sets.cur = id; saveUser(); renderSet();
  });
  $('#s-rename').addEventListener('click', async () => {
    const s = curSet();
    const name = await ask(L('Nuovo nome del set', 'New name for the set'), s.name);
    if (name) { s.name = name; saveUser(); renderSet(); }
  });
  $('#s-del').addEventListener('click', async () => {
    const s = curSet();
    if (!(await ask(L(`Eliminare il set «${s.name}» con ${plur(s.items.length, 'brano', 'brani')}?`, `Delete the set “${s.name}” with ${plur(s.items.length, 'brano', 'brani')}?`), '', false, L('Elimina', 'Delete')))) return;
    U.sets.list = U.sets.list.filter(x => x.id !== s.id);
    if (!U.sets.list.length) U.sets.list.push({ id: 's1', name: L('Il mio set', 'My set'), items: [] });
    U.sets.cur = U.sets.list[0].id; saveUser(); renderSet();
  });
  $('#s-play').addEventListener('click', () => { const it = curSet().items; if (it.length) { P.q = it.slice(); playAt(0); } else toast(L('Il set è vuoto.', 'The set is empty.')); });
  $('#s-m3u').addEventListener('click', () => { if (!curSet().items.length) return toast(L('Il set è vuoto.', 'The set is empty.')); exportM3U(curSet().items, curSet().name); });
  $('#s-txt').addEventListener('click', () => { if (!curSet().items.length) return toast(L('Il set è vuoto.', 'The set is empty.')); copyText(setText()); });
  $('#x-copy').addEventListener('click', () => { const ts = setTunes(); if (ts.length) copyText(importText(ts), L(`${plur(ts.length, 'brano copiato', 'brani copiati')}: ora incolla l'elenco in TuneMyMusic.`, `${ts.length} tunes copied: now paste the list into TuneMyMusic.`)); });
  $('#x-csv').addEventListener('click', exportCSV);
  for (const [box, which] of [['#g-res', 'gen'], ['#s-list', 'set']]) {
    $(box).addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('.gb')) GB[which][d.open ? 'add' : 'delete'](+d.dataset.rid); }, true);
    $(box).addEventListener('click', e => {
      const b = e.target.closest('[data-gball]');
      if (!b) return;
      const open = $$('.gb', $(box)).some(d => !d.open);
      $$('.gb', $(box)).forEach(d => { d.open = open; GB[which][open ? 'add' : 'delete'](+d.dataset.rid); });
      b.textContent = open ? L('Chiudi tutti i riddim', 'Close all riddims') : L('Apri tutti i riddim', 'Open all riddims');
    });
  }
  let dragI = null;
  $('#s-list').addEventListener('dragstart', e => { const li = e.target.closest('li'); if (!li) return; dragI = +li.dataset.i; li.classList.add('drag'); try { e.dataTransfer.setData('text/plain', String(dragI)); e.dataTransfer.effectAllowed = 'move'; } catch (err) { /* vecchi browser */ } });
  $('#s-list').addEventListener('dragover', e => e.preventDefault());
  $('#s-list').addEventListener('drop', e => {
    e.preventDefault();
    const li = e.target.closest('li');
    if (!li || dragI == null) return;
    const to = +li.dataset.i, it = curSet().items;
    const [x] = it.splice(dragI, 1); it.splice(to, 0, x);
    dragI = null; saveUser(); renderSet();
  });
  $('#s-list').addEventListener('dragend', () => { dragI = null; renderSet(); });

  // libreria
  // Telefoni e tablet senza scelta della cartella (Android, iPhone): un solo pulsante che apre la scelta dei file audio
  if (!window.showDirectoryPicker && matchMedia('(pointer:coarse)').matches) {
    const inp = $('#l-dir2');
    inp.removeAttribute('webkitdirectory'); inp.setAttribute('accept', 'audio/*,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav,.aif,.aiff');
    $('#l-dir').hidden = true;
    setBoth($('#l-dir2t'), 'Scegli i file musicali', 'Choose your music files');
    setBoth($('#l-phone'), 'Sul telefono scegli i file musicali, anche tanti insieme; la cartella intera si collega dal computer.', 'On a phone, choose the music files, as many as you like; a whole folder can only be connected from a computer.');
  }
  $('#l-dir').addEventListener('click', pickDir);
  $('#l-meas').addEventListener('click', () => { if (M.run) { M.halt = true; return; } libTask(measureLibrary); });
  $('#l-dir2').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) pickDirFallback(fs); });
  $('#l-rb').addEventListener('change', e => { if (e.target.files[0]) importRekordbox(e.target.files[0]); e.target.value = ''; });
  $('#l-root').addEventListener('change', e => store.set('root', e.target.value.trim()));
  $('#l-clear').addEventListener('click', async () => {
    if (!(await ask(L('Dimenticare la libreria collegata? I file sul disco non vengono toccati.', 'Forget the connected library? The files on your disk are not touched.'), '', false, L('Dimentica', 'Forget')))) return;
    LIB.byTune.clear(); LIB.unmatched = []; LIB.rbUnmatched = []; LIB.files.clear(); LIB.dir = null; LIB.total = 0; LIB.rbTotal = 0; LIB.scanned = '';
    await idb.del('lib'); await idb.del('dir'); recomputeOwn();
    $('#l-status').textContent = L('Libreria dimenticata.', 'Library forgotten.'); renderLibrary(); renderList(true);
  });
  $('#d-export').addEventListener('click', async () => {
    const data = { app: 'Riddimario', saved: new Date().toISOString(), fav: [...U.fav], rk: U.rk, styleFix: U.styleFix, pick: U.pick, tfix: U.tfix, an: U.an, sets: U.sets, root: store.get('root', '') };
    const ok = await saveFile(L('riddimario-miei-dati.json', 'riddimario-my-data.json'), JSON.stringify(data, null, 1), 'application/json');
    if (!ok) copyText(JSON.stringify(data));
  });
  $('#d-import').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'Riddimario') throw new Error('formato');
      const sets = cleanSets(d.sets && d.sets.list).map(x => ({ ...x, items: x.items.filter(id => D.tById.has(id)) })), nSets = sets.length;
      if (!(await ask(!nSets ? L('Questo file non contiene set: i tuoi set restano, mentre preferiti e valori scritti da te vengono sostituiti. Continuo?', 'This file contains no sets: yours are kept, while favourites and the values you typed in are replaced. Continue?') : L(`Il ripristino sostituisce i tuoi set, i preferiti e i valori scritti da te con quelli del file (${plur(nSets, 'set', 'set')}). Continuo?`, `Restoring replaces your sets, favourites and the values you typed in with those in the file (${plur(nSets, 'set', 'set')}). Continue?`), '', false, L('Ripristina', 'Restore')))) { e.target.value = ''; return; }
      const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      U.fav = new Set((Array.isArray(d.fav) ? d.fav : []).map(Number).filter(id => D.rById.has(id)));
      const styles = new Set(D.R.map(r => r.styleAuto));
      U.rk = Object.fromEntries(Object.entries(obj(d.rk)).filter(([k, v]) => D.rById.has(+k) && v && typeof v === 'object').map(([k, v]) => [k, { b: String(v.b || ''), k: String(v.k || '') }]));
      U.styleFix = Object.fromEntries(Object.entries(obj(d.styleFix)).filter(([k, v]) => D.rById.has(+k) && styles.has(v)));
      U.pick = Object.fromEntries(Object.entries(obj(d.pick)).filter(([k, v]) => D.rById.has(+k) && D.tById.has(+v)).map(([k, v]) => [k, +v]));
      const oldFix = Object.keys(U.tfix).map(Number);
      const newFix = Object.entries(obj(d.tfix)).filter(([k, v]) => D.tById.has(+k) && D.rById.has(+v));
      oldFix.forEach(k => moveTune(k, 0)); newFix.forEach(([k, v]) => moveTune(+k, +v));
      if (d.an) {
        U.an = Object.fromEntries(Object.entries(obj(d.an)).filter(([k, v]) => D.tById.has(+k) && Array.isArray(v)).map(([k, v]) => [k, [parseBpm(v[0]), camelot(v[1]), +v[2] || 0, +v[3] || 0, +v[4] || 1]]));
        store.set('an', U.an); S.meas = new Set(Object.keys(U.an).map(k => D.tById.get(+k).riddim));
      }
      if (sets.length) U.sets = { cur: sets.some(x => x.id === d.sets.cur) ? d.sets.cur : sets[0].id, list: sets };
      if (typeof d.root === 'string' && d.root) store.set('root', d.root);
      saveUser();
      D.R.forEach(r => { r.style = U.styleFix[r.id] || r.styleAuto; });
      renderLegend(); writeFilters(); refresh(); renderLibrary(); if (S.view === 'set') renderSet(); if (S.view === 'classifiche') renderChart();
      toast(`${L('Dati ripristinati', 'Data restored')}: ${plur(U.sets.list.length, 'set', 'set')}, ${plur(U.fav.size, 'preferito', 'preferiti')}`);
    } catch (err) { toast(L('Questo file non è una copia dei dati di Riddimario.', 'This file is not a copy of Riddimario data.')); }
    e.target.value = '';
  });

  // lettore
  $('#p-play').addEventListener('click', () => { if (H && audio.ended) land(); if (P.fill && P.fill === P.tok) { P.fill = 0; playState(); rest(); } else if (audio.paused || audio.error) carryOn(); else audio.pause(); });
  $('#p-next').addEventListener('click', () => { if (P.pos < P.q.length - 1) playAt(P.pos + 1); else toast(L('È l\'ultimo brano della coda.', 'This is the last tune in the queue.'), 1800); });
  // «precedente» dopo i primi secondi riparte dall'inizio del brano, come nei lettori musicali
  $('#p-prev').addEventListener('click', () => { if (audio.currentTime > 3 || P.pos <= 0) audio.currentTime = 0; else playAt(P.pos - 1, -1); });
  $('#p-q').addEventListener('click', () => { const q = $('#p-queue'); q.hidden = !q.hidden; $('#p-q').setAttribute('aria-expanded', String(!q.hidden)); if (!q.hidden) renderQueue(); });
  $('#player').addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#p-queue').hidden) { e.preventDefault(); $('#p-queue').hidden = true; $('#p-q').setAttribute('aria-expanded', 'false'); $('#p-q').focus(); } });
  $('#p-x').addEventListener('click', () => { unhand(); P.tok++; clearTimeout(cueNext.h); cue.want = null; for (const d of DK) { d.tok++; d.id = 0; d.pre = false; } drop(idle()); audio.pause(); P.src = ''; P.fill = P.wait = 0; P.halt = P.redo = false; sleep(); audio.removeAttribute('src'); audio.load(); for (const d of DK) keepEven(d); $('#player').hidden = true; document.body.classList.remove('has-player', 'playing'); $('#p-queue').hidden = true; $('#p-q').setAttribute('aria-expanded', 'false'); });
  for (const ev of ['touchend', 'click', 'keydown']) addEventListener(ev, levelInit, { capture: true, passive: true });
  addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('[data-play],[data-gp],[data-sp]'); if (b) warm([b.dataset.play ? +b.dataset.play : b.dataset.gp ? G.out[+b.dataset.gp] : curSet().items[+b.dataset.sp]]); }, { capture: true, passive: true });
  for (const d of [...MIXER, ...PLAIN]) deckEvents(d);
  $('#p-out').hidden = !('webkitCurrentPlaybackTargetIsWireless' in HTMLMediaElement.prototype); // serve solo su Safari e sui browser dell'iPhone
  $('#p-out').addEventListener('click', () => goDirect(LV.direct ? '' : 'hand'));
  setInterval(watch, 1000);
  try { navigator.audioSession.addEventListener('statechange', cutCheck); } catch (e) { /* solo Safari */ }
  $('#p-seek').addEventListener('pointerdown', () => { P.seeking = true; });
  addEventListener('pointerup', () => { P.seeking = false; });
  $('#p-seek').addEventListener('input', e => { const d = dur(); if (d) audio.currentTime = e.target.value / 1000 * d; });

  window.addEventListener('hashchange', route);
  addEventListener('claude:export', e => {
    if (S.view === 'riddim') e.detail.setRows('#r-list', S.list.slice(0, 2000).map(r => ({ Riddim: r.name, [L('Anno', 'Year')]: r.year || '', [L('Genere', 'Genre')]: styleName(r.style), [L('Scena', 'Scene')]: sceneName(r.scene), [L('Brani', 'Tunes')]: r.tunes, [L('Produzione', 'Production')]: names(r.producers) })));
  });
}

async function start() {
  applyLang();
  $$('[data-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
  $('.skip').addEventListener('click', e => { e.preventDefault(); const m = $('#main'); m.focus({ preventScroll: true }); if (S.view !== 'riddim' || S.curR == null) scrollTo(0, 0); });
  try { await load(); }
  catch (e) {
    load.failed = true;
    const why = esc(e.message), b = document.createElement('button');
    setBoth($('#loadmsg'), `Non riesco a caricare i dati (${why}). Controlla la connessione e riprova.`, `I cannot load the data (${why}). Check your connection and try again.`);
    b.type = 'button'; setBoth(b, 'Riprova', 'Try again'); b.addEventListener('click', () => location.reload());
    $('#loadbar').parentNode.replaceWith(b); return;
  }
  S.ready = true;
  try { await loadLib(); } catch (e) { /* senza archivio locale si parte con la libreria vuota */ }
  renderHero(); renderLegend(); writeFilters(); initChart(); bind(); bindChart();
  $('#loading').hidden = true; $('#main').hidden = false;
  renderTimeline(); renderList(); markToggle();
  route();
}
start();
}
