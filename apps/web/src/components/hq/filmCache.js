// Frame cache for the HQ hero films.
//
// Each film is fetched once, its MP4 boxes are parsed, and every sample is
// decoded with WebCodecs into a JPEG blob. Scrubbing then draws cached frames
// on a canvas instead of seeking a <video>, which is slow on long-GOP files.
// Without WebCodecs the film plays once, muted, and requestVideoFrameCallback
// grabs each presented frame.

/* ---------------- MP4 parsing ---------------- */

const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

function readBoxes(view, start, end, out = {}) {
  let p = start;
  while (p + 8 <= end) {
    let size = view.getUint32(p);
    const type = String.fromCharCode(view.getUint8(p + 4), view.getUint8(p + 5), view.getUint8(p + 6), view.getUint8(p + 7));
    let header = 8;
    if (size === 1) {
      size = Number(view.getBigUint64(p + 8));
      header = 16;
    } else if (size === 0) size = end - p;
    if (size < header) break;
    const box = { type, start: p, data: p + header, end: p + size };
    (out[type] ||= []).push(box);
    if (CONTAINERS.has(type)) box.children = readBoxes(view, box.data, box.end);
    p += size;
  }
  return out;
}

const hex2 = (n) => n.toString(16).padStart(2, '0');

function parseMp4(buf) {
  const view = new DataView(buf);
  const top = readBoxes(view, 0, buf.byteLength);
  const moov = top.moov?.[0];
  if (!moov) throw new Error('No moov box');
  const trak = moov.children.trak.find((t) => {
    const hdlr = readBoxes(view, t.children.mdia[0].data, t.children.mdia[0].end).hdlr?.[0];
    if (!hdlr) return false;
    const h = hdlr.data + 8;
    return String.fromCharCode(view.getUint8(h), view.getUint8(h + 1), view.getUint8(h + 2), view.getUint8(h + 3)) === 'vide';
  });
  if (!trak) throw new Error('No video track');
  const mdia = trak.children.mdia[0];
  const mdhd = readBoxes(view, mdia.data, mdia.end).mdhd[0];
  const mdv = view.getUint8(mdhd.data);
  const timescale = view.getUint32(mdhd.data + (mdv === 1 ? 20 : 12));
  const stbl = mdia.children.minf[0].children.stbl[0].children;

  // stsd → avc1 → avcC
  const stsd = stbl.stsd[0];
  const entry = stsd.data + 8; // version/flags + entry count
  const fmt = String.fromCharCode(view.getUint8(entry + 4), view.getUint8(entry + 5), view.getUint8(entry + 6), view.getUint8(entry + 7));
  const width = view.getUint16(entry + 8 + 24);
  const height = view.getUint16(entry + 8 + 26);
  const sub = readBoxes(view, entry + 8 + 78, view.getUint32(entry) + entry);
  const avcC = sub.avcC?.[0];
  if (!avcC) throw new Error('Not an H.264 file: ' + fmt);
  const description = new Uint8Array(buf.slice(avcC.data, avcC.end));
  const codec = 'avc1.' + hex2(description[1]) + hex2(description[2]) + hex2(description[3]);

  // Sample sizes
  const stsz = stbl.stsz[0].data;
  const fixed = view.getUint32(stsz + 4);
  const count = view.getUint32(stsz + 8);
  const sizes = new Array(count);
  for (let i = 0; i < count; i++) sizes[i] = fixed || view.getUint32(stsz + 12 + i * 4);

  // Chunk offsets
  const offsets = [];
  if (stbl.stco) {
    const d = stbl.stco[0].data;
    const n = view.getUint32(d + 4);
    for (let i = 0; i < n; i++) offsets.push(view.getUint32(d + 8 + i * 4));
  } else {
    const d = stbl.co64[0].data;
    const n = view.getUint32(d + 4);
    for (let i = 0; i < n; i++) offsets.push(Number(view.getBigUint64(d + 8 + i * 8)));
  }

  // Samples per chunk → per-sample file offset
  const stsc = stbl.stsc[0].data;
  const runs = [];
  const nRuns = view.getUint32(stsc + 4);
  for (let i = 0; i < nRuns; i++) {
    runs.push([view.getUint32(stsc + 8 + i * 12), view.getUint32(stsc + 12 + i * 12)]);
  }
  const samplePos = new Array(count);
  let s = 0;
  for (let c = 0; c < offsets.length && s < count; c++) {
    let per = runs[0][1];
    for (const [first, n] of runs) if (c + 1 >= first) per = n;
    let off = offsets[c];
    for (let k = 0; k < per && s < count; k++, s++) {
      samplePos[s] = off;
      off += sizes[s];
    }
  }

  // Decode times
  const stts = stbl.stts[0].data;
  const dts = new Array(count);
  let t = 0;
  let si = 0;
  const nStts = view.getUint32(stts + 4);
  for (let i = 0; i < nStts; i++) {
    const n = view.getUint32(stts + 8 + i * 8);
    const delta = view.getUint32(stts + 12 + i * 8);
    for (let k = 0; k < n && si < count; k++, si++) {
      dts[si] = t;
      t += delta;
    }
  }

  // Composition offsets (B-frames)
  const cts = new Array(count).fill(0);
  if (stbl.ctts) {
    const d = stbl.ctts[0].data;
    const version = view.getUint8(d);
    const n = view.getUint32(d + 4);
    let ci = 0;
    for (let i = 0; i < n; i++) {
      const cnt = view.getUint32(d + 8 + i * 8);
      const off = version === 1 ? view.getInt32(d + 12 + i * 8) : view.getUint32(d + 12 + i * 8);
      for (let k = 0; k < cnt && ci < count; k++, ci++) cts[ci] = off;
    }
  }

  // Keyframes (no stss means every sample is a keyframe)
  const keys = new Set();
  if (stbl.stss) {
    const d = stbl.stss[0].data;
    const n = view.getUint32(d + 4);
    for (let i = 0; i < n; i++) keys.add(view.getUint32(d + 8 + i * 4) - 1);
  }

  const samples = [];
  for (let i = 0; i < count; i++) {
    samples.push({
      offset: samplePos[i],
      size: sizes[i],
      key: stbl.stss ? keys.has(i) : true,
      ts: Math.round(((dts[i] + cts[i]) / timescale) * 1e6),
      dur: Math.round(((i + 1 < count ? dts[i + 1] - dts[i] : dts[1] - dts[0] || 1) / timescale) * 1e6),
    });
  }
  return { codec, description, width, height, samples };
}

