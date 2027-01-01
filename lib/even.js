/* Volume uniforme senza motore audio, per AirPlay: lì si sente solo un lettore semplice, e su iPhone una pagina non può cambiargli il volume.
   Perciò il livello si corregge nel suono stesso, prima di darlo al lettore. Misura, traguardo e limiti sono quelli di level-worklet.js, che qui si riusa:
   le tre righe qui sotto fanno finta di essere il motore audio. Gira a parte (Web Worker), così la pagina non si blocca. Nulla viene conservato. */
self.AudioWorkletProcessor = class {};
self.registerProcessor = () => {};
importScripts('level-worklet.js' + self.location.search);

function even(l, r, sr) {
  const n = l.length, m = new Meter(sr, -12, null, 0), nb = Math.ceil(n / 128), pk = new Float32Array(nb);
  for (let i = 0; i < n; i++) { m.add(l[i], r[i]); pk[i >> 7] = Math.max(pk[i >> 7], Math.abs(l[i]), Math.abs(r[i])); }
  const level = m.true, g = Number.isFinite(level) ? Math.pow(10, Math.max(-DOWN, Math.min(UP, TARGET - level)) / 20) : 1;
  const buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), text = (o, s) => { for (let i = 0; i < 4; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); text(8, 'WAVE'); text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 4, true);
  const look = Math.ceil(sr * 0.02 / 128), out = x => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  let lim = 1;
  for (let b = 0; b < nb; b++) { // stesso limitatore del motore: guarda 20 ms avanti e abbassa prima del picco
    let top = 0; for (let k = b; k <= b + look && k < nb; k++) top = Math.max(top, pk[k]);
    const was = lim, need = Math.min(1, CEIL / (top * g || 1e-9));
    lim = need < was ? Math.max(need, was - 0.25) : Math.min(need, was + 128 / sr / 0.15);
    for (let i = b * 128, e = Math.min(n, i + 128), k = 1; i < e; i++, k++) { const x = g * (was + (lim - was) * k / 128); v.setInt16(44 + i * 4, out(l[i] * x), true); v.setInt16(46 + i * 4, out(r[i] * x), true); }
  }
  return { buf, level };
}
self.onmessage = e => { const { id, l, r, sr } = e.data, x = even(l, r, sr); self.postMessage({ id, ...x }, [x.buf]); };
