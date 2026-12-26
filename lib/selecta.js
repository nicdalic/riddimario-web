/* Selecta: propone una scaletta a partire da un brano.
   Ragiona per incisioni, non per riddim: lo stesso riddim del 1968 e del 1991 sono due suoni diversi, spesso con due tempi diversi.
   Regole dallo studio di 694 mixtape reali (tools/build_mixes.py) e del suono dei brani (tools/build_sound.py):
   - sullo stesso riddim si resta sulla stessa incisione (nei mixtape: stesso anno 95%, stesso produttore 90%);
   - quando si cambia, epoca vicina, tempo vicino, meglio se stesso produttore o etichetta;
   - tutto il set segue una linea: tempo, epoca e suono si misurano anche rispetto alla partenza, non solo al brano prima;
   - il genere si giudica su quello che si è sentito negli ultimi brani, non solo sull'ultimo: nei mixtape è ciò che predice meglio la scelta dopo.
     L'etichetta «dancehall» non basta (Luciano e Bounty Killer ce l'hanno tutti e due): si usa la mappa dei mondi musicali (tools/build_vibe.py).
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
  // quello che si ha nelle orecchie: gli ultimi brani, con i più recenti che pesano di più
  const mood = (m, x) => !m ? { w: x.w, o: x.o } : { w: !x.w ? m.w : !m.w ? x.w : m.w.map((p, k) => p * 0.72 + x.w[k]), o: x.o === null ? m.o : m.o === null ? x.o : m.o * 0.6 + x.o * 0.4 };
  const turn = (a, b) => a === null || b === null ? 0.3 : Math.abs(a - b); // da cantante a deejay o viceversa: 1 = opposti
  const camel = (a, b) => { const x = parseInt(a, 10), y = parseInt(b, 10); return x === y || (a.slice(-1) === b.slice(-1) && [1, 11].includes((x - y + 12) % 12)); };

  /* ctx: { start, tunes: [brani], rid(id) -> {year, fam, key}, snd: Map brano -> {bpm, y, v: suono, w: mondo, o: voce 0-1 da cantante a deejay}, can(t), mx: Map brano -> n, pairs: Map 'a>b' -> n }
     opt: { n, dir: 'stay'|'up'|'down'|'eras', run: 'juggle'|'one', pv, fixed: Map posizione -> brano, avoid: Set di brani, rnd } */
  function item(ctx, t) {
    const s = ctx.snd.get(t.id), r = ctx.rid(t.riddim) || {}, year = t.year || (s && s.y > 0 ? s.y : 0);
    return { t, id: t.id, rid: t.riddim, fam: r.fam || t.riddim, key: r.key || '', year, sure: !!t.year, b: felt(s ? s.bpm : 0), v: s ? s.v : null, w: (s && s.w) || null, o: s && s.o >= 0 ? s.o : null, song: clean(t.title),
      q: Math.min(1.6, 0.13 * Math.log1p(t.pop || 0) + 0.45 * Math.log1p(ctx.mx.get(t.id) || 0)) };
  }
  const gap = (a, b) => a.b && b.b ? (b.b - a.b) / a.b : null; // con segno
  const shares = (x, y) => x.some(a => y.includes(a));

  // quanto costa il genere di b dopo quello che si è sentito finora (m) e subito dopo a
  function shift(m, a, b) {
    m = m || a;
    const c = kin(m.w, b.w), d = kin(a.w, b.w), t = 2.2 * Math.max(0, turn(m.o, b.o) - 0.35);
    if (c === null) return 2.5 + t; // artista fuori dalla mappa: un rischio
    return t + 5 * Math.max(0, 0.88 - c) + 8 * Math.max(0, 0.65 - c) + (d === null ? 0.6 : 3 * Math.max(0, 0.7 - d));
  }
  // quanto costa sentire b subito dopo a
  function link(ctx, a, b, dir, m) {
    const g = gap(a, b), d = far(a.v, b.v), dy = a.year && b.year ? Math.abs(a.year - b.year) + (a.sure && b.sure ? 0 : 3) : 12;
    const j = g === null ? 0.08 : Math.abs(g);
    let c = j <= 0.02 ? j * 20 : 0.4 + (j - 0.02) * 60;
    if (g !== null && ((dir === 'up' && g < -0.01) || (dir === 'down' && g > 0.01))) c += 1.5 + 40 * Math.abs(g);
    const e = d === null ? 1.05 : d;
    c += 2.2 * Math.max(0, e - 0.55) + 5 * Math.max(0, e - 1.1);
    c += shift(m, a, b);
    if (a.rid === b.rid) return c + 0.5 * dy;
    const era = dir === 'eras' ? 0.4 : 1, seen = ctx.pairs.get(a.rid + '>' + b.rid) || 0;
    c += era * (0.15 * Math.min(dy, 30) + (dy > 5 ? 0.2 * Math.min(dy - 5, 10) : 0));
    if (a.t.label && a.t.label === b.t.label) c -= 0.35;
    if (shares(a.t.producers, b.t.producers)) c -= 0.45;
    if (seen) c -= 0.5 + 0.3 * Math.log(seen);
    if (a.key && b.key) c += camel(a.key, b.key) ? -0.25 : 0.15;
    return c;
  }

  // la linea del set: dove dovrebbero stare tempo ed epoca in ogni punto, passando per i brani bloccati
  function line(opt, s, fixed) {
    const N = opt.n, y1 = s.year >= 1992 ? 1970 : 2008, steps = opt.run === 'one' ? N - 1 : (N - 1) / 2.6;
    const top = opt.dir === 'up' ? Math.min(0.22, steps * 0.022) : opt.dir === 'down' ? -Math.min(0.18, steps * 0.02) : 0;
    const at = i => { const p = N > 1 ? i / (N - 1) : 0; return { b: s.b * (1 + top * p), year: opt.dir === 'eras' ? s.year + (y1 - s.year) * p : s.year }; };
    const pts = [...fixed].filter(([i]) => i < N).sort((a, b) => a[0] - b[0]).map(([i, x]) => ({ i, db: x.b && s.b ? x.b - at(i).b : 0, dy: x.year && s.year ? x.year - at(i).year : 0 }));
    return Array.from({ length: N }, (_, i) => {
      const g = at(i), a = [...pts].reverse().find(p => p.i <= i), b = pts.find(p => p.i >= i);
      if (!a) return g;
      const k = b && b.i > a.i ? (i - a.i) / (b.i - a.i) : 0, m = b ? 1 : Math.max(0, 1 - (i - a.i) / 6);
      return { b: g.b && g.b + (b ? a.db + (b.db - a.db) * k : a.db * m), year: g.year && g.year + (b ? a.dy + (b.dy - a.dy) * k : a.dy * m) };
    });
  }
  function off(x, g, s, dir) { // quanto un brano è fuori dalla linea
    let c = 0;
    if (g.b) c += x.b ? 22 * Math.max(0, Math.abs(x.b / g.b - 1) - 0.015) : 1.5;
    if (g.year) c += x.year ? (x.sure ? 0 : 0.5) + (dir === 'eras' ? 0.16 * Math.max(0, Math.abs(x.year - g.year) - 3) : (dir === 'stay' ? 0.3 : 0.16) * Math.max(0, Math.abs(x.year - g.year) - 4)) : 2.5;
    // restare in zona vuol dire anche restare nel mondo da cui si è partiti; accelerando o rallentando ce ne si può allontanare, ma piano
    if (dir !== 'eras') { const k = kin(x.w, s.w); c += (dir === 'stay' ? 4 : 1.5) * Math.max(0, (dir === 'stay' ? 0.75 : 0.5) - (k === null ? 0.4 : k)) + (dir === 'stay' ? 1.5 : 0.5) * Math.max(0, turn(x.o, s.o) - 0.4); }
    if (dir !== 'eras') { const d = far(x.v, s.v); c += 0.7 * Math.max(0, (d === null ? 1.05 : d) - 0.9); }
    return c;
  }
  // due brani dello stesso riddim fanno serie solo se sono la stessa incisione: anno e tempo uguali o quasi, suono vicino
  const together = (a, b, max) => {
    const g = gap(a, b), d = far(a.v, b.v);
    return g !== null && Math.abs(g) <= max && !!a.year && !!b.year && Math.abs(a.year - b.year) <= (a.sure && b.sure ? 2 : 4) && (d === null ? a.sure && b.sure && a.year === b.year : d <= (a.sure && b.sure ? 1.1 : 0.8));
  };
  const usable = (ctx, opt, t) => !(t.flags & 2) && !/christmas|xmas|santa claus/i.test(t.title) && !opt.avoid.has(t.id) && (!opt.pv || ctx.can(t) === 1);

  // se nella fascia di tempo prevista i brani non bastano, si riprova senza fascia
  function build(ctx, opt) {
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
    const lock = [...fixed.values()], lockId = new Set(lock.map(x => x.id)), lockSong = new Set(lock.map(x => x.song)), lockFam = new Set(lock.map(x => x.fam));
    const goal = line(opt, s, fixed), lo = s.b && Math.min(...goal.map(g => g.b)) * (1 - Math.min(wide, 1)), hi = Math.max(...goal.map(g => g.b)) * (1 + wide);
    const all = [];
    for (const t of ctx.tunes) {
      if (lockId.has(t.id) || !ctx.snd.has(t.id) || !usable(ctx, opt, t)) continue;
      const x = item(ctx, t);
      if (lockSong.has(x.song) || (lo && (x.b < lo || x.b > hi))) continue;
      x.n = x.q + (x.v ? 0 : -0.3) - 0.45 * Math.log(-Math.log(rnd() * 0.998 + 0.001)); // qualità, con un po' di caso per avere proposte diverse
      all.push(x);
    }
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
      const scored = f ? [] : all.map(x => [off(x, g, s, dir) + lead(x, i) - 0.8 * x.n, x]).sort((a, b) => a[0] - b[0]).slice(0, 900);
      for (const cap of [0.035, 0.05, 0.08, 9]) { // prima i passaggi stretti; si allarga solo se non c'è altra strada
        for (const st of beam) {
          if (f) {
            const same = f.rid === st.x.rid;
            next.push({ x: f, prev: st, i, run: same ? st.run + 1 : 1, c: st.c + link(ctx, st.x, f, dir, st.m) + (same ? 0 : close(st.run)) });
            continue;
          }
          if (opt.run !== 'one' && st.run < 4) for (const x of byRid.get(st.x.rid) || []) { // si resta sulla stessa incisione
            if (!together(st.x, x, 0.03)) continue;
            const a = free(st, x, i);
            if (a < 9) next.push({ x, prev: st, i, run: st.run + 1, c: st.c + link(ctx, st.x, x, dir, st.m) + 0.5 * off(x, g, s, dir) + lead(x, i) - 0.8 * x.n + a + (st.run === 3 ? 1 : 0) });
          }
          const loc = [];
          for (const [o, x] of scored) {
            const j = gap(st.x, x);
            if (x.rid === st.x.rid || lockFam.has(x.fam) || (j !== null ? Math.abs(j) > cap : cap < 0.08)) continue;
            loc.push([o + link(ctx, st.x, x, dir, st.m), x]);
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
    const xs = list.map(t => item(ctx, t)), old = xs[i], prev = xs[i - 1], next = xs[i + 1], others = xs.filter((_, k) => k !== i);
    const ids = new Set(xs.map(x => x.id)), songs = new Set(xs.map(x => x.song)), fams = new Set(others.map(x => x.fam));
    const close = [xs[i - 3], xs[i - 2], prev, next, xs[i + 2], xs[i + 3]].filter(Boolean).flatMap(x => x.t.artists);
    const serie = [prev, next].some(x => x && x.rid === old.rid), dir = opt.dir || 'stay';
    const around = [xs[i - 3], xs[i + 3], xs[i - 2], xs[i + 2], next, prev].filter(Boolean).reduce((m, x) => mood(m, x), null);
    let best = null, bc = Infinity;
    for (const same of serie ? [true, false] : [false]) {
      for (const t of ctx.tunes) {
        if (same !== (t.riddim === old.rid) && (same || serie)) continue;
        if (ids.has(t.id) || !ctx.snd.has(t.id) || !usable(ctx, opt, t)) continue;
        const x = item(ctx, t);
        if (songs.has(x.song) || (!same && fams.has(x.fam))) continue;
        if (same && ![prev, next].some(n => n && n.rid === x.rid && together(n, x, 0.04))) continue;
        const c = (prev ? link(ctx, prev, x, dir, around) : 0) + (next ? link(ctx, x, next, dir, around) : 0) + (shares(t.artists, close) ? 5 : 0) - 0.8 * x.q;
        if (c < bc) { bc = c; best = t; }
      }
      if (best) return best;
    }
    return best;
  }
  return { build, swap, felt, far, kin, mood, item, link };
})();
if (typeof module !== 'undefined') module.exports = Selecta;
