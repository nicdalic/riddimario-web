/* Volume uniforme: gira nel thread audio del browser. L'audio passa con un piccolo ritardo, così il livello si misura prima che si senta:
   0,05 s se il brano è già stato misurato (di solito lo è: il lettore ascolta in silenzio l'inizio del brano dopo), 0,25 s se è nuovo.
   Misura: sonorità percepita secondo ITU-R BS.1770 (LUFS), senza contare silenzi e dissolvenze. Nulla viene conservato: solo il numero finale. */
const TARGET = -14, NEW = 0.25, READY = 0.05, UP = 12, DOWN = 14, CEIL = 0.89; // LUFS, secondi, secondi, dB, dB, picco massimo in uscita
const REF = 2048, STEP = 4, STALE = 0.8; // campioni dell'attacco da riconoscere, uno ogni quanti, secondi di attesa al massimo
const lufs = e => e > 0 ? -0.691 + 10 * Math.log10(e) : -120, power = l => Math.pow(10, (l + 0.691) / 10);

class Meter {
  constructor(sr, guess, known, trust = 0.5) { // trust: quanto pesa «guess» rispetto a ciò che si misura (secondi al quadrato)
    this.n = Math.round(sr / 10); this.guess = guess; this.trust = trust; this.known = known; this.q = [0, 0, 0]; this.win = []; this.sum = 0; this.k = 0; this.sec = 0; this.level = known ?? guess;
    const pre = this.shelf(sr, 1681.974450955533, 3.999843853973347, 0.7071752369554196), hp = this.high(sr, 38.13547087602444, 0.5003270373238773);
    this.f = [0, 1].map(() => [{ c: pre, a: 0, b: 0 }, { c: hp, a: 0, b: 0 }]);
  }
  shelf(sr, f, g, q) { const K = Math.tan(Math.PI * f / sr), V = Math.pow(10, g / 20), B = Math.pow(V, 0.4996667741545416), a = 1 + K / q + K * K; return [(V + B * K / q + K * K) / a, 2 * (K * K - V) / a, (V - B * K / q + K * K) / a, 2 * (K * K - 1) / a, (1 - K / q + K * K) / a]; }
  high(sr, f, q) { const K = Math.tan(Math.PI * f / sr), a = 1 + K / q + K * K; return [1, -2, 1, 2 * (K * K - 1) / a, (1 - K / q + K * K) / a]; }
  add(l, r) {
    for (let c = 0; c < 2; c++) { let x = c ? r : l; for (const s of this.f[c]) { const y = s.c[0] * x + s.a; s.a = s.c[1] * x - s.c[3] * y + s.b; s.b = s.c[2] * x - s.c[4] * y; x = y; } this.sum += x * x; }
    if (++this.k < this.n) return;
    const e = this.sum / this.n; this.sum = 0; this.k = 0;
    if (lufs(e) > -60) this.sec += 0.1;
    // finestre di 400 ms ogni 100; all'inizio anche più corte, perché serve una prima risposta subito
    const w = (this.q[0] + this.q[1] + this.q[2] + e) / Math.min(4, 1 + this.q.filter(Boolean).length); this.q = [this.q[1], this.q[2], e];
    if (lufs(w) > -60) this.win.push(w);
    if (!this.win.length) return;
    const mean = l => l.reduce((a, b) => a + b, 0) / l.length, gate = mean(this.win) / 10, m = mean(this.win.filter(x => x > gate));
    // nei primi istanti conta anche il livello tipico dell'epoca del brano: un attacco piano o in dissolvenza non deve ingannare
    if (this.known === null) { const p = this.trust / (this.trust + this.sec * this.sec); this.level = lufs(m) * (1 - p) + this.guess * p; }
    this.true = lufs(m);
  }
}

