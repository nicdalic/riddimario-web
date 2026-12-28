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
   - quanti brani per riddim: in proporzione alla lunghezza (plan). Con 10 brani circa 4 riddim, con 30 circa 9, con 200 circa 36, da 2 a 10 brani l'uno.
   - prima i riddim, poi i brani (bag, crate): si sceglie un gruppo di riddim affini tra loro e adatti alla linea del set, e solo lì dentro si cercano i brani.
     Il passaggio dentro lo stesso genere usa i pesi imparati dai cambi veri (hop); lo stesso cantante può fare da ponte, come nei mixtape: una volta su sei.
   - «Come una serata»: capitoli di genere uno dopo l'altro (ROUTE), ognuno con il suo tempo, la sua epoca e un'energia che sale, tocca il picco e respira.
     È la pratica dei sound system, non una misura: nei mixtape l'energia è quasi piatta.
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
    if (c[0] === '-') return { e, own: c[6] >= '2', key: '', sure: 0, k: null, kk: null };
    const a = c.charCodeAt(0) - 97, b = c.charCodeAt(1) - 97, x = Math.max(1, +c[2]) / 10, y = Math.min(+c[3] / 10, 1 - x), k = new Array(24).fill((1 - x - y) / 22);
    k[a] = x; k[b] = y;
    return { e, own: c[6] >= '2', key: a % 12 + 1 + (a < 12 ? 'A' : 'B'), sure: x, k, kk: DIS.map(l => l.reduce((s, d, q) => s + d * k[q], 0)) };
  };
  const clash = (p, q) => { if (!p || !q || !p.k || !q.k) return null; let s = 0; for (let i = 0; i < 24; i++) s += p.k[i] * q.kk[i]; return s; };
  // quello che si ha nelle orecchie: gli ultimi brani, con i più recenti che pesano di più
  const mood = (m, x) => !m ? { w: x.w, o: x.o, g: x.g, year: x.year } : { year: !x.year ? m.year : !m.year ? x.year : m.year * 0.85 + x.year * 0.15, g: !x.g ? m.g : !m.g ? x.g : m.g.map((p, k) => p * 0.6 + x.g[k] * 0.4), w: !x.w ? m.w : !m.w ? x.w : m.w.map((p, k) => p * 0.72 + x.w[k]), o: x.o === null ? m.o : m.o === null ? x.o : m.o * 0.6 + x.o * 0.4 };
  const turn = (a, b) => a === null || b === null ? 0.3 : Math.abs(a - b); // da cantante a deejay o viceversa: 1 = opposti

  /* ctx: { start, tunes: [brani], rid(id) -> {year, fam, key}, snd: Map brano -> {bpm, y, v: suono, w: mondo, o: voce 0-1 da cantante a deejay}, gen(id) -> genere di registrazione, feel(id) -> {e: energia 1-10, k: tonalità}, can(t), mx: Map brano -> n, pairs: Map 'a>b' -> n }
     opt: { n, dir: 'same'|'stay'|'up'|'down'|'eras'|'night'|'genre' (i classici del genere «gen», senza brano di partenza), nrg: 'even'|'rise'|'wave'|'free', run: 'juggle'|'one', pv, fixed: Map posizione -> brano, avoid: Set di brani, rnd } */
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
  const tune = (a, b) => { const c = clash(a.f, b.f); return c === null ? 2 : 11.6 * Math.max(0, c - 0.12) + 9 * Math.max(0, c - 0.45); };
  // energia: mezzo punto non si sente, due punti sì; in crescendo si può salire un po' di più ma non tornare giù
  const push = (a, b, nrg) => {
    if (nrg === 'free' || !a.f || !b.f) return 0;
    const d = b.f.e - a.f.e, up = nrg === 'rise' ? 0.8 : nrg === 'wave' ? 0.7 : 0.4, dn = nrg === 'rise' ? 0.2 : nrg === 'wave' ? 0.6 : 0.4;
    return 2 * Math.max(0, d - up, -d - dn) + 2 * Math.max(0, Math.abs(d) - 1.3);
  };
  /* Da un riddim all'altro dentro lo stesso genere. Pesi imparati da 1.057 cambi veri di 694 selezioni, provati su selezioni tenute da parte:
     la scelta del selecta è tra le prime 3 di 26 nel 50% dei casi (con le regole generali 27%). Conta soprattutto che i due riddim siano della stessa stagione,
     poi lo stesso cantante che fa da ponte, il tempo, l'essere già suonati insieme, lo stesso produttore. Tonalità ed energia si aggiungono perché si sentono. */
  // AWAY: quanto costa in più uscire dal genere di registrazione quando si è chiesto di restare in zona, accelerare o rallentare
  const HOP = 3, BIS = 1, BRIDGE = 2, AWAY = 9; // BIS: tonalità in più nei set che partono da un brano; BRIDGE: freno al cantante-ponte, che nei mixtape c'è una volta su sei
  function hop(ctx, a, b, m, nrg) {
    const g = gap(a, b), j = g === null ? 0.08 : Math.abs(g), d = far(a.v, b.v), k = kin(a.w, b.w), dy = a.year && b.year ? Math.abs(a.year - b.year) : 5;
    const zone = m && m.year && b.year ? Math.abs(b.year - m.year) : dy; // la stagione del set, non solo quella del riddim prima: i selecta ci girano intorno
    const y = Math.max(dy, zone), co = ctx.near ? ctx.near.get(a.rid < b.rid ? a.rid + '>' + b.rid : b.rid + '>' + a.rid) || 0 : 0, seen = ctx.pairs.get(a.rid + '>' + b.rid) || 0;
    const v = 1.4 * Math.min(y, 12) / 5 + (y > 2 ? 0.45 : 0) + (y > 4 ? 1 : 0) + 9 * Math.min(j, 0.2) + 0.25 * (d === null ? 0.9 : d) + 0.64 * (1 - (k === null ? 0.5 : k))
      - (shares(a.t.artists, b.t.artists) ? 0.9 : 0) - (shares(a.t.producers, b.t.producers) ? 0.62 : 0) - (a.t.label && a.t.label === b.t.label ? 0.48 : 0) - 3.3 * Math.min(co, 0.4) - (seen ? 0.2 : 0);
    return HOP * v + 1.4 * tune(a, b) + 0.7 * push(a, b, nrg) + 0.6 * record(m, a, b);
  }
  // quanto costa sentire b subito dopo a
  function link(ctx, a, b, dir, m, nrg = 'even') {
    if (dir === 'genre' && a.rid !== b.rid) return hop(ctx, a, b, m, nrg);
    if (a.rid !== b.rid && (dir === 'same' || dir === 'stay' || dir === 'up' || dir === 'down') && (cut(a.g, b.g) ?? 1) <= 0.12) { // stesso genere di registrazione: i pesi imparati; in più la direzione del tempo e il mondo musicale
      const g = gap(a, b), back = g !== null && ((dir === 'up' && g < -0.01) || (dir === 'down' && g > 0.01)) ? 1.5 + 40 * Math.abs(g) : 0;
      return hop(ctx, a, b, m, nrg) + back + 0.6 * shift(m, a, b) + BIS * tune(a, b);
    }
    const g = gap(a, b), d = far(a.v, b.v), dy = a.year && b.year ? Math.abs(a.year - b.year) + (a.sure && b.sure ? 0 : 3) : 12;
    const j = g === null ? 0.08 : Math.abs(g);
    let c = j <= 0.02 ? j * 20 : 0.4 + (j - 0.02) * 60;
    if (g !== null && ((dir === 'up' && g < -0.01) || (dir === 'down' && g > 0.01))) c += 1.5 + 40 * Math.abs(g);
    const e = d === null ? 1.05 : d;
    c += 2.2 * Math.max(0, e - 0.55) + 5 * Math.max(0, e - 1.1);
    const roam = dir === 'eras' || dir === 'night' || dir === 'genre'; // cambiare genere fa parte del viaggio
    c += shift(m, a, b) + (roam ? 0.6 : 1) * record(m, a, b) + (roam ? 0.7 : 1) * push(a, b, nrg);
    if (a.rid === b.rid) return c + 0.5 * dy;
    if (dir === 'stay' || dir === 'same' || dir === 'up' || dir === 'down') c += AWAY; // uscire dal genere costa più che cambiare riddim restandoci
    const era = roam ? 0.4 : 1, seen = ctx.pairs.get(a.rid + '>' + b.rid) || 0;
    c += era * (0.15 * Math.min(dy, 30) + (dy > 5 ? 0.2 * Math.min(dy - 5, 10) : 0));
    if (a.t.label && a.t.label === b.t.label) c -= 0.35;
    if (shares(a.t.producers, b.t.producers)) c -= 0.45;
    if (seen) c -= 0.5 + 0.3 * Math.log(seen);
    return c + tune(a, b);
  }

  // la linea del set: dove dovrebbero stare tempo ed epoca in ogni punto, passando per i brani bloccati
  /* Una serata a capitoli: da un genere si passa a uno vicino. Chi parte già carico (ragga, dancehall) ha un picco presto, poi respira e risale.
     Generi: 0 ska, 1 rocksteady, 2 early reggae, 3 roots, 4 rub-a-dub, 5 digital, 6 ragga anni '90, 7 dancehall dal 2000, 8 one drop, 9 soca */
  const ROUTE = ['012345678', '12345678', '2345678', '345678', '45678', '5678', '678456', '784567', '845678', '978456'].map(x => [...x].map(Number));
  function chapters(n, s, all) {
    const from = top(s.g) < 0 ? 3 : top(s.g), path = ROUTE[from], k = Math.max(2, Math.min(path.length, Math.round(n / 16)));
    const q = (l, p) => { const a = l.filter(Boolean).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) * p)] : 0; };
    return path.slice(0, k).map((g, j) => {
      const l = all.filter(x => x.g && top(x.g) === g && x.g[g] >= 0.6), e = l.map(x => x.f && x.f.e);
      const last = j === k - 1, breath = j && g === 8 && !last; // il one drop in mezzo alla serata è il momento in cui si tira il fiato
      return { g, w: Array.from({ length: 10 }, (_, z) => +(z === g)), from: Math.round(j * n / k), to: Math.round((j + 1) * n / k), n: l.length,
        b: j ? q(l.map(x => x.b), 0.5) : s.b || q(l.map(x => x.b), 0.5), year: j ? q(l.map(x => x.year), 0.5) : s.year || q(l.map(x => x.year), 0.5),
        e0: j ? q(e, breath ? 0.4 : 0.3) : s.f ? s.f.e : q(e, 0.4), e1: q(e, breath ? 0.4 : last && g === 8 ? 0.35 : 0.88) };
    }).filter((c, j) => !j || c.n >= 12);
  }
  // l'energia della serata: ogni capitolo sale per tre quarti e lascia un po' alla fine; tempo ed epoca passano dall'uno all'altro senza gradini
  function night(n, ch) {
    ch.forEach((c, j) => { c.from = Math.round(j * n / ch.length); c.to = Math.round((j + 1) * n / ch.length); });
    return Array.from({ length: n }, (_, i) => {
      const j = Math.max(0, ch.findIndex(c => i < c.to)), c = ch[j], len = c.to - c.from, p = (i - c.from) / Math.max(1, len - 1), soft = Math.min(4, len / 4);
      const nb = i - c.from < soft && j ? ch[j - 1] : c.to - i <= soft && ch[j + 1] ? ch[j + 1] : null, d = nb ? (i - c.from < soft ? i - c.from + 0.5 : c.to - i - 0.5) / soft : 1, mixv = k => nb ? c[k] * (0.5 + d / 2) + nb[k] * (0.5 - d / 2) : c[k];
      return { b: mixv('b'), year: mixv('year'), e: c.e0 + (c.e1 - c.e0) * (p < 0.75 ? p / 0.75 : 1 - 0.35 * (p - 0.75) / 0.25), g: c.w, near: nb ? nb.w : null, ch: j };
    });
  }
  // quanti brani su ogni riddim: numeri diversi tra loro, mai tutti uguali, come fa un selecta che si ferma di più dove la pista risponde
  const riddims = n => Math.max(2, Math.round(4 * Math.pow(n / 10, 0.73)));
  function plan(n, rnd) {
    const k = riddims(n), avg = n / k, min = avg >= 3 ? 2 : 1, max = Math.min(12, Math.ceil(avg * 1.9)), l = Array.from({ length: k }, () => Math.max(min, Math.min(max, Math.round(avg * (0.45 + 1.1 * rnd())))));
    for (let d = n - l.reduce((a, b) => a + b, 0), z = 0; d && z < 9999; z++) { const i = Math.floor(rnd() * k), v = l[i] + Math.sign(d); if (v >= min && v <= max) { l[i] = v; d -= Math.sign(d); } }
    return l;
  }
  // a ondate: circa ogni 25 brani si sale e si torna a respirare, e ogni ondata arriva un po' più in alto; l'ultima resta su fino quasi alla fine
  function wave(i, N) {
    const k = Math.max(1, Math.round(N / 25)), x = i / Math.max(1, N - 1) * k, j = Math.min(k - 1, Math.floor(x)), p = x - j, high = 0.65 + 0.35 * (k > 1 ? j / (k - 1) : 1);
    return high * (p < 0.7 ? Math.sin(Math.PI / 2 * p / 0.7) : 1 - (j === k - 1 ? 0.35 : 0.8) * (p - 0.7) / 0.3);
  }
  function line(opt, s, fixed, peak) {
    const N = opt.n, y1 = s.year >= 1992 ? 1970 : 2008, steps = opt.run === 'one' ? N - 1 : (N - 1) / 2.6;
    const top = opt.dir === 'up' ? Math.min(0.22, steps * 0.022) : opt.dir === 'down' ? -Math.min(0.18, steps * 0.02) : 0;
    const at = i => { const p = N > 1 ? i / (N - 1) : 0; return { b: s.b * (1 + top * p), year: opt.dir === 'eras' ? s.year + (y1 - s.year) * p : s.year, e: s.f && opt.nrg !== 'free' ? s.f.e + (opt.nrg === 'rise' ? Math.max(0, peak - s.f.e) * p : opt.nrg === 'wave' ? wave(i, N) * Math.max(0.8, peak - s.f.e) : 0) : 0 }; };
    const pts = [...fixed].filter(([i]) => i < N).sort((a, b) => a[0] - b[0]).map(([i, x]) => ({ i, db: x.b && s.b ? x.b - at(i).b : 0, dy: x.year && s.year ? x.year - at(i).year : 0, de: x.f && at(i).e ? x.f.e - at(i).e : 0 }));
    return Array.from({ length: N }, (_, i) => {
      const g = at(i), a = [...pts].reverse().find(p => p.i <= i), b = pts.find(p => p.i >= i);
      if (!a) return g;
      const k = b && b.i > a.i ? (i - a.i) / (b.i - a.i) : 0, m = b ? 1 : Math.max(0, 1 - (i - a.i) / 6);
      return { b: g.b && g.b + (b ? a.db + (b.db - a.db) * k : a.db * m), year: g.year && g.year + (b ? a.dy + (b.dy - a.dy) * k : a.dy * m), e: g.e && g.e + (b ? a.de + (b.de - a.de) * k : a.de * m) };
    });
  }
  function off(x, g, s, dir, nrg, long = 0) { // quanto un brano è fuori dalla linea
    let c = 0;
    const near = dir === 'stay' || dir === 'same', rise = nrg === 'rise' || nrg === 'wave'; // salendo di energia si passa facilmente dai cantanti ai deejay
    if (g.b) c += x.b ? 22 * Math.max(0, Math.abs(x.b / g.b - 1) - 0.015) : 1.5;
    if (g.year) c += x.year ? (x.sure ? 0 : 0.5) + (dir === 'eras' ? 0.3 * Math.max(0, Math.abs(x.year - g.year) - 3) : (near ? 0.3 : 0.16) * Math.max(0, Math.abs(x.year - g.year) - 4 - 4 * long)) : 2.5;
    if (dir === 'night') { // il genere è quello del capitolo; al confine va bene anche quello accanto
      const d = x.g ? Math.min(cut(x.g, g.g), g.near ? cut(x.g, g.near) : 9) : 0.4;
      return c + 9 * Math.max(0, d - 0.08) + (x.f ? 1.8 * Math.max(0, Math.abs(x.f.e - g.e) - 0.4) : 1);
    }
    if (dir === 'genre') return 5 * Math.max(0, (cut(x.g, s.g) ?? 0.3) - 0.1) + (g.e && x.f ? (rise ? 8 * Math.max(0, Math.abs(x.f.e - g.e) - 0.15) : 1.2 * Math.max(0, Math.abs(x.f.e - g.e) - 0.4)) : rise ? 1.5 : 0.6); // dentro un genere l'energia varia poco: una salita va cercata con più forza. Tempo ed epoca seguono i brani: conta il passaggio, non la partenza
    // restare in zona vuol dire anche restare nel mondo da cui si è partiti; accelerando o rallentando ce ne si può allontanare, ma piano
    if (dir !== 'eras') { const k = kin(x.w, s.w); c += (near ? 4 : 1.5) * Math.max(0, (near ? 0.75 : 0.5) - (k === null ? 0.4 : k)) + (near && !rise ? 1.5 : 0.5) * Math.max(0, turn(x.o, s.o) - 0.4); }
    if (dir !== 'eras') { const d = far(x.v, s.v); c += 0.7 * Math.max(0, (d === null ? 1.05 : d) - 0.9); }
    if (dir !== 'eras') { const d = cut(x.g, s.g); c += d === null ? 0.8 : (near ? 6 : 3) * Math.max(0, d - (near ? 0.08 : 0.2)); }
    if (g.e && x.f) { const d = Math.abs(x.f.e - g.e); c += (dir === 'eras' ? 0.3 : rise ? 2 : 1.2) * (1.6 * Math.max(0, d - 0.4) + 1.8 * Math.max(0, d - 1.1)) + (x.f.own ? 0 : 0.15); }
    return c;
  }
  // «Stesso genere e BPM»: chi non è registrato come la partenza, o è fuori dalla fascia di tempo, non entra
  const strict = (s, x, wide) => {
    const d = cut(x.g, s.g), k = kin(x.w, s.w), f = far(x.v, s.v);
    return !x.b || (s.b && Math.abs(x.b / s.b - 1) > wide) || (d === null ? !!s.g : d > 0.1) || (k !== null && k < 0.35) || (f !== null && f > 1.6);
  };
  // due brani dello stesso riddim fanno serie solo se sono la stessa incisione: anno e tempo uguali o quasi, suono vicino
  const together = (a, b, max, wide = 0) => { // wide: si accetta anche un'altra versione dello stesso riddim, se è vicina per anni, genere e suono
    const g = gap(a, b), d = far(a.v, b.v), y = Math.abs(a.year - b.year), sure = a.sure && b.sure;
    if (g === null || Math.abs(g) > max || !a.year || !b.year || y > (sure ? 2 : 4) + wide) return false;
    if (wide > 2 && (cut(a.g, b.g) ?? 1) > 0.3) return false;
    return d === null ? sure && (y === 0 || (wide > 2 && y <= 2)) : d <= (sure ? 1.1 : 0.8) + 0.1 * wide;
  };
  const usable = (ctx, opt, t) => !(t.flags & 2) && !/christmas|xmas|santa claus/i.test(t.title) && !opt.avoid.has(t.id) && (!opt.pv || ctx.can(t) === 1);

  /* I classici di un genere: quanto è noto un brano e quanto è importante il suo riddim.
     Fama = ascolti (in scala logaritmica, rispetto al più ascoltato del genere) e presenza nei mixtape; il riddim vale la somma dei suoi brani noti,
     ognuno la metà del precedente: così contano i riddim con tanti brani famosi e non quelli con un solo successo. */
  function classics(ctx, opt) {
    const l = [];
    for (const t of ctx.tunes) {
      const g = ctx.gen(t.id);
      if (!g || g[opt.gen] < 0.6 || !ctx.snd.has(t.id) || !usable(ctx, opt, t)) continue;
      l.push({ t, pop: Math.log1p(t.pop || 0), mix: Math.log1p(ctx.mx.get(t.id) || 0) });
    }
    const p = Math.max(1, ...l.map(x => x.pop)), m = Math.max(1, ...l.map(x => x.mix)), rid = new Map();
    for (const x of l) x.own = 0.85 * x.pop / p + 0.15 * x.mix / m;
    l.sort((a, b) => b.own - a.own);
    for (const x of l) { const r = rid.get(x.t.riddim) || { s: 0, k: 1 }; r.s += x.own * r.k; r.k /= 2; rid.set(x.t.riddim, r); }
    const top = Math.max(0.01, ...[...rid.values()].map(r => r.s));
    for (const x of l) x.fame = 0.75 * x.own + 0.25 * rid.get(x.t.riddim).s / top;
    return l.sort((a, b) => b.fame - a.fame);
  }
  // apertura: uno dei brani più noti, di energia media se poi si deve salire, e meglio se il suo riddim ha altri brani da mettere in fila
  function opener(ctx, opt, pool, rnd) {
    const es = pool.map(x => (ctx.feel(x.t.id) || {}).e).filter(Boolean).sort((a, b) => a - b), e0 = es.length ? es[Math.floor(es.length * (opt.nrg === 'even' ? 0.5 : opt.nrg === 'rise' ? 0.1 : 0.2))] : 0;
    const n = new Map(); for (const x of pool) n.set(x.t.riddim, (n.get(x.t.riddim) || 0) + 1);
    let best = null, bc = -Infinity;
    for (const x of pool.slice(0, Math.max(12, Math.ceil(pool.length * 0.35)))) {
      const f = ctx.feel(x.t.id), c = 4 * x.fame - (f && e0 ? (opt.nrg === 'even' ? 0.5 : 2) * Math.abs(f.e - e0) : opt.nrg === 'even' ? 0.5 : 2) + (opt.run === 'one' ? 0 : 0.2 * Math.min(4, n.get(x.t.riddim))) - 0.35 * Math.log(-Math.log(rnd() * 0.998 + 0.001));
      if (c > bc) { bc = c; best = x.t; }
    }
    return best;
  }
  // quanto sono lontani due riddim: stessi pesi di «hop», ma sul riddim intero (stagione, tempo, base, cantanti in comune tra i brani noti)
  function apart(ctx, a, b) {
    const co = ctx.near ? ctx.near.get(a.id < b.id ? a.id + '>' + b.id : b.id + '>' + a.id) || 0 : 0, d = far(a.v, b.v), k = kin(a.w, b.w), c = clash(a.f, b.f);
    const dy = a.year && b.year ? Math.abs(a.year - b.year) : 5, j = a.b && b.b ? Math.abs(b.b / a.b - 1) : 0.08;
    return 1.4 * Math.min(dy, 12) / 5 + (dy > 2 ? 0.45 : 0) + (dy > 4 ? 2.5 : 0) + 9 * Math.min(j, 0.2) + 0.25 * (d === null ? 0.9 : d) + 0.64 * (1 - (k === null ? 0.5 : k)) + 0.8 * (c === null ? 0.5 : c)
      - (shares(a.cast, b.cast) ? 0.7 : 0) - (shares(a.prod, b.prod) ? 0.62 : 0) - 3.3 * Math.min(co, 0.4);
  }
  /* Prima i riddim, poi i brani, come fa un selecta con la borsa dei dischi: dal riddim d'apertura il gruppo cresce aggiungendo ogni volta
     quello che sta meglio con i vicini già scelti, e tra due che stanno bene uguale il più famoso. */
  function crate(ctx, opt, l, start, size, need) {
    const by = new Map(), avg = (x, k) => { const a = x.map(y => y[k]).filter(Boolean); return a.length ? a[0].map((_, i) => a.reduce((s, y) => s + y[i], 0) / a.length) : null; }, mid = a => { a = a.filter(Boolean).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    for (const x of l) { if (!by.has(x.t.riddim)) by.set(x.t.riddim, []); by.get(x.t.riddim).push(x); }
    if (!by.has(start.riddim)) by.set(start.riddim, [{ t: start, fame: 1 }]);
    const rs = [...by].map(([id, a]) => { const it = a.slice(0, 6).map(x => item(ctx, x.t)); return { id, a, s: a.slice(0, 4).reduce((s, x, i) => s + x.fame / 2 ** i, 0) / 2, year: mid(it.map(x => x.year)), b: mid(it.map(x => x.b)), v: avg(it, 'v'), w: avg(it, 'w'), f: it[0].f, cast: a.slice(0, 10).flatMap(x => x.t.artists), prod: it.flatMap(x => x.t.producers), d: [] }; });
    const out = [], rest = new Set(rs);
    let r = rs.find(x => x.id === start.riddim), tunes = 0;
    while (r) {
      out.push(r); rest.delete(r); tunes += Math.min(CUTS, r.a.length);
      if (out.length >= size && tunes >= need) break;
      let bc = -Infinity, nx = null;
      for (const x of rest) {
        x.d.push(apart(ctx, r, x)); x.d.sort((p, q) => p - q); x.d.length = Math.min(3, x.d.length); // contano i tre vicini più stretti, non tutto il gruppo: un set lungo può spostarsi
        const c = CRATE * x.s - x.d.reduce((p, q) => p + q, 0) / x.d.length;
        if (c > bc) { bc = c; nx = x; }
      }
      r = nx;
    }
    return out.flatMap(x => x.a.slice(0, CUTS)).sort((x, y) => y.fame - x.fame);
  }
  const CRATE = 10, CUTS = 5;
  /* La stessa borsa per i set che partono da un brano: qui il gruppo segue anche la linea del set. Per ogni punto della scaletta (tempo, epoca, genere, energia previsti)
     si sceglie il riddim che ci sta meglio e che lega con quelli già scelti; k = quante volte i riddim che servono. Un riddim rifatto negli anni conta come incisioni diverse. */
  function bag(ctx, opt, all, goal, s, fixed, nrg, k) {
    const n = opt.n, size = opt.run === 'one' ? n : riddims(n), by = new Map(), mid = a => { a = a.filter(Boolean).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    const avg = (x, f) => { const a = x.map(y => y[f]).filter(Boolean); return a.length ? a[0].map((_, i) => a.reduce((p, y) => p + y[i], 0) / a.length) : null; };
    for (const x of all) { if (!by.has(x.rid)) by.set(x.rid, []); by.get(x.rid).push(x); }
    const groups = [];
    const group = a => {
      a.sort((x, y) => y.q - x.q);
      const h = a.slice(0, 6), es = h.map(x => x.f && x.f.e).filter(Boolean), os = h.map(x => x.o).filter(o => o !== null), f = (h.find(x => x.f && x.f.k) || h[0]).f;
      return { id: a[0].rid, a, s: a.slice(0, 4).reduce((p, x, i) => p + x.q / 2 ** i, 0) / 3.2, year: mid(h.map(x => x.year)), sure: true, b: mid(h.map(x => x.b)), v: avg(h, 'v'), w: avg(h, 'w'), g: avg(h, 'g'),
        o: os.length ? os.reduce((p, o) => p + o, 0) / os.length : null, f: f && es.length ? { ...f, e: es.reduce((p, e) => p + e, 0) / es.length } : f, cast: a.slice(0, 10).flatMap(x => x.t.artists), prod: h.flatMap(x => x.t.producers), d: [] };
    };
    for (const a of by.values()) { // un salto di oltre tre anni o del 6% nel tempo separa due incisioni dello stesso riddim
      a.sort((x, y) => x.year - y.year || x.b - y.b);
      let l = [];
      for (const x of a) { const p = l[l.length - 1]; if (p && (x.year - p.year > 3 || Math.abs(x.b / (p.b || x.b) - 1) > 0.06)) { groups.push(group(l)); l = []; } l.push(x); }
      groups.push(group(l));
    }
    const long = Math.min(1, Math.max(0, (n - 30) / 120)), rest = new Set(groups), out = [], locked = [...fixed].map(([i, x]) => ({ ...group([x]), i })), stay = opt.dir === 'same' || opt.dir === 'stay', eras = opt.dir === 'eras', reach = stay ? n : Math.max(3, n * 0.2);
    const near = x => { for (const y of rest) y.d.push([apart(ctx, x, y), x.i]); };
    const ties = (y, i) => { const l = y.d.filter(d => Math.abs(d[1] - i) <= reach).map(d => d[0]).sort((p, q) => p - q).slice(0, 3); return l.length ? l.reduce((p, q) => p + q, 0) / l.length : 0; }; // quanto lega con i tre più vicini tra quelli scelti per quel tratto di set
    const base = new Map(), cost = (y, i) => { if (!base.has(i)) base.set(i, new Map()); const m = base.get(i); if (!m.has(y)) m.set(y, off(y, goal[i], s, opt.dir, nrg, long)); return m.get(y); };
    locked.forEach(near);
    for (let z = 0; z < Math.ceil(k * size) && rest.size; z++) {
      const i = Math.round((z < size ? z / Math.max(1, size - 1) : (z % size + 0.5) / size) * (n - 1)); // un giro lungo tutta la linea, poi un altro
      let bc = Infinity, nx = null;
      for (const y of rest) { const c = (stay ? 0.8 : 1.6) * cost(y, i) + (eras && y.year ? 0.5 * Math.max(0, Math.abs(y.year - goal[i].year) - 2) : 0) + ties(y, i) - 2 * Math.min(1.2, y.s) - 0.25 * Math.min(4, y.a.length); if (c < bc) { bc = c; nx = y; } }
      nx.i = i; out.push(nx); rest.delete(nx); near(nx);
    }
    const ids = new Set(locked.map(x => x.id));
    return [...out.flatMap(y => y.a), ...groups.filter(y => ids.has(y.id) && rest.has(y)).flatMap(y => y.a)]; // i riddim dei brani fermi ci sono sempre
  }
  // salti di tempo che la pista sente
  const jolts = (ctx, o, max = 0.07) => o.reduce((c, t, i) => { const g = i && o[i - 1].riddim !== t.riddim ? gap(item(ctx, o[i - 1]), item(ctx, t)) : 0; return c + (Math.abs(g || 0) > max); }, 0);
  // una serata deve viaggiare: quanti capitoli non si sentono (meno di metà del loro spazio)
  function skipped(ctx, opt, o) {
    if (opt.dir !== 'night' || !o.length) return 0;
    const gs = o.map(t => top(item(ctx, t).g)), path = ROUTE[gs[0] < 0 ? 3 : gs[0]], k = Math.max(2, Math.min(path.length, Math.round(opt.n / 16)));
    return path.slice(0, k).filter(g => gs.filter(x => x === g).length < 0.5 * o.length / k).length;
  }
  // si comincia da pochi riddim ben legati e si allarga la borsa solo se il set non si riempie o fa salti
  function tight(ctx, opt, wide) {
    let best = [], bad = 0;
    for (const k of opt.dir === 'night' ? [4, 0] : [4, 10, 0]) {
      if (k === 10 && best.length < opt.n) continue; // troppo pochi brani: si passa subito a tutti i riddim
      if (!k && best.length >= opt.n && opt.n > 60) break; // nei set lunghi un salto isolato non vale altri secondi di attesa
      const o = search(ctx, opt, wide, k), j = jolts(ctx, o) + 2 * skipped(ctx, opt, o);
      if (o.length > best.length || (o.length === best.length && j < bad)) { best = o; bad = j; }
      if (best.length >= opt.n && !bad) break;
    }
    return best;
  }
  function byGenre(ctx, opt) {
    const l = classics(ctx, opt), rnd = opt.rnd || Math.random;
    if (!l.length) return [];
    const fame = new Map(l.map(x => [x.t.id, x.fame])), size = opt.run === 'one' ? opt.n : riddims(opt.n);
    const start = opt.fixed && opt.fixed.get(0) || opener(ctx, opt, l.slice(0, Math.max(60, 3 * opt.n)), rnd);
    if (!fame.has(start.id)) fame.set(start.id, 1);
    let best = [], bad = 0;
    for (const k of [2.5, 4, 7, 1e9]) { // la borsa ha più del doppio dei riddim che servono; si allarga solo se il set non si riempie o fa salti
      const pool = crate(ctx, opt, l, start, Math.ceil(k * size), k * opt.n);
      const o = search({ ...ctx, start, tunes: pool.map(x => x.t), fame }, opt, 9);
      const j = jolts(ctx, o);
      if (o.length > best.length || (o.length === best.length && j < bad)) { best = o; bad = j; }
      if ((best.length >= opt.n && !bad) || pool.length >= l.length) break;
    }
    return best;
  }

  // se nella fascia di tempo prevista i brani non bastano, si riprova senza fascia
  function build(ctx, opt) {
    if (opt.dir === 'genre') return byGenre(ctx, opt);
    if (opt.dir === 'same') { // la fascia si allarga da 2,5% a 6%, mai il genere: piuttosto meno brani
      let best = [];
      for (const w of [0.025, 0.04, 0.06]) { const l = opt.n > 60 ? search(ctx, opt, w) : tight(ctx, opt, w); if (l.length > best.length) best = l; if (best.length >= opt.n) break; }
      return best;
    }
    const a = tight(ctx, opt, 0.06);
    if (a.length >= opt.n) return a;
    const b = tight(ctx, opt, 9);
    return b.length > a.length ? b : a;
  }
  function search(ctx, opt, wide, bagK = 0) { // bagK: quanti riddim in borsa, in multipli di quelli che servono; 0 = tutti
    const rnd = opt.rnd || Math.random, s = item(ctx, ctx.start), dir = opt.dir;
    const fixed = new Map([...(opt.fixed || [])].map(([i, t]) => [i, item(ctx, t)]));
    fixed.set(0, s);
    if (!s.b) { const r = ctx.rid(s.rid); s.b = felt(r && r.bpm); }
    fill(ctx, s);
    const lock = [...fixed.values()], lockId = new Set(lock.map(x => x.id)), lockSong = new Set(lock.map(x => x.song)), lockFam = new Set(lock.map(x => x.fam));
    const near0 = dir === 'same' || dir === 'stay' || dir === 'genre', goal0 = line(opt, s, fixed, 0), free0 = dir === 'night', hits = dir === 'genre', lo = !free0 && !hits && s.b && Math.min(...goal0.map(g => g.b)) * (1 - Math.min(wide, 1)), hi = Math.max(...goal0.map(g => g.b)) * (1 + wide);
    let all = [];
    for (const t of ctx.tunes) {
      if (lockId.has(t.id) || !ctx.snd.has(t.id) || !usable(ctx, opt, t)) continue;
      const x = item(ctx, t);
      if (lockSong.has(x.song) || (dir === 'same' ? strict(s, x, wide) : lo && (x.b < lo || x.b > hi))) continue;
      if (hits) x.q = 16 * ctx.fame.get(x.id);
      x.n = x.q + (x.v ? 0 : -0.3) - 0.45 * Math.log(-Math.log(rnd() * 0.998 + 0.001)); // qualità, con un po' di caso per avere proposte diverse
      all.push(x);
    }
    // fin dove può salire l'energia: 4 punti al massimo, e non oltre quello che c'è davvero tra i brani adatti
    let peak = 0;
    if ((opt.nrg === 'rise' || opt.nrg === 'wave') && s.f) {
      const es = all.filter(x => x.f && (dir === 'eras' || !s.g || (cut(x.g, s.g) ?? 1) <= (near0 ? 0.15 : 0.35))).map(x => x.f.e).sort((a, b) => a - b);
      peak = Math.min(s.f.e + (opt.nrg === 'wave' ? 2 : Math.min(4, 0.35 * (opt.n - 1))), es.length ? es[Math.floor(es.length * 0.96)] : 10);
    }
    const ch = free0 ? chapters(opt.n, s, all) : null, goal = ch && ch.length > 1 ? night(opt.n, ch) : line(opt, s, fixed, peak), nrg = free0 ? 'wave' : opt.nrg;
    if (hits && opt.nrg !== 'even') { // la salita segue l'energia che i classici hanno davvero: ogni brano ha il suo posto e i più carichi non finiscono a metà set
      const es = all.filter(x => x.f).map(x => x.f.e).sort((a, b) => a - b), q = p => es[Math.min(es.length - 1, Math.floor(es.length * p))];
      if (es.length) goal.forEach((g, i) => { if (i) g.e = opt.nrg === 'rise' ? q(0.08 + 0.86 * i / (opt.n - 1)) : q(0.15 + 0.75 * Math.min(1, wave(i, opt.n))); });
    }
    if (bagK && !hits) all = bag(ctx, opt, all, goal, s, fixed, nrg, bagK);
    const quota = opt.run === 'one' ? null : plan(opt.n, rnd);
    const byRid = new Map();
    for (const x of all) { if (!byRid.has(x.rid)) byRid.set(x.rid, []); byRid.get(x.rid).push(x); }
    const near = i => [i - 3, i - 2, i - 1, i + 1, i + 2, i + 3].map(k => fixed.get(k)).filter(Boolean);
    // un brano bloccato non deve arrivare di colpo: nei tre posti prima si va verso il suo mondo e la sua voce
    const lead = (x, i) => { for (let d = 1; d <= 3; d++) { const f = fixed.get(i + d); if (f) { const k = kin(x.w, f.w); return (4 - d) * (3 * Math.max(0, 0.85 - (k === null ? 0.4 : k)) + 0.5 * turn(x.o, f.o)); } } return 0; };
    const WIDTH = 70, long = Math.min(1, Math.max(0, (opt.n - 30) / 120)); // in un set lungo la «zona» si allarga un po', altrimenti i riddim con tanti brani finiscono
    // quanti brani diversi si possono mettere in fila a partire da questo, sullo stesso riddim
    const depth = x => { if (x.dep === undefined) { const a = new Set([x.t.artists[0]]); for (const y of byRid.get(x.rid) || []) if (y !== x && a.size < 12 && together(x, y, 0.03, 4)) a.add(y.t.artists[0]); x.dep = a.size; } return x.dep; };
    let beam = [{ x: s, prev: null, run: 1, c: 0, i: 0, m: mood(null, s), k: 0, need: quota ? quota[0] : 1 }];
    const most = hits ? Math.max(2, Math.round(opt.n / 12)) : Infinity; // tra i classici i più famosi sono spesso dello stesso artista: qualche brano a testa
    const free = (st, x, i) => { // costo degli stessi artisti; Infinity se brano, titolo o riddim sono già usati
      let c = 0, k = 0;
      for (let p = st; p; p = p.prev) {
        if (p.x.id === x.id || p.x.song === x.song || (p.x.fam === x.fam && !(p.x.rid === x.rid && i - p.i <= st.run))) return Infinity;
        if (shares(p.x.t.artists, x.t.artists) && ++k >= most) return Infinity;
        if (p === st && x.rid !== p.x.rid && (hits || quota)) { if (near0 || dir === 'up' || dir === 'down') { if (!hits && shares(p.x.t.artists, x.t.artists)) c += BRIDGE; } continue; } // lo stesso cantante che apre il riddim nuovo è il modo più naturale di cambiare
        if (shares(p.x.t.artists, x.t.artists)) c += i - p.i <= 4 ? 5 : i - p.i <= 20 ? 1.5 : 0.4; // in una serata lo stesso artista torna, ma non subito
      }
      for (const f of near(i)) if (shares(f.t.artists, x.t.artists)) c += 4;
      return c;
    };
    const close = st => !quota ? 0 : 0.9 * Math.min(4, Math.max(0, st.need - st.run)) + (st.run === 1 ? 2 : 0); // riddim lasciato prima del previsto
    const after = st => { const k = st.k + 1; return { k, need: quota ? Math.min(12, (quota[k] || quota[quota.length - 1]) + Math.min(2, Math.max(0, st.need - st.run))) : 1 }; };
    for (let i = 1; i < opt.n; i++) {
      const next = [], f = fixed.get(i), g = goal[i];
      const scored = f ? [] : all.map(x => [off(x, g, s, dir, nrg, long) + lead(x, i) - 0.8 * x.n, x]).sort((a, b) => a[0] - b[0]).slice(0, opt.n > 40 ? 600 : 900);
      for (const cap of dir === 'same' ? [0.035, 0.05] : [0.035, 0.05, 0.08, hits ? 0.16 : 9]) { // prima i passaggi stretti; si allarga solo se non c'è altra strada
        for (const st of beam) {
          if (f) {
            const same = f.rid === st.x.rid;
            next.push({ x: f, prev: st, i, run: same ? st.run + 1 : 1, c: st.c + link(ctx, st.x, f, dir, st.m, nrg) + (same ? 0 : close(st)), ...(same ? { k: st.k, need: st.need } : after(st)) });
            continue;
          }
          let on = 0;
          // si resta sullo stesso riddim: prima sulla stessa incisione, poi, se è finita e la serie è ancora corta, su un'altra versione vicina
          if (quota && st.run < st.need + 2) for (const wide of [st.need > 4 && st.run > 2 ? 2 : 0, 4]) {
            if (wide === 4 && (on || st.run >= st.need)) break;
            for (const x of byRid.get(st.x.rid) || []) {
              if (!together(st.x, x, 0.03, wide)) continue;
              const a = free(st, x, i);
              if (a < 9) { next.push({ x, prev: st, i, run: st.run + 1, k: st.k, need: st.need, c: st.c + link(ctx, st.x, x, dir, st.m, nrg) + 0.5 * off(x, g, s, dir, nrg, long) + lead(x, i) - 0.8 * x.n + a + (st.run >= st.need ? 1.2 : 0) + (wide === 4 ? 0.4 : 0) }); if (a < 2) on++; }
            }
          }
          if (on && quota && st.run < Math.min(st.need, Math.ceil(st.need * 0.7))) continue; // la serie è appena cominciata: non si cambia
          const loc = [], nx = after(st);
          for (const [o, x] of scored) {
            const j = gap(st.x, x);
            if (x.rid === st.x.rid || lockFam.has(x.fam) || (j !== null ? Math.abs(j) > cap : cap < 0.08)) continue;
            loc.push([o + link(ctx, st.x, x, dir, st.m, nrg) + (quota ? 1.3 * Math.min(5, Math.max(0, nx.need - depth(x))) : 0), x]);
          }
          loc.sort((a, b) => a[0] - b[0]);
          let k = 0;
          for (const [c, x] of loc) {
            const a = free(st, x, i);
            if (a === Infinity) continue;
            next.push({ x, prev: st, i, run: 1, ...nx, c: st.c + c + a + close(st) });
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
    let best = beam.reduce((a, b) => b.c + close(b) < a.c + close(a) ? b : a);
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
    const pool = dir === 'genre' ? classics(ctx, opt) : null, fame = pool && new Map(pool.map(x => [x.t.id, x.fame]));
    let best = null, bc = Infinity;
    for (const same of serie ? [true, false] : [false]) {
      for (const t of pool ? pool.map(x => x.t) : ctx.tunes) {
        if (same !== (t.riddim === old.rid) && (same || serie)) continue;
        if (ids.has(t.id) || !ctx.snd.has(t.id) || !usable(ctx, opt, t)) continue;
        const x = item(ctx, t);
        if (dir === 'same' && strict(s, x, 0.06)) continue;
        if (songs.has(x.song) || (!same && fams.has(x.fam))) continue;
        if (same && ![prev, next].some(n => n && n.rid === x.rid && together(n, x, 0.04, 2))) continue;
        const c = (prev ? link(ctx, prev, x, dir, around, opt.nrg) : 0) + (next ? link(ctx, x, next, dir, around, opt.nrg) : 0) + (shares(t.artists, close) ? 5 : 0) - 0.8 * (fame ? 16 * fame.get(t.id) : x.q);
        if (c < bc) { bc = c; best = t; }
      }
      if (best) return best;
    }
    return best;
  }
  return { build, swap, classics, riddims, felt, far, kin, cut, genre, top, mood, item, link, feel, clash };
})();
if (typeof module !== 'undefined') module.exports = Selecta;
