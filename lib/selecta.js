/* Selecta: propone una scaletta a partire da un brano.
   Ragiona per incisioni, non per riddim: lo stesso riddim del 1968 e del 1991 sono due suoni diversi, spesso con due tempi diversi.
   Regole dallo studio di 694 mixtape reali (tools/build_mixes.py) e del suono dei brani (tools/build_sound.py):
   - sullo stesso riddim si resta sulla stessa incisione (nei mixtape: stesso anno 95%, stesso produttore 90%);
   - quando si cambia, epoca vicina, tempo vicino, meglio se stesso produttore o etichetta;
   - tutto il set segue una linea: tempo, epoca e suono si misurano anche rispetto alla partenza, non solo al brano prima;
   - il genere si giudica su quello che si è sentito negli ultimi brani, non solo sull'ultimo: nei mixtape è ciò che predice meglio la scelta dopo.
     L'etichetta «dancehall» non basta (Luciano e Bounty Killer ce l'hanno tutti e due): si usa la mappa dei mondi musicali (tools/build_vibe.py).
   - il genere di registrazione (tools/build_genre.py): un rocksteady, un digital e un dancehall suonano diversi per come sono incisi.
     Nei mixtape un cambio netto capita nel 15% dei passaggi, contro il 30% pescando a caso nella stessa epoca. «Stesso genere e BPM» lo esclude.
   - tonalità ed energia di ogni incisione (tools/build_feel.py): si evitano i passaggi tra tonalità lontane e i salti di energia. Nei mixtape la tonalità
     conta poco, ma con i brani uno dopo l'altro il cambio si sente: è una scelta voluta, non copiata dai mixtape.
   La scaletta è cercata tutta insieme (si tengono aperte molte strade e vince la migliore dall'inizio alla fine). */