class Level extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.ceil(sampleRate * 3 / 128) * 128;
    this.L = new Float32Array(this.size); this.R = new Float32Array(this.size); this.pk = new Float32Array(this.size / 128);
    this.ref = new Float32Array(REF); this.refN = 0; this.refId = 0;
    this.top = this.nb = 0; this.held = false; this.start({ guess: -12 });
    this.port.onmessage = e => {
      const m = e.data;
      if ('track' in m) { this.start(m); this.held = false; }
      if (m.flush) { this.mute = this.w + (m.skip || 0) * sampleRate; if (!('track' in m)) { this.wait = 0; this.refId = 0; } }
      if ('hold' in m) this.held = m.hold;
      if ('out' in m) this.out = m.out; // [inizio, fine] della dissolvenza in uscita, nell'orologio del motore audio
    };
  }
  /* Dopo il pre-ascolto muto il lettore torna a capo, ma Safari tiene da parte circa 0,4 s del punto in cui era arrivato e li fa uscire alla partenza:
     si sentiva un pezzetto di metà brano e poi l'inizio. Perciò nel pre-ascolto si memorizza l'attacco (43 ms) e alla partenza si tace finché non lo si riconosce. */
  learn(l, r) {
    for (let i = 0; i < 128 && this.refN < REF; i++) { const x = l[i] + r[i]; if (this.refN || Math.abs(x) > 0.004) this.ref[this.refN++] = x; }
  }
  // cerca l'attacco tra i campioni appena arrivati; restituisce da dove comincia, o -1
  find() {
    let e = 0; for (let k = 0; k < REF; k += STEP) e += this.ref[k] * this.ref[k];
    for (let c = Math.max(0, this.w - REF - 127); c <= this.w - REF; c++) {
      let d = 0, q = 0;
      for (let k = 0; k < REF; k += STEP) { const n = (c + k) % this.size, x = this.L[n] + this.R[n]; d += x * this.ref[k]; q += x * x; }
      if (d > 0 && d * d > 0.8 * e * q) return c;
    }
    return -1;
  }
  /* Passaggio senza buchi: il brano dopo parte in anticipo e resta qui, muto e fermo sul suo attacco, fino all'istante «at»; poi entra mentre l'altro esce.
     Così il tempo che il telefono impiega ad avviarlo non si sente. */
  ready(pk) {
    if (this.from < 0) {
      if (this.wait > 0) return false;
      if (this.mute > 0) this.from = this.mute; else if (pk > 0.004) this.from = this.w - 128; else return false;
    }
    if (currentTime < this.at) return false;
    const late = Math.min(this.size - 4 * REF, this.w - this.from);
    this.la = Math.max(this.la, Math.ceil(late / 128) * 128); this.mute = Math.max(this.mute, this.from); this.at = 0; this.in = this.mix * sampleRate;
    this.port.postMessage({ live: this.id, late: this.la / sampleRate });
    return true;
  }
  // pre: solo misura, non esce suono
  start(m) {
    const sure = Number.isFinite(m.known) || m.trust > 5;
    this.id = m.track || 0; this.pre = !!m.pre; this.meter = new Meter(sampleRate, m.guess, m.known ?? null, m.trust); this.on = false; this.told = 0;
    this.w = 0; this.mute = 0; this.lim = 1; this.g = 1; this.pk.fill(0);
    if (this.pre) { this.refN = 0; this.refId = this.id; }
    this.wait = !this.pre && this.id && this.refId === this.id && this.refN === REF ? STALE * sampleRate : 0; if (!this.pre) this.refId = this.wait ? this.id : 0;
    this.la = Math.ceil(sampleRate * (sure ? READY : NEW) / 128) * 128;
    this.out = null; this.at = m.at || 0; this.mix = m.mix || 0; this.from = -1; this.in = 0;
  }
  process(inp, out) {
    const o = out[0], l = inp[0][0], r = inp[0][1] || l, ol = o[0], or = o[1];
    if (this.held) return true;
    const at = this.w % this.size, m = this.meter;
    let pk = 0;
    for (let i = 0; i < 128; i++) { const a = l ? l[i] : 0, b = r ? r[i] : 0; this.L[at + i] = a; this.R[at + i] = b; pk = Math.max(pk, Math.abs(a), Math.abs(b)); m.add(a, b); }
    this.pk[at / 128] = pk;
    this.top = Math.max(this.top || 0, pk); if (++this.nb > sampleRate / 256) { this.port.postMessage({ beat: this.top }); this.top = this.nb = 0; } // ogni mezzo secondo: arriva suono?
    const rd = this.w - this.la; this.w += 128;
    if (this.pre && l && this.refN < REF) this.learn(l, r);
    if (this.wait > 0) {
      const c = this.find();
      if (c >= 0) { this.wait = 0; this.mute = c; } else { if (pk > 0.002) this.wait -= 128; this.mute = this.wait > 0 ? this.w : this.w - REF; }
    }
    if (this.id && (this.pre ? m.sec - this.told >= 1 : m.sec - this.told > 5)) { this.told = m.sec; this.port.postMessage({ id: this.id, pre: this.pre, level: m.true, sec: m.sec, gain: 20 * Math.log10(this.g) }); }
    if (this.at) { this.ready(pk); return true; }
    if (this.pre || rd < 0 || rd < this.mute) return true;
    const p = rd % this.size, want = Math.pow(10, Math.max(-DOWN, Math.min(UP, TARGET - m.level)) / 20);
    // prima nota: guadagno già pronto. Poi ritocchi: svelti nei primi secondi, poi lenti (1,5 dB al secondo) e non si avvertono
    const g0 = this.g, step = Math.pow(10, (m.sec < 1.5 ? 9 : m.sec < 4 ? 5 : 1.5) * 128 / sampleRate / 20);
    if (!this.on) { this.g = want; if (this.pk[p / 128] > 0.002) this.on = true; } else this.g = Math.max(this.g / step, Math.min(this.g * step, want));
    // limitatore: guarda i 20 ms successivi e abbassa prima del picco, così alzare un brano non lo fa distorcere
    let top = 0; const nb = this.size / 128, look = Math.ceil(sampleRate * 0.02 / 128);
    for (let k = 0; k <= look; k++) top = Math.max(top, this.pk[(p / 128 + k) % nb]);
    const lim0 = this.lim, need = Math.min(1, CEIL / (top * this.g || 1e-9));
    this.lim = need < lim0 ? Math.max(need, lim0 - 0.25) : Math.min(need, lim0 + 128 / sampleRate / 0.15);
    for (let i = 0; i < 128; i++) {
      const t = (i + 1) / 128;
      let g = (this.on && g0 ? g0 + (this.g - g0) * t : this.g) * (lim0 + (this.lim - lim0) * t);
      if (this.in > 0) { g *= Math.cos(Math.PI / 2 * this.in / (this.mix * sampleRate)); this.in--; }
      if (this.out) { const x = (currentTime + i / sampleRate - this.out[0]) / (this.out[1] - this.out[0]); if (x > 0) g *= x < 1 ? Math.cos(Math.PI / 2 * x) : 0; }
      ol[i] = Math.max(-1, Math.min(1, this.L[p + i] * g)); if (or) or[i] = Math.max(-1, Math.min(1, this.R[p + i] * g));
    }
    return true;
  }
}
registerProcessor('riddimario-level', Level);