/* ---------------- Fetch with progress ---------------- */

async function fetchBytes(url, onProgress) {
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) {
    const b = await res.arrayBuffer();
    onProgress?.(1);
    return b;
  }
  const reader = res.body.getReader();
  const out = new Uint8Array(total);
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > out.length) {
      // Content-length lied (compression); fall back to growing.
      const big = new Uint8Array(Math.max(out.length * 2, got + value.length));
      big.set(out.subarray(0, got));
      return finishGrow(big, got, value, reader, onProgress);
    }
    out.set(value, got);
    got += value.length;
    onProgress?.(got / total);
  }
  return out.buffer.slice(0, got);
}

async function finishGrow(buf, got, first, reader, onProgress) {
  let b = buf;
  let n = got;
  const push = (v) => {
    if (n + v.length > b.length) {
      const nb = new Uint8Array((n + v.length) * 2);
      nb.set(b.subarray(0, n));
      b = nb;
    }
    b.set(v, n);
    n += v.length;
  };
  push(first);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    push(value);
  }
  onProgress?.(1);
  return b.buffer.slice(0, n);
}

/* ---------------- Decode to JPEG frames ---------------- */

function frameCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toBlob(cv) {
  if (cv.convertToBlob) return cv.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  return new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.88));
}

async function decodeWebCodecs(buf, size, onProgress) {
  const info = parseMp4(buf);
  const config = { codec: info.codec, description: info.description, codedWidth: info.width, codedHeight: info.height, optimizeForLatency: false };
  const support = await VideoDecoder.isConfigSupported(config);
  if (!support.supported) throw new Error('Codec not supported');

  const cv = frameCanvas(size.w, size.h);
  const ctx = cv.getContext('2d');
  const frames = [];
  const pending = [];
  let failure = null;
  const total = info.samples.length;

  const decoder = new VideoDecoder({
    output: (frame) => {
      ctx.drawImage(frame, 0, 0, size.w, size.h);
      const ts = frame.timestamp;
      frame.close();
      pending.push(
        toBlob(cv).then((blob) => {
          frames.push({ ts, blob });
          onProgress?.(frames.length / total);
        }),
      );
    },
    error: (e) => {
      failure = e;
    },
  });
  decoder.configure(config);
  const bytes = new Uint8Array(buf);
  for (const s of info.samples) {
    if (failure) break;
    decoder.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: s.ts, duration: s.dur, data: bytes.subarray(s.offset, s.offset + s.size) }));
    // Keep the decode queue short so memory stays flat.
    while (decoder.decodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
  }
  await decoder.flush();
  decoder.close();
  await Promise.all(pending);
  if (failure) throw failure;
  frames.sort((a, b) => a.ts - b.ts);
  return frames.map((f) => f.blob);
}