const Selecta = (() => {
  'use strict';
  // battito percepito: un rocksteady misurato a 160 si balla a 80
  const felt = b => { if (!b) return 0; while (b > 135) b /= 2; while (b < 60) b *= 2; return b; };
  const clean = s => String(s).toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, '');
  // distanza di suono: 1 = due brani a caso della stessa epoca; null = suono ignoto
  const far = (a, b) => { if (!a || !b) return null; let s = 0; for (let k = 0; k < a.length; k++) s += (a[k] - b[k]) ** 2; return Math.sqrt(s); };
  // vicinanza di mondo musicale: 1 = stesso mondo, sotto 0,5 si sente come un cambio di genere; null = ignota
  const kin = (a, b) => { if (!a || !b) return null; let s = 0, x = 0, y = 0; for (let k = 0; k < a.length; k++) { s += a[k] * b[k]; x += a[k] * a[k]; y += b[k] * b[k]; } return s / (Math.sqrt(x * y) || 1); };
  /* Genere di registrazione: dieci pesi per brano (ska, rocksteady, early, roots, rub-a-dub, digital, ragga anni '90, dancehall dal 2000, one drop, soca).
     REC: quanto suonano lontani, misurato su 5.900 brani. cut: 0 = stessa registrazione, 0,18 ragga e dancehall, 0,33 roots e rub-a-dub, 0,4 dancehall e one drop,
     0,5 rub-a-dub e digital, 1 rocksteady e ragga; null = ignoto */
  const REC = ['0 32 53 76 89 109 107 103 85 135', '32 0 36 67 77 106 111 110 86 136', '53 36 0 45 54 83 93 93 71 117', '76 67 45 0 33 56 72 73 56 91', '89 77 54 33 0 51 72 73 56 87',
    '109 106 83 56 51 0 40 44 40 48', '107 111 93 72 72 40 0 18 44 44', '103 110 93 73 73 44 18 0 41 46', '85 86 71 56 56 40 44 41 0 69', '135 136 117 91 87 48 44 46 69 0'].map(l => l.split(' ').map(x => x / 100));
  const cross = (p, q) => { let s = 0; for (let a = 0; a < 10; a++) if (p[a]) for (let b = 0; b < 10; b++) if (q[b]) s += p[a] * q[b] * REC[a][b]; return s; };
  const cut = (p, q) => !p || !q ? null : Math.max(0, cross(p, q) - (cross(p, p) + cross(q, q)) / 2);
  // da generi.json: tre cifre per brano (genere, secondo genere, peso del primo)
  const genre = (str, i) => { const c = str.substr(i * 3, 3); if (c.length < 3 || c[0] === '-') return null; const g = new Array(10).fill(0), w = c[2] === '9' ? 0.97 : (+c[2] + 0.5) / 10; g[+c[0]] = w; g[+c[1]] += 1 - w; return g; };
  const top = g => g ? g.indexOf(Math.max(...g)) : -1;
  /* Tonalità: 24 probabilità per brano (1A-12A, 1B-12B). DIS: quanto stona il passaggio tra due tonalità certe: 0 uguali, 1 lontane.
     clash: la media su tutte le tonalità possibili dei due brani, così una misura incerta pesa meno di una sicura. */
  const DIS = Array.from({ length: 24 }, (_, a) => Array.from({ length: 24 }, (_, b) => {
    const d = Math.min((a - b + 24) % 12, (b - a + 24) % 12), same = (a < 12) === (b < 12);
    return same ? [0, 0.1, 0.5][d] ?? 1 : d === 0 ? 0.05 : d === 1 ? 0.4 : (a < 12 ? (b - 12 - a + 12) % 12 : (a - 12 - b + 12) % 12) === 3 ? 0.6 : 1; // d = 3 in quel verso: stessa tonica, da minore a maggiore
  }));
  // da feel.json: sette caratteri per riga di suono.json (due tonalità, due pesi, energia, provenienza dell'energia)
  const feel = (str, i) => {
    const c = str.substr(i * 7, 7), e = 1 + +c.slice(4, 6) / 11;
    if (c.length < 7) return null;
    if (c[0] === '-') return { e, own: c[6] === '2', key: '', sure: 0, k: null, kk: null };
    const a = c.charCodeAt(0) - 97, b = c.charCodeAt(1) - 97, x = Math.max(1, +c[2]) / 10, y = Math.min(+c[3] / 10, 1 - x), k = new Array(24).fill((1 - x - y) / 22);
    k[a] = x; k[b] = y;
    return { e, own: c[6] === '2', key: a % 12 + 1 + (a < 12 ? 'A' : 'B'), sure: x, k, kk: DIS.map(l => l.reduce((s, d, q) => s + d * k[q], 0)) };
  };
  const clash = (p, q) => { if (!p || !q || !p.k || !q.k) return null; let s = 0; for (let i = 0; i < 24; i++) s += p.k[i] * q.kk[i]; return s; };
  // quello che si ha nelle orecchie: gli ultimi brani, con i più recenti che pesano di più
  const mood = (m, x) => !m ? { w: x.w, o: x.o, g: x.g } : { g: !x.g ? m.g : !m.g ? x.g : m.g.map((p, k) => p * 0.6 + x.g[k] * 0.4), w: !x.w ? m.w : !m.w ? x.w : m.w.map((p, k) => p * 0.72 + x.w[k]), o: x.o === null ? m.o : m.o === null ? x.o : m.o * 0.6 + x.o * 0.4 };
  const turn = (a, b) => a === null || b === null ? 0.3 : Math.abs(a - b); // da cantante a deejay o viceversa: 1 = opposti

  /* ctx: { start, tunes: [brani], rid(id) -> {year, fam, key}, snd: Map brano -> {bpm, y, v: suono, w: mondo, o: voce 0-1 da cantante a deejay}, gen(id) -> genere di registrazione, feel(id) -> {e: energia 1-10, k: tonalità}, can(t), mx: Map brano -> n, pairs: Map 'a>b' -> n }
     opt: { n, dir: 'same'|'stay'|'up'|'down'|'eras', nrg: 'even'|'rise'|'free', run: 'juggle'|'one', pv, fixed: Map posizione -> brano, avoid: Set di brani, rnd } */
  function item(ctx, t) {
    const s = ctx.snd.get(t.id), r = ctx.rid(t.riddim) || {}, year = t.year || (s && s.y > 0 ? s.y : 0);
    return { t, id: t.id, rid: t.riddim, fam: r.fam || t.riddim, year, sure: !!t.year, b: felt(s ? s.bpm : 0), v: s ? s.v : null, w: (s && s.w) || null, g: ctx.gen ? ctx.gen(t.id) : null, f: ctx.feel ? ctx.feel(t.id) : null, o: s && s.o >= 0 ? s.o : null, song: clean(t.title),
      q: Math.min(1.6, 0.13 * Math.log1p(t.pop || 0) + 0.45 * Math.log1p(ctx.mx.get(t.id) || 0)) };
  }
  const gap = (a, b) => a.b && b.b ? (b.b - a.b) / a.b : null; // con segno
  const shares = (x, y) => x.some(a => y.includes(a));

  // brano di partenza senza misure: mondo e voce si prendono dagli altri brani dello stesso artista negli anni vicini
  function fill(ctx, s) {
    if (s.w && s.f || !s.t.artists.length) return;
    const l = [];
    if (!s.f && ctx.feel) {
      const es = ctx.tunes.filter(t => t.artists[0] === s.t.artists[0] && (!s.year || !t.year || Math.abs(t.year - s.year) <= 5)).map(t => ctx.feel(t.id)).filter(Boolean).map(f => f.e);
      if (es.length) s.f = { e: es.reduce((a, b) => a + b, 0) / es.length, own: false, key: '', sure: 0, k: null, kk: null };
    }
    if (s.w) return;
    for (const t of ctx.tunes) if (t.artists[0] === s.t.artists[0] && ctx.snd.has(t.id)) { const x = item(ctx, t); if (x.w && (!s.year || !x.year || Math.abs(x.year - s.year) <= 5)) l.push(x); }
    if (!l.length) return;
    s.w = l[0].w.map((_, k) => l.reduce((a, x) => a + x.w[k], 0) / l.length);
    const o = l.filter(x => x.o !== null); if (s.o === null && o.length) s.o = o.reduce((a, x) => a + x.o, 0) / o.length;
  }
  // quanto costa cambiare genere di registrazione, rispetto al brano prima e a quello che si è sentito finora
  function record(m, a, b) {
    const c = cut(m && m.g, b.g), d = cut(a.g, b.g);
    if (d === null) return 1.2;
    const e = Math.max(d, c === null ? 0 : c * 0.8);
    return 7 * Math.max(0, e - 0.05) + 8 * Math.max(0, e - 0.2);
  }
  // quanto costa il genere di b dopo quello che si è sentito finora (m) e subito dopo a
  function shift(m, a, b) {
    m = m || a;
    const c = kin(m.w, b.w), d = kin(a.w, b.w), t = 2.2 * Math.max(0, turn(m.o, b.o) - 0.35);
    if (c === null) return 2.5 + t; // artista fuori dalla mappa: un rischio
    return t + 5 * Math.max(0, 0.88 - c) + 8 * Math.max(0, 0.65 - c) + (d === null ? 0.6 : 3 * Math.max(0, 0.7 - d));
  }
  // tonalità: un passaggio stonato costa quanto un salto di tempo di qualche punto; sullo stesso riddim la base è la stessa e non si paga
  const tune = (a, b) => { const c = clash(a.f, b.f); return c === null ? 2 : 5.8 * Math.max(0, c - 0.12) + 4.5 * Math.max(0, c - 0.45); };
  // energia: mezzo punto non si sente, due punti sì; in crescendo si può salire un po' di più ma non tornare giù
  const push = (a, b, nrg) => {
    if (nrg === 'free' || !a.f || !b.f) return 0;
    const d = b.f.e - a.f.e, up = nrg === 'rise' ? 1 : 0.5, dn = nrg === 'rise' ? 0.2 : 0.5;
    return 1.6 * Math.max(0, d - up, -d - dn) + 1.5 * Math.max(0, Math.abs(d) - 1.6);
  };
  // quanto costa sentire b subito dopo a
  function link(ctx, a, b, dir, m, nrg = 'even') {
    const g = gap(a, b), d = far(a.v, b.v), dy = a.year && b.year ? Math.abs(a.year - b.year) + (a.sure && b.sure ? 0 : 3) : 12;
    const j = g === null ? 0.08 : Math.abs(g);
    let c = j <= 0.02 ? j * 20 : 0.4 + (j - 0.02) * 60;
    if (g !== null && ((dir === 'up' && g < -0.01) || (dir === 'down' && g > 0.01))) c += 1.5 + 40 * Math.abs(g);
    const e = d === null ? 1.05 : d;
    c += 2.2 * Math.max(0, e - 0.55) + 5 * Math.max(0, e - 1.1);
    c += shift(m, a, b) + (dir === 'eras' ? 0.6 : 1) * record(m, a, b) + (dir === 'eras' ? 0.5 : 1) * push(a, b, nrg);
    if (a.rid === b.rid) return c + 0.5 * dy;
    const era = dir === 'eras' ? 0.4 : 1, seen = ctx.pairs.get(a.rid + '>' + b.rid) || 0;
    c += era * (0.15 * Math.min(dy, 30) + (dy > 5 ? 0.2 * Math.min(dy - 5, 10) : 0));
    if (a.t.label && a.t.label === b.t.label) c -= 0.35;
    if (shares(a.t.producers, b.t.producers)) c -= 0.45;
    if (seen) c -= 0.5 + 0.3 * Math.log(seen);
    return c + tune(a, b);
  }

  // la linea del set: dove dovrebbero stare tempo ed epoca in ogni punto, passando per i brani bloccati
  function line(opt, s, fixed, peak) {
    const N = opt.n, y1 = s.year >= 1992 ? 1970 : 2008, steps = opt.run === 'one' ? N - 1 : (N - 1) / 2.6;
    const top = opt.dir === 'up' ? Math.min(0.22, steps * 0.022) : opt.dir === 'down' ? -Math.min(0.18, steps * 0.02) : 0;
    const at = i => { const p = N > 1 ? i / (N - 1) : 0; return { b: s.b * (1 + top * p), year: opt.dir === 'eras' ? s.year + (y1 - s.year) * p : s.year, e: s.f && opt.nrg !== 'free' ? s.f.e + (opt.nrg === 'rise' ? Math.max(0, peak - s.f.e) * p : 0) : 0 }; };
    const pts = [...fixed].filter(([i]) => i < N).sort((a, b) => a[0] - b[0]).map(([i, x]) => ({ i, db: x.b && s.b ? x.b - at(i).b : 0, dy: x.year && s.year ? x.year - at(i).year : 0, de: x.f && at(i).e ? x.f.e - at(i).e : 0 }));
    return Array.from({ length: N }, (_, i) => {
      const g = at(i), a = [...pts].reverse().find(p => p.i <= i), b = pts.find(p => p.i >= i);
      if (!a) return g;
      const k = b && b.i > a.i ? (i - a.i) / (b.i - a.i) : 0, m = b ? 1 : Math.max(0, 1 - (i - a.i) / 6);
      return { b: g.b && g.b + (b ? a.db + (b.db - a.db) * k : a.db * m), year: g.year && g.year + (b ? a.dy + (b.dy - a.dy) * k : a.dy * m), e: g.e && g.e + (b ? a.de + (b.de - a.de) * k : a.de * m) };
    });
  }
  function off(x, g, s, dir, nrg) { // quanto un brano è fuori dalla linea
    let c = 0;
    const near = dir === 'stay' || dir === 'same', rise = nrg === 'rise'; // salendo di energia si passa facilmente dai cantanti ai deejay
    if (g.b) c += x.b ? 22 * Math.max(0, Math.abs(x.b / g.b - 1) - 0.015) : 1.5;
    if (g.year) c += x.year ? (x.sure ? 0 : 0.5) + (dir === 'eras' ? 0.16 * Math.max(0, Math.abs(x.year - g.year) - 3) : (near ? 0.3 : 0.16) * Math.max(0, Math.abs(x.year - g.year) - 4)) : 2.5;
    // restare in zona vuol dire anche restare nel mondo da cui si è partiti; accelerando o rallentando ce ne si può allontanare, ma piano
    if (dir !== 'eras') { const k = kin(x.w, s.w); c += (near ? 4 : 1.5) * Math.max(0, (near ? 0.75 : 0.5) - (k === null ? 0.4 : k)) + (near && !rise ? 1.5 : 0.5) * Math.max(0, turn(x.o, s.o) - 0.4); }
    if (dir !== 'eras') { const d = far(x.v, s.v); c += 0.7 * Math.max(0, (d === null ? 1.05 : d) - 0.9); }
    if (dir !== 'eras') { const d = cut(x.g, s.g); c += d === null ? 0.8 : (near ? 6 : 3) * Math.max(0, d - (near ? 0.08 : 0.2)); }
    if (g.e && x.f) { const d = Math.abs(x.f.e - g.e); c += (dir === 'eras' ? 0.3 : rise ? 1.8 : 1) * (1.3 * Math.max(0, d - 0.5) + 1.5 * Math.max(0, d - 1.5)) + (x.f.own ? 0 : 0.25); }
    return c;
  }
  // «Stesso genere e BPM»: chi non è registrato come la partenza, o è fuori dalla fascia di tempo, non entra
  const strict = (s, x, wide) => {
    const d = cut(x.g, s.g), k = kin(x.w, s.w), f = far(x.v, s.v);
    return !x.b || (s.b && Math.abs(x.b / s.b - 1) > wide) || (d === null ? !!s.g : d > 0.1) || (k !== null && k < 0.35) || (f !== null && f > 1.6);
  };
  // due brani dello stesso riddim fanno serie solo se sono la stessa incisione: anno e tempo uguali o quasi, suono vicino
  const together = (a, b, max) => {
    const g = gap(a, b), d = far(a.v, b.v);
    return g !== null && Math.abs(g) <= max && !!a.year && !!b.year && Math.abs(a.year - b.year) <= (a.sure && b.sure ? 2 : 4) && (d === null ? a.sure && b.sure && a.year === b.year : d <= (a.sure && b.sure ? 1.1 : 0.8));
  };
  const usable = (ctx, opt, t) => !(t.flags & 2) && !/christmas|xmas|santa claus/i.test(t.title) && !opt.avoid.has(t.id) && (!opt.pv || ctx.can(t) === 1);

  // se nella fascia di tempo prevista i brani non bastano, si riprova senza fascia
  function build(ctx, opt) {
    if (opt.dir === 'same') { // la fascia si allarga da 2,5% a 6%, mai il genere: piuttosto meno brani
      let best = [];
      for (const w of [0.025, 0.04, 0.06]) { const l = search(ctx, opt, w); if (l.length > best.length) best = l; if (best.length >= opt.n) break; }
      return best;
    }
    const a = search(ctx, opt, 0.06);
    if (a.length >= opt.n) return a;
    const b = search(ctx, opt, 9);
    return b.length > a.length ? b : a;
  }
  function search(ctx, opt, wide) {
    const rnd = opt.rnd || Math.random, s = item(ctx, ctx.start), dir = opt.dir;
    const fixed = new Map([...(opt.fixed || [])].map(([i, t]) => [i, item(ctx, t)]));
    fixed.set(0, s);
    if (!s.b) { const r = ctx.rid(s.rid); s.b = felt(r && r.bpm); }
    fill(ctx, s);
    const lock = [...fixed.values()], lockId = new Set(lock.map(x => x.id)), lockSong = new Set(lock.map(x => x.song)), lockFam = new Set(lock.map(x => x.fam));
    const near0 = dir === 'same' || dir === 'stay', goal0 = line(opt, s, fixed, 0), lo = s.b && Math.min(...goal0.map(g => g.b)) * (1 - Math.min(wide, 1)), hi = Math.max(...goal0.map(g => g.b)) * (1 + wide);
    const all = [];
    for (const t of ctx.tunes) {
      if (lockId.has(t.id) || !ctx.snd.has(t.id) || !usable(ctx, opt, t)) continue;
      const x = item(ctx, t);
      if (lockSong.has(x.song) || (dir === 'same' ? strict(s, x, wide) : lo && (x.b < lo || x.b > hi))) continue;
      x.n = x.q + (x.v ? 0 : -0.3) - 0.45 * Math.log(-Math.log(rnd() * 0.998 + 0.001)); // qualità, con un po' di caso per avere proposte diverse
      all.push(x);
    }
    // fin dove può salire l'energia: 4 punti al massimo, e non oltre quello che c'è davvero tra i brani adatti
    let peak = 0;
    if (opt.nrg === 'rise' && s.f) {
      const es = all.filter(x => x.f && (dir === 'eras' || !s.g || (cut(x.g, s.g) ?? 1) <= (near0 ? 0.15 : 0.35))).map(x => x.f.e).sort((a, b) => a - b);
      peak = Math.min(s.f.e + Math.min(4, 0.35 * (opt.n - 1)), es.length ? es[Math.floor(es.length * 0.96)] : 10);
    }
    const goal = line(opt, s, fixed, peak);
    const byRid = new Map();
    for (const x of all) { if (!byRid.has(x.rid)) byRid.set(x.rid, []); byRid.get(x.rid).push(x); }
    const near = i => [i - 3, i - 2, i - 1, i + 1, i + 2, i + 3].map(k => fixed.get(k)).filter(Boolean);
    // un brano bloccato non deve arrivare di colpo: nei tre posti prima si va verso il suo mondo e la sua voce
    const lead = (x, i) => { for (let d = 1; d <= 3; d++) { const f = fixed.get(i + d); if (f) { const k = kin(x.w, f.w); return (4 - d) * (3 * Math.max(0, 0.85 - (k === null ? 0.4 : k)) + 0.5 * turn(x.o, f.o)); } } return 0; };
    const WIDTH = 70;
    let beam = [{ x: s, prev: null, run: 1, c: 0, i: 0, m: mood(null, s) }];
    const free = (st, x, i) => { // costo degli stessi artisti; Infinity se brano, titolo o riddim sono già usati
      let c = 0;
      for (let p = st; p; p = p.prev) {
        if (p.x.id === x.id || p.x.song === x.song || (p.x.fam === x.fam && !(p.x.rid === x.rid && i - p.i <= st.run))) return Infinity;
        if (shares(p.x.t.artists, x.t.artists)) c += i - p.i <= 4 ? 5 : 1.5;
      }
      for (const f of near(i)) if (shares(f.t.artists, x.t.artists)) c += 4;
      return c;
    };
    const close = run => opt.run === 'one' ? 0 : run === 1 ? 1.3 : 0; // un riddim suonato una volta sola, in juggling, è un'occasione persa
    for (let i = 1; i < opt.n; i++) {
      const next = [], f = fixed.get(i), g = goal[i];
      const scored = f ? [] : all.map(x => [off(x, g, s, dir, opt.nrg) + lead(x, i) - 0.8 * x.n, x]).sort((a, b) => a[0] - b[0]).slice(0, 900);
      for (const cap of dir === 'same' ? [0.035, 0.05] : [0.035, 0.05, 0.08, 9]) { // prima i passaggi stretti; si allarga solo se non c'è altra strada
        for (const st of beam) {
          if (f) {
            const same = f.rid === st.x.rid;
            next.push({ x: f, prev: st, i, run: same ? st.run + 1 : 1, c: st.c + link(ctx, st.x, f, dir, st.m, opt.nrg) + (same ? 0 : close(st.run)) });
            continue;
          }
          if (opt.run !== 'one' && st.run < 4) for (const x of byRid.get(st.x.rid) || []) { // si resta sulla stessa incisione
            if (!together(st.x, x, 0.03)) continue;
            const a = free(st, x, i);
            if (a < 9) next.push({ x, prev: st, i, run: st.run + 1, c: st.c + link(ctx, st.x, x, dir, st.m, opt.nrg) + 0.5 * off(x, g, s, dir, opt.nrg) + lead(x, i) - 0.8 * x.n + a + (st.run === 3 ? 1 : 0) });
          }
          const loc = [];
          for (const [o, x] of scored) {
            const j = gap(st.x, x);
            if (x.rid === st.x.rid || lockFam.has(x.fam) || (j !== null ? Math.abs(j) > cap : cap < 0.08)) continue;
            loc.push([o + link(ctx, st.x, x, dir, st.m, opt.nrg), x]);
          }
          loc.sort((a, b) => a[0] - b[0]);
          let k = 0;
          for (const [c, x] of loc) {
            const a = free(st, x, i);
            if (a === Infinity) continue;
            next.push({ x, prev: st, i, run: 1, c: st.c + c + a + close(st.run) });
            if (++k >= 12) break;
          }
        }
        if (next.length >= (f ? 1 : 12)) break;
      }
      if (!next.length) break;
      next.sort((a, b) => a.c - b.c);
      const seen = new Map(); beam = []; // non più di 4 strade con lo stesso brano in coda, per non perdere varietà
      for (const st of next) { const k = seen.get(st.x.id) || 0; if (k < 4) { seen.set(st.x.id, k + 1); st.m = mood(st.prev.m, st.x); beam.push(st); if (beam.length >= WIDTH) break; } }
    }
    const out = [];
    let best = beam.reduce((a, b) => b.c + close(b.run) < a.c + close(a.run) ? b : a);
    for (let p = best; p; p = p.prev) out.unshift(p.x.t);
    return out;
  }

  // un'alternativa per un solo posto: stessa incisione se fa parte di una serie, altrimenti il brano che lega meglio con i vicini
  function swap(ctx, opt, list, i) {
    const xs = list.map(t => item(ctx, t)), s = xs[0], old = xs[i], prev = xs[i - 1], next = xs[i + 1], others = xs.filter((_, k) => k !== i);
    const ids = new Set(xs.map(x => x.id)), songs = new Set(xs.map(x => x.song)), fams = new Set(others.map(x => x.fam));
    const close = [xs[i - 3], xs[i - 2], prev, next, xs[i + 2], xs[i + 3]].filter(Boolean).flatMap(x => x.t.artists);
    const serie = [prev, next].some(x => x && x.rid === old.rid), dir = opt.dir || 'stay';
    const around = [xs[i - 3], xs[i + 3], xs[i - 2], xs[i + 2], next, prev].filter(Boolean).reduce((m, x) => mood(m, x), null);
    if (!s.b) { const r = ctx.rid(s.rid); s.b = felt(r && r.bpm); }
    fill(ctx, s);
    let best = null, bc = Infinity;
    for (const same of serie ? [true, false] : [false]) {
      for (const t of ctx.tunes) {
        if (same !== (t.riddim === old.rid) && (same || serie)) continue;
        if (ids.has(t.id) || !ctx.snd.has(t.id) || !usable(ctx, opt, t)) continue;
        const x = item(ctx, t);
        if (dir === 'same' && strict(s, x, 0.06)) continue;
        if (songs.has(x.song) || (!same && fams.has(x.fam))) continue;
        if (same && ![prev, next].some(n => n && n.rid === x.rid && together(n, x, 0.04))) continue;
        const c = (prev ? link(ctx, prev, x, dir, around, opt.nrg) : 0) + (next ? link(ctx, x, next, dir, around, opt.nrg) : 0) + (shares(t.artists, close) ? 5 : 0) - 0.8 * x.q;
        if (c < bc) { bc = c; best = t; }
      }
      if (best) return best;
    }
    return best;
  }
  return { build, swap, felt, far, kin, cut, genre, top, mood, item, link, feel, clash };
})();
if (typeof module !== 'undefined') module.exports = Selecta;
