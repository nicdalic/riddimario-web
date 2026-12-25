// Analisi audio nel browser, senza librerie: BPM e tonalità (Camelot) da un segnale mono.
//   window.analyzeAudio(Float32Array, frequenza, centroBpm) -> { bpm, bpmConf, key, keyConf } oppure null
// Tutto resta sul dispositivo: nessun dato esce e l'audio non viene conservato.
(function (root) {
  'use strict';
  const SR = 11025;
  // riduce la frequenza di campionamento con una media mobile (filtro passa-basso semplice) e interpolazione
  function resample(x, sr) {
    if (sr === SR) return x;
    const k = sr / SR, n = Math.floor(x.length / k), out = new Float32Array(n), w = Math.max(1, Math.round(k));
    for (let pass = 0; pass < 2 && w > 1; pass++) {
      const y = new Float32Array(x.length);
      let s = 0;
      for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= w) s -= x[i - w]; y[i] = s / w; }
      x = y;
    }
    for (let i = 0; i < n; i++) { const p = i * k, a = Math.floor(p), f = p - a; out[i] = x[a] * (1 - f) + (x[a + 1] || 0) * f; }
    return out;
  }
  function makeFFT(n) {
    const lv = Math.log2(n), rev = new Uint32Array(n), c = new Float64Array(n / 2), s = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < lv; j++) r |= ((i >> j) & 1) << (lv - 1 - j); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = Math.sin(2 * Math.PI * i / n); }
    const win = new Float64Array(n);
    for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
    const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2);
    return (x, at) => {
      for (let i = 0; i < n; i++) { const j = rev[i]; re[j] = (x[at + i] || 0) * win[i]; im[i] = 0; }
      for (let len = 2; len <= n; len <<= 1) {
        const h = len >> 1, step = n / len;
        for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < h; j++, k += step) {
          const a = i + j, b = a + h, tr = re[b] * c[k] + im[b] * s[k], ti = im[b] * c[k] - re[b] * s[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
      for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
      return mag;
    };
  }

  /* ---- tonalità ---- */
  // profili di Temperley e Sha'ath, gli stessi usati per calcolare le tonalità dei riddim
  const PROF = [
    [[5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4], [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 1.5, 4]],
    [[6.6, 2, 3.5, 2.3, 4.6, 4, 2.5, 5.2, 2.4, 3.7, 2.3, 3.4], [6.5, 2.7, 3.5, 5.4, 2.6, 3.5, 2.5, 5.2, 4, 2.7, 4.3, 3.2]]
  ];
  // numero Camelot per nota (0 = La): maggiori (B) e minori (A)
  const CMAJ = [11, 6, 1, 8, 3, 10, 5, 12, 7, 2, 9, 4], CMIN = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
  function unit(v) {
    const m = v.reduce((a, b) => a + b, 0) / v.length, d = v.map(x => x - m), n = Math.hypot(...d) || 1;
    return d.map(x => x / n);
  }
  // picchi dello spettro, fotogramma per fotogramma: [frequenza, altezza rispetto al picco più forte]
  function peaksOf(x) {
    const N = 8192, fft = makeFFT(N), lo = Math.ceil(35 * N / SR), hi = Math.floor(2500 * N / SR), frames = [];
    for (let at = 0; at + N <= x.length; at += N / 2) {
      const m = fft(x, at), pk = [];
      let top = 0;
      for (let i = lo; i < hi; i++) if (m[i] > top) top = m[i];
      if (top < 1e-3) continue;
      for (let i = lo; i < hi; i++) {
        if (m[i] < top * 0.02 || m[i] <= m[i - 1] || m[i] < m[i + 1]) continue;
        const a = Math.log(m[i - 1] + 1e-9), b = Math.log(m[i] + 1e-9), c = Math.log(m[i + 1] + 1e-9);
        pk.push([(i + 0.5 * (a - c) / (a - 2 * b + c || 1)) * SR / N, m[i] / top]);
      }
      frames.push(pk);
    }
    return frames;
  }
  // somma dei picchi tra lo e hi in 120 caselle per ottava (10 per semitono); ogni picco conta anche, meno,
  // per le note di cui può essere un armonico. even: ogni fotogramma pesa uguale, forte o piano che sia
  function histOf(frames, lo, hi, decay, power, even) {
    const H = new Float64Array(120), h = new Float64Array(120);
    for (const pk of frames) {
      h.fill(0);
      let sum = 0;
      for (const [f, a] of pk) {
        if (f < lo || f >= hi) continue;
        for (let n = 1, w = Math.pow(a, power); n <= 4; n++, w *= decay) {
          h[((Math.round(120 * Math.log2(f / n / 440)) % 120) + 120) % 120] += w;
          sum += w;
        }
      }
      if (sum) for (let i = 0; i < 120; i++) H[i] += h[i] / (even ? sum : 1);
    }
    return H;
  }
  // accordatura: lo scarto (in decimi di semitono) che concentra di più l'energia sulle note
  function tuningOf(H) {
    let best = 0, top = -1;
    for (let o = -5; o < 5; o++) {
      let v = 0;
      for (let k = 0; k < 12; k++) { const c = 10 * k + o; v += H[(c + 120) % 120] * 2 + H[(c + 121) % 120] + H[(c + 119) % 120]; }
      v *= 1 - Math.abs(o) * 0.01;
      if (v > top) { top = v; best = o; }
    }
    return best;
  }
  function chromaOf(H, off) {
    const ch = [];
    for (let k = 0; k < 12; k++) { let v = 0; for (let d = -3; d <= 3; d++) v += H[(10 * k + off + d + 240) % 120] * (1 - Math.abs(d) / 4); ch.push(v); }
    return unit(ch);
  }
  // strumenti e voce (150-2500 Hz) e linea di basso (35-220 Hz) votano insieme: nel reggae è il basso a dire la tonica
  function keyFrom(frames) {
    if (frames.length < 4) return null;
    const off = tuningOf(histOf(frames, 60, 1500, 0.5, 0.5, false));
    const mid = chromaOf(histOf(frames, 150, 2500, 0.8, 1, true), off), bass = chromaOf(histOf(frames, 35, 220, 0.6, 0.5, true), off);
    const res = [];
    for (let k = 0; k < 12; k++) for (let m = 0; m < 2; m++) {
      let s = 0;
      for (const p of PROF) { const q = unit(p[m]); for (let i = 0; i < 12; i++) s += (mid[(i + k) % 12] + 0.6 * bass[(i + k) % 12]) * q[i]; }
      res.push([s / PROF.length, k, m]);
    }
    res.sort((a, b) => b[0] - a[0]);
    const [s, k, m] = res[0];
    return { key: (m ? CMIN[k] + 'A' : CMAJ[k] + 'B'), keyConf: Math.max(0, Math.min(1, s - res[1][0])) };
  }
  const keyOf = x => keyFrom(peaksOf(x));

  /* ---- BPM ---- */
  function bpmOf(x, center) {
    const N = 1024, hop = 128, fps = SR / hop, fft = makeFFT(N), nb = 24, prev = new Float64Array(nb), flux = [];
    const edge = [];
    for (let i = 0; i <= nb; i++) edge.push(Math.round((40 * Math.pow(5000 / 40, i / nb)) * N / SR));
    for (let at = 0; at + N <= x.length; at += hop) {
      const m = fft(x, at);
      let f = 0;
      for (let b = 0; b < nb; b++) {
        let e = 0; const to = Math.max(edge[b] + 1, edge[b + 1]);
        for (let i = edge[b]; i < to; i++) e += m[i] * m[i];
        e = Math.log1p(100 * Math.sqrt(e / (to - edge[b])));
        if (e > prev[b]) f += e - prev[b];
        prev[b] = e;
      }
      flux.push(f);
    }
    flux[0] = 0;
    const n = flux.length;
    if (n < fps * 8) return null;
    // toglie l'andamento lento
    const w = Math.round(fps * 0.4), o = new Float64Array(n);
    let s = 0;
    for (let i = 0; i < Math.min(w, n); i++) s += flux[i];
    for (let i = 0; i < n; i++) {
      if (i + w < n) s += flux[i + w];
      if (i - w - 1 >= 0) s -= flux[i - w - 1];
      o[i] = Math.max(0, flux[i] - s / Math.min(2 * w + 1, i + w + 1, n - i + w));
    }
    const maxLag = Math.min(n - 1, Math.round(fps * 8.5)), ac = new Float64Array(maxLag + 2);
    let mean = 0; for (let i = 0; i < n; i++) mean += o[i] / n;
    for (let l = 0; l <= maxLag; l++) { let v = 0; for (let i = l; i < n; i++) v += (o[i] - mean) * (o[i - l] - mean); ac[l] = v / (n - l); }
    if (!(ac[0] > 0)) return null;
    const at = l => { const a = Math.floor(l), f = l - a; return a + 1 > maxLag ? 0 : (ac[a] * (1 - f) + ac[a + 1] * f) / ac[0]; };
    // punteggio di un tempo: quanto si ripete dopo 1, 2, 4 e 8 pulsazioni (la battuta e il giro di basso contano di più)
    const lo = center / 1.414, hi = center * 1.414, cand = [];
    for (let b = lo; b <= hi; b += 0.1) {
      const L = 60 * fps / b;
      const v = at(L / 2) * 0.6 + at(L) + at(2 * L) * 1.2 + at(4 * L) * 1.6 + (8 * L <= maxLag ? at(8 * L) * 1.2 : 0);
      cand.push([v, b]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    const best = cand[0], other = cand.find(c => Math.abs(c[1] / best[1] - 1) > 0.04) || [0];
    return { bpm: Math.round(best[1] * 10) / 10, bpmConf: Math.max(0, Math.min(1, best[0] > 0 ? (best[0] - Math.max(0, other[0])) / best[0] * 2 : 0)) };
  }

  root.analyzeAudio = function (pcm, sr, center) {
    const x = resample(pcm, sr);
    let e = 0; for (let i = 0; i < x.length; i += 50) e += Math.abs(x[i]);
    if (x.length < SR * 10 || e / (x.length / 50) < 1e-4) return null;
    return Object.assign({ bpm: 0, bpmConf: 0, key: '', keyConf: 0 }, bpmOf(x, center || 90), keyOf(x));
  };
})(typeof window === 'undefined' ? globalThis : window);
