// Lettore minimo di tag audio, senza librerie. Restituisce {title, artist, album, bpm, key} oppure null.
// Formati: ID3v2.2/2.3/2.4 (mp3, e dentro wav/aiff), ID3v1 in coda agli mp3, atomi iTunes (m4a/aac/alac),
// commenti Vorbis (flac, ogg, opus). Legge solo le parti del file che contengono i tag.
(function () {
  'use strict';
  const MAX = 16 << 20; // oltre 16 MB di tag (copertine enormi) si rinuncia
  function dec(bytes, enc) {
    try {
      if (enc === 0) return new TextDecoder('latin1').decode(bytes);
      if (enc === 1) { // UTF-16 con BOM: FE FF big-endian, FF FE little-endian
        const be = bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF;
        return new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(bytes);
      }
      if (enc === 2) return new TextDecoder('utf-16be').decode(bytes);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (e) { return ''; }
  }
  function clean(s) { return String(s || '').replace(/^\ufeff/, '').replace(/\u0000+$/g, '').split('\u0000')[0].trim(); }
  function syncsafe(b, o) { return (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3]; }
  // toglie la «unsynchronisation» ID3: ogni FF 00 torna FF
  function unsync(b) {
    const out = new Uint8Array(b.length);
    let j = 0;
    for (let i = 0; i < b.length; i++) { out[j++] = b[i]; if (b[i] === 0xFF && b[i + 1] === 0x00) i++; }
    return out.subarray(0, j);
  }
  async function bytes(file, start, end) { return new Uint8Array(await file.slice(start, end).arrayBuffer()); }
  const str4 = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

  async function readID3(file, at = 0) {
    const head = await bytes(file, at, at + 10);
    if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return null;
    const ver = head[3], flags = head[5];
    const size = syncsafe(head, 6);
    let b = await bytes(file, at + 10, at + 10 + Math.min(size, MAX));
    if (flags & 0x80 && ver < 4) b = unsync(b); // in v2.4 la stessa cosa si indica frame per frame
    let p = 0;
    if (flags & 0x40 && ver >= 3) { // header esteso
      p = ver === 4 ? syncsafe(b, 0) : ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) + 4;
    }
    const out = {};
    const map2 = { TT2: 'title', TP1: 'artist', TBP: 'bpm', TKE: 'key', TAL: 'album' };
    const map3 = { TIT2: 'title', TPE1: 'artist', TBPM: 'bpm', TKEY: 'key', TALB: 'album' };
    while (p < b.length - 10) {
      let id, fsize, hdr, fflags = 0;
      if (ver === 2) {
        id = String.fromCharCode(b[p], b[p + 1], b[p + 2]);
        fsize = (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5];
        hdr = 6;
      } else {
        id = str4(b, p);
        fsize = ver === 4 ? syncsafe(b, p + 4) : ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]);
        fflags = b[p + 9];
        hdr = 10;
      }
      if (!/^[A-Z0-9]{3,4}$/.test(id) || fsize <= 0) break;
      const fits = p + hdr + fsize <= b.length;
      const key = (ver === 2 ? map2 : map3)[id];
      const isTxxx = id === 'TXXX' || id === 'TXX';
      if ((key || isTxxx) && fits) {
        let data = b.subarray(p + hdr, p + hdr + fsize);
        if (ver === 4) {
          if (fflags & 0x01) data = data.subarray(4);       // indicatore di lunghezza dei dati
          if (fflags & 0x02 || flags & 0x80) data = unsync(data);
        }
        if (key) out[key] = clean(dec(data.subarray(1), data[0]));
        else { // chiave iniziale scritta da Traktor o Mixed In Key
          const parts = dec(data.subarray(1), data[0]).split('\u0000').map(s => s.replace(/^\ufeff/, '')).filter(Boolean);
          if (parts.length >= 2 && /initial\s*key|^key$/i.test(parts[0]) && !out.key) out.key = parts[1].trim();
          if (parts.length >= 2 && /^bpm$/i.test(parts[0]) && !out.bpm) out.bpm = parts[1].trim();
        }
      }
      p += hdr + fsize;
      if (out.title && out.artist && out.bpm && out.key && out.album) break;
    }
    return out;
  }

  // ID3v1: 128 byte in coda all'mp3, solo titolo, artista e album
  async function readID3v1(file) {
    if (file.size < 128) return null;
    const b = await bytes(file, file.size - 128, file.size);
    if (b[0] !== 0x54 || b[1] !== 0x41 || b[2] !== 0x47) return null;
    const f = (o, n) => clean(new TextDecoder('latin1').decode(b.subarray(o, o + n)));
    return { title: f(3, 30), artist: f(33, 30), album: f(63, 30) };
  }

  // WAV (RIFF, little-endian) e AIFF (FORM, big-endian): il tag ID3 sta in un blocco «id3 » o «ID3 »
  async function readChunkID3(file) {
    const h = await bytes(file, 0, 12);
    const riff = str4(h, 0) === 'RIFF', form = str4(h, 0) === 'FORM';
    if (!riff && !form) return null;
    let p = 12, info = null;
    for (let n = 0; n < 200 && p + 8 <= file.size; n++) {
      const c = await bytes(file, p, p + 8);
      const id = str4(c, 0);
      const size = riff ? (c[4] | (c[5] << 8) | (c[6] << 16) | (c[7] << 24)) >>> 0 : ((c[4] << 24) | (c[5] << 16) | (c[6] << 8) | c[7]) >>> 0;
      if (/^id3 $/i.test(id)) { const t = await readID3(file, p + 8); if (t) return t; }
      if (riff && id === 'LIST' && !info) { // tag INFO di Windows: INAM titolo, IART artista, IPRD album
        const L = await bytes(file, p + 8, p + 8 + Math.min(size, 1 << 16));
        if (str4(L, 0) === 'INFO') {
          info = {};
          for (let q = 4; q + 8 <= L.length;) {
            const sid = str4(L, q), sl = (L[q + 4] | (L[q + 5] << 8) | (L[q + 6] << 16) | (L[q + 7] << 24)) >>> 0;
            const v = clean(new TextDecoder('utf-8').decode(L.subarray(q + 8, q + 8 + sl)));
            if (sid === 'INAM') info.title = v; else if (sid === 'IART') info.artist = v; else if (sid === 'IPRD') info.album = v;
            q += 8 + sl + (sl & 1);
          }
        }
      }
      p += 8 + size + (size & 1);
    }
    return info;
  }

  async function readMP4(file) {
    // si scorrono gli atomi principali con letture mirate: «moov» può stare anche in fondo al file
    let p = 0, moov = null;
    for (let n = 0; n < 100 && p + 8 <= file.size; n++) {
      const h = await bytes(file, p, p + 16);
      const dv = new DataView(h.buffer);
      let size = dv.getUint32(0), hdr = 8;
      const type = str4(h, 4);
      if (size === 1 && h.length >= 16) { size = dv.getUint32(8) * 4294967296 + dv.getUint32(12); hdr = 16; }
      else if (size === 0) size = file.size - p;
      if (size < hdr) break;
      if (type === 'moov') { moov = await bytes(file, p, p + Math.min(size, MAX)); break; }
      p += size;
    }
    if (!moov) return null;
    const buf = moov, dv = new DataView(buf.buffer);
    const td = new TextDecoder();
    const out = {};
    const NAM = '\u00a9nam', ART = '\u00a9ART', ALB = '\u00a9alb';
    function walk(start, end, depth) {
      let p = start;
      while (p + 8 <= end && depth < 8) {
        let size = dv.getUint32(p);
        const type = str4(buf, p + 4);
        if (size < 8) size = end - p;
        const next = Math.min(p + size, end);
        if (type === 'moov' || type === 'udta' || type === 'ilst') walk(p + 8, next, depth + 1);
        else if (type === 'meta') walk(p + 12, next, depth + 1);
        else if (type === NAM || type === ART || type === ALB || type === 'tmpo' || type === '----') {
          let q = p + 8, name = '';
          while (q + 8 <= next) {
            const s2 = dv.getUint32(q);
            const t2 = str4(buf, q + 4);
            if (s2 < 8) break;
            if (t2 === 'name') name = td.decode(buf.subarray(q + 12, q + s2));
            if (t2 === 'data') {
              const payload = buf.subarray(q + 16, q + s2);
              if (type === 'tmpo') out.bpm = String(payload.length >= 2 ? (payload[0] << 8) | payload[1] : payload[0]);
              else if (type === '----') { if (/key/i.test(name)) out.key = td.decode(payload).trim(); else if (/^bpm$/i.test(name) && !out.bpm) out.bpm = td.decode(payload).trim(); }
              else out[type === NAM ? 'title' : type === ALB ? 'album' : 'artist'] = td.decode(payload).trim();
            }
            q += s2;
          }
        }
        if (next <= p) break;
        p = next;
      }
    }
    walk(0, buf.length, 0);
    return out;
  }

  // commenti Vorbis: «CHIAVE=valore», lunghezze little-endian
  function vorbis(b, p) {
    const out = {};
    const le = o => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
    const td = new TextDecoder();
    if (p + 4 > b.length) return out;
    p += 4 + le(p); // nome del programma che ha scritto i tag
    if (p + 4 > b.length) return out;
    const n = le(p); p += 4;
    for (let i = 0; i < n && p + 4 <= b.length; i++) {
      const len = le(p); p += 4;
      if (p + len > b.length) break;
      const s = td.decode(b.subarray(p, p + len)); p += len;
      const eq = s.indexOf('='); if (eq < 1) continue;
      const k = s.slice(0, eq).toUpperCase(), v = s.slice(eq + 1).trim();
      if (k === 'TITLE' && !out.title) out.title = v;
      else if (k === 'ARTIST' && !out.artist) out.artist = v;
      else if (k === 'ALBUM' && !out.album) out.album = v;
      else if ((k === 'BPM' || k === 'TBPM' || k === 'TEMPO') && !out.bpm) out.bpm = v;
      else if ((k === 'INITIALKEY' || k === 'KEY' || k === 'TKEY') && !out.key) out.key = v;
    }
    return out;
  }
  async function readFLAC(file) {
    let p = 0;
    const h = await bytes(file, 0, 10);
    if (h[0] === 0x49 && h[1] === 0x44 && h[2] === 0x33) p = 10 + syncsafe(h, 6); // ID3 messo davanti da alcuni programmi
    if (str4(await bytes(file, p, p + 4), 0) !== 'fLaC') return null;
    p += 4;
    for (let n = 0; n < 64 && p + 4 <= file.size; n++) {
      const bh = await bytes(file, p, p + 4);
      const last = bh[0] & 0x80, type = bh[0] & 0x7f, len = (bh[1] << 16) | (bh[2] << 8) | bh[3];
      if (type === 4) return vorbis(await bytes(file, p + 4, p + 4 + Math.min(len, MAX)), 0);
      if (last) break;
      p += 4 + len;
    }
    return null;
  }
  // Ogg (Vorbis e Opus): il secondo pacchetto contiene i commenti; si tolgono le intestazioni delle pagine
  async function readOgg(file) {
    const raw = await bytes(file, 0, Math.min(file.size, 1 << 20));
    if (str4(raw, 0) !== 'OggS') return null;
    const parts = [];
    let p = 0;
    for (let n = 0; n < 64 && p + 27 <= raw.length && str4(raw, p) === 'OggS'; n++) {
      const segs = raw[p + 26];
      let body = 0;
      for (let i = 0; i < segs; i++) body += raw[p + 27 + i];
      const start = p + 27 + segs;
      parts.push(raw.subarray(start, start + body));
      p = start + body;
    }
    const all = new Uint8Array(parts.reduce((a, x) => a + x.length, 0));
    let o = 0; for (const x of parts) { all.set(x, o); o += x.length; }
    const find = sig => {
      for (let i = 0; i + sig.length <= all.length; i++) {
        let ok = true;
        for (let j = 0; j < sig.length; j++) if (all[i + j] !== sig.charCodeAt(j)) { ok = false; break; }
        if (ok) return i;
      }
      return -1;
    };
    let i = find('OpusTags');
    if (i >= 0) return vorbis(all, i + 8);
    i = find('\u0003vorbis');
    if (i >= 0) return vorbis(all, i + 7);
    return null;
  }

  window.readAudioTags = async function (file) {
    try {
      const n = file.name.toLowerCase();
      if (/\.mp3$/.test(n)) return (await readID3(file)) || (await readID3v1(file));
      if (/\.(wav|aif|aiff)$/.test(n)) return (await readID3(file)) || (await readChunkID3(file));
      if (/\.(m4a|mp4|aac|alac)$/.test(n)) return await readMP4(file);
      if (/\.flac$/.test(n)) return await readFLAC(file);
      if (/\.(ogg|opus)$/.test(n)) return await readOgg(file);
    } catch (e) { /* tag illeggibile: si usa il nome del file */ }
    return null;
  };
})();