function decodeWithVideo(buf, size, onProgress) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([buf], { type: 'video/mp4' }));
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    const cv = frameCanvas(size.w, size.h);
    const ctx = cv.getContext('2d');
    const frames = [];
    const pending = [];
    let lastT = -1;
    const grab = (_, meta) => {
      if (meta.mediaTime !== lastT) {
        lastT = meta.mediaTime;
        ctx.drawImage(v, 0, 0, size.w, size.h);
        const ts = meta.mediaTime;
        pending.push(toBlob(cv).then((blob) => frames.push({ ts, blob })));
        if (v.duration) onProgress?.(meta.mediaTime / v.duration);
      }
      if (!v.ended) v.requestVideoFrameCallback(grab);
    };
    v.onended = async () => {
      await Promise.all(pending);
      URL.revokeObjectURL(url);
      frames.sort((a, b) => a.ts - b.ts);
      resolve(frames.map((f) => f.blob));
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Video fallback failed'));
    };
    if (!('requestVideoFrameCallback' in v)) {
      reject(new Error('No frame callback'));
      return;
    }
    v.requestVideoFrameCallback(grab);
    v.play().catch(reject);
  });
}

/**
 * Fetches and decodes one film into an array of JPEG blobs.
 * onProgress receives 0–1: 0.9 of it for the download, the rest for decoding.
 */
export async function cacheFilm(url, size, onProgress) {
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      let dl = 0;
      const report = (dec) => onProgress?.(Math.min(0.97, 0.9 * dl + 0.07 * dec));
      const buf = await fetchBytes(url, (p) => {
        dl = p;
        report(0);
      });
      let frames;
      if (typeof VideoDecoder !== 'undefined') {
        try {
          frames = await decodeWebCodecs(buf, size, report);
        } catch {
          frames = null;
        }
      }
      if (!frames || frames.length < 2) frames = await decodeWithVideo(buf, size, report);
      onProgress?.(1);
      return frames;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 900 * attempt));
    }
  }
  throw lastErr;
}

/** True when the URL serves a real video (not the SPA's index.html fallback). */
export async function filmExists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok && /video|octet-stream/.test(res.headers.get('content-type') || '');
  } catch {
    return false;
  }
}

/* ---------------- Canvas player ---------------- */

/**
 * Draws cached frames cover-fit on a canvas. Between two frames it blends the
 * next one in by the fractional position, so slow scrubbing does not step.
 */
