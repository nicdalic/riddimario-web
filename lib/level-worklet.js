/* Volume uniforme: gira nel thread audio del browser. L'audio passa con 0,8 s di ritardo, così il livello si misura prima che si senta.
   Misura: sonorità percepita secondo ITU-R BS.1770 (LUFS), senza contare silenzi e dissolvenze. Nulla viene conservato: solo il numero finale. */
const TARGET = -14, AHEAD = 0.8, UP = 12, DOWN = 14, CEIL = 0.89; // LUFS, secondi, dB, dB, picco massimo in uscita
const lufs = e => e > 0 ? -0.691 + 10 * Math.log10(e) : -120, power = l => Math.pow(10, (l + 0.691) / 10);

class Meter {
  constructor(sr, guess, known) {
    this.n = Math.round(sr / 10); this.guess = guess; this.known = known; this.q = [0, 0, 0]; this.win = []; this.sum = 0; this.k = 0; this.sec = 0; this.level = known ?? guess;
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
    if (this.known === null) { const p = 0.5 / (0.5 + this.sec * this.sec); this.level = lufs(m) * (1 - p) + this.guess * p; }
    this.true = lufs(m);
  }
}

class Level extends AudioWorkletProcessor {
  constructor() {
    super();
    this.la = Math.round(sampleRate * AHEAD / 128) * 128; this.size = this.la + 128;
    this.L = new Float32Array(this.size); this.R = new Float32Array(this.size); this.pk = new Float32Array(this.size / 128);
    this.w = 0; this.mute = 0; this.held = false; this.lim = 1; this.g = 1; this.told = 0;
    this.seg = this.make({ guess: -12, known: null }, 0); this.next = null;
    this.port.onmessage = e => {
      const m = e.data;
      if (m.track) { const s = this.make(m, this.w); if (m.flush) { this.mute = this.w; this.seg = s; this.next = null; } else this.next = s; this.held = false; }
      if (m.flush) this.mute = this.w;
      if ('hold' in m) this.held = m.hold;
    };
  }
  make(m, at) { return { id: m.track || 0, at, meter: new Meter(sampleRate, m.guess, m.known ?? null), on: false }; }
  process(inp, out) {
    const o = out[0], l = inp[0][0], r = inp[0][1] || l, ol = o[0], or = o[1];
    if (this.held) return true;
    const at = this.w % this.size, m = (this.next || this.seg).meter;
    let pk = 0;
    for (let i = 0; i < 128; i++) { const a = l ? l[i] : 0, b = r ? r[i] : 0; this.L[at + i] = a; this.R[at + i] = b; pk = Math.max(pk, Math.abs(a), Math.abs(b)); m.add(a, b); }
    this.pk[at / 128] = pk;
    const rd = this.w - this.la; this.w += 128;
    if (this.next && rd >= this.next.at) { this.seg = this.next; this.next = null; }
    if (rd < 0 || rd < this.mute) return true;
    const p = rd % this.size, s = this.seg, want = Math.pow(10, Math.max(-DOWN, Math.min(UP, TARGET - s.meter.level)) / 20);
    // prima nota: guadagno già pronto. Poi ritocchi: più svelti nei primi secondi, poi lenti (1,5 dB al secondo) e non si avvertono
    const g0 = this.g, step = Math.pow(10, (s.meter.sec < 4 ? 5 : 1.5) * 128 / sampleRate / 20);
    if (!s.on) { this.g = want; if (this.pk[p / 128] > 0.002) s.on = true; } else this.g = Math.max(this.g / step, Math.min(this.g * step, want));
    // limitatore: guarda i 20 ms successivi e abbassa prima del picco, così alzare un brano non lo fa distorcere
    let top = 0; const nb = this.size / 128, look = Math.ceil(sampleRate * 0.02 / 128);
    for (let k = 0; k <= look; k++) top = Math.max(top, this.pk[(p / 128 + k) % nb]);
    const lim0 = this.lim, need = Math.min(1, CEIL / (top * this.g || 1e-9));
    this.lim = need < lim0 ? Math.max(need, lim0 - 0.25) : Math.min(need, lim0 + 128 / sampleRate / 0.15);
    for (let i = 0; i < 128; i++) {
      const t = (i + 1) / 128, g = (s.on && g0 ? g0 + (this.g - g0) * t : this.g) * (lim0 + (this.lim - lim0) * t);
      ol[i] = Math.max(-1, Math.min(1, this.L[p + i] * g)); if (or) or[i] = Math.max(-1, Math.min(1, this.R[p + i] * g));
    }
    if (s.id && s.meter.sec - this.told > 5 || s.meter.sec < this.told) { this.told = s.meter.sec; this.port.postMessage({ id: s.id, level: s.meter.true, sec: s.meter.sec, gain: 20 * Math.log10(this.g) }); }
    return true;
  }
}
registerProcessor('riddimario-level', Level);