export class FilmPlayer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.films = {};
    this.bitmaps = {};
    this.loading = {};
    this.film = null;
    this.p = 0;
    this.dir = 1;
    this.dirty = true;
    this.inflight = 0;
    this.last = null;
    this.alive = true;
    this.view = { zoom: 1, focus: [0.5, 0.5] };
    this.resize();
    const loop = () => {
      if (!this.alive) return;
      this.raf = requestAnimationFrame(loop);
      if (this.dirty) this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }

  add(name, blobs) {
    this.films[name] = blobs;
    this.bitmaps[name] = new Map();
    this.loading[name] = new Set();
    this.dirty = true;
  }

  has(name) {
    return !!this.films[name];
  }

  set(name, p) {
    if (!this.films[name]) return;
    p = Math.min(1, Math.max(0, p));
    if (name === this.film) {
      if (p !== this.p) this.dir = p > this.p ? 1 : -1;
      else return;
    } else {
      // A different film: never show the last one's picture.
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.last = null;
    }
    this.film = name;
    this.p = p;
    this.dirty = true;
  }

  /** Same framing as the depth scene: zoom ≥ 1 and a focus point in 0–1. */
  setView(view) {
    const v = this.view;
    if (v.zoom === view.zoom && v.focus[0] === view.focus[0] && v.focus[1] === view.focus[1]) return;
    this.view = view;
    this.dirty = true;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.dirty = true;
  }

  want(name, i) {
    const map = this.bitmaps[name];
    if (map.has(i) || this.loading[name].has(i) || this.inflight >= 6) return;
    const blob = this.films[name][i];
    if (!blob) return;
    this.loading[name].add(i);
    this.inflight++;
    createImageBitmap(blob)
      .then((bm) => {
        if (!this.alive) return bm.close();
        map.set(i, bm);
        this.dirty = true;
      })
      .catch(() => {})
      .finally(() => {
        this.loading[name].delete(i);
        this.inflight--;
      });
  }

  prune(name, center) {
    const map = this.bitmaps[name];
    for (const [fname, m] of Object.entries(this.bitmaps)) {
      if (fname !== name && m.size) {
        for (const bm of m.values()) bm.close();
        m.clear();
      }
    }
    if (map.size <= 40) return;
    for (const [i, bm] of map) {
      if (Math.abs(i - center) > 14 && bm !== this.last) {
        bm.close();
        map.delete(i);
      }
    }
  }

  cover(bm, alpha) {
    const { width: cw, height: ch } = this.canvas;
    const va = cw / ch;
    const asp = bm.width / bm.height;
    const z = this.view.zoom || 1;
    const vx = (va > asp ? 1 : va / asp) / z;
    const vy = (va > asp ? asp / va : 1) / z;
    const fx = Math.min(1 - vx / 2, Math.max(vx / 2, this.view.focus[0]));
    const fy = Math.min(1 - vy / 2, Math.max(vy / 2, this.view.focus[1]));
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(bm, (fx - vx / 2) * bm.width, (fy - vy / 2) * bm.height, vx * bm.width, vy * bm.height, 0, 0, cw, ch);
    this.ctx.globalAlpha = 1;
  }

  draw() {
    this.dirty = false;
    const name = this.film;
    if (!name) return;
    const frames = this.films[name];
    const f = this.p * (frames.length - 1);
    const i = Math.floor(f);
    const frac = f - i;
    const map = this.bitmaps[name];
    // Prefetch around the playhead in the travel direction.
    for (let k = -2; k <= 6; k++) {
      const j = i + k * this.dir;
      if (j >= 0 && j < frames.length) this.want(name, j);
    }
    const a = map.get(i);
    if (!a) {
      // Keep the last picture on screen until the wanted frame is ready.
      this.dirty = true;
      return;
    }
    this.cover(a, 1);
    this.last = a;
    if (frac >= 0.02 && i + 1 < frames.length) {
      const b = map.get(i + 1);
      if (b) this.cover(b, frac);
      else this.dirty = true;
    }
    this.prune(name, i);
  }

  /** Resolves once the current frame has been drawn. */
  ready() {
    return new Promise((resolve) => {
      const check = () => {
        if (!this.alive) return resolve();
        const map = this.bitmaps[this.film];
        const i = Math.floor(this.p * (this.films[this.film].length - 1));
        if (map?.has(i) && !this.dirty) resolve();
        else requestAnimationFrame(check);
      };
      check();
    });
  }

  dispose() {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    for (const m of Object.values(this.bitmaps)) for (const bm of m.values()) bm.close();
    this.bitmaps = {};
    this.films = {};
  }
}
