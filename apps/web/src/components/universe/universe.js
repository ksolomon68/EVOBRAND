// EVOBRAND Universe: depth-map parallax engine for the home page.
//
// One WebGL canvas draws five scenes. Each scene is a picture plus a depth
// map, and the fragment shader shifts every pixel by its depth so the scene
// has real parallax. Page scroll flies through the scenes, the pointer moves
// the camera, and the DOM hotspot pins use the same displacement math so they
// stay locked to the artwork.
//
// createUniverse(root, options) wires everything inside `root` and returns a
// destroy() function. It owns no React state; UniverseHome.jsx owns the markup.

import FLIGHTS from './flights.json';

export const SCENES = [
  { id: 'universe', name: 'Arrival', focus: [0.62, 0.5] },
  { id: 'approach', name: 'Approach', focus: [0.55, 0.5] },
  { id: 'intel', name: 'Intelligence', focus: [0.55, 0.5] },
  { id: 'lounge', name: 'Lounge', focus: [0.6, 0.5] },
  { id: 'hall', name: 'Live demos', focus: [0.5, 0.5] },
];

/* Camera clips that fly from one scene to the next. Index i plays between scene
   i and scene i + 1 and is scrubbed by scroll. A scene pair with no clip uses
   the depth crossfade. Each clip's first and last frames match the stills of
   the scenes it joins.
   A clip is a stack of WebP frames in /universe/flights/<name>/NNN.webp
   (<name>-m on phones), not a video: scrubbing a <video> by scroll means
   constant seeking, which stutters and flashes. tools/universe-flights.sh
   makes the frames from an MP4 and writes the counts to flights.json. */
const CLIPS = ['arrival-approach', 'approach-atrium', 'atrium-lounge', 'lounge-hall'];
const FETCHES = 6; // frame downloads in flight at once
const KEEP = 24; // decoded frames kept per clip; the rest stay compressed

const N = SCENES.length;
const PMAX = N - 1; // scroll range: scenes 0 to 4
const ZOOM = 1.1; // base zoom leaves room for parallax at the edges
const AMP = 0.032; // parallax strength
const ASPECT = 1672 / 941;
const BASE = '/universe/';
// Set by vite.config.js from the files' contents, so a replaced video or
// scene gets a new URL instead of a stale browser-cached copy.
/* global __UNIVERSE_V__ */
const VERSION = typeof __UNIVERSE_V__ !== 'undefined' && __UNIVERSE_V__ ? '?v=' + __UNIVERSE_V__ : '';
const asset = (name) => BASE + name + VERSION;

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*0.5+0.5;gl_Position=vec4(p,0.0,1.0);}';
const FRAG = [
  'precision highp float;',
  'varying vec2 v;',
  'uniform sampler2D uTex;uniform sampler2D uDepth;',
  'uniform vec2 uRes;uniform float uAsp;uniform float uZoom;uniform vec2 uFocus;',
  'uniform vec2 uMouse;uniform float uAmp;uniform float uShift;uniform float uAlpha;uniform float uTime;',
  'void main(){',
  '  vec2 s=vec2(v.x,1.0-v.y);',
  '  float va=uRes.x/uRes.y;',
  '  vec2 vis=va>uAsp?vec2(1.0,uAsp/va):vec2(va/uAsp,1.0);',
  '  vis/=uZoom;',
  '  vec2 c=clamp(uFocus,vis*0.5,1.0-vis*0.5);',
  '  vec2 uv=c+(s-0.5)*vis;',
  '  vec2 m=uMouse*uAmp;',
  '  float d=texture2D(uDepth,uv).r;',
  '  vec2 o=vec2(m.x*(d-0.42),m.y*(d-0.42)*0.7+uShift*(d-0.42));',
  '  vec2 uv1=clamp(uv-o,0.0,1.0);',
  '  d=texture2D(uDepth,uv1).r;',
  '  o=vec2(m.x*(d-0.42),m.y*(d-0.42)*0.7+uShift*(d-0.42));',
  '  vec2 uv2=clamp(uv-o,0.0,1.0);',
  '  vec3 col=texture2D(uTex,uv2).rgb;',
  '  float depthGlow=smoothstep(0.55,1.0,d)*0.05;',
  '  col+=vec3(0.02,0.06,0.1)*depthGlow*(0.6+0.4*sin(uTime*0.8));',
  '  gl_FragColor=vec4(col,uAlpha);',
  '}',
].join('\n');

const LFRAG = [
  'precision highp float;',
  'varying vec2 v;',
  'uniform sampler2D uTex;uniform vec2 uRes;uniform float uAsp;uniform float uZoom;uniform vec2 uFocus;',
  'uniform vec2 uOff;uniform float uAlpha;',
  'void main(){',
  '  vec2 s=vec2(v.x,1.0-v.y);',
  '  float va=uRes.x/uRes.y;',
  '  vec2 vis=va>uAsp?vec2(1.0,uAsp/va):vec2(va/uAsp,1.0);',
  '  vis/=uZoom;',
  '  vec2 c=clamp(uFocus,vis*0.5,1.0-vis*0.5);',
  '  vec2 uv=c+(s-0.5)*vis-uOff;',
  '  vec4 t=texture2D(uTex,uv);',
  '  if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0)t=vec4(0.0);',
  '  gl_FragColor=t*uAlpha;',
  '}',
].join('\n');

/* Transparent depth layers per scene. k is the parallax multiplier against the
   plate (about 1.4x for the mid layer, 2x for the near layer). */
const LAYERS = {};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * @param {HTMLElement} root  the .uni element
 * @param {object} opts
 * @param {Array}  opts.items per-scene hotspot lists (see UniverseHome.jsx)
 * @param {(href:string)=>void} opts.navigate  SPA navigation for internal links
 * @param {(href:string)=>void=} opts.scrollTo  optional smooth scroll provider (Lenis)
 */
export function createUniverse(root, opts) {
  const items = opts.items;
  const q = (s) => root.querySelector(s);
  const qa = (s) => Array.prototype.slice.call(root.querySelectorAll(s));

  const stage = q('.uni-stage');
  const track = q('.uni-track');
  // The canvas is created per mount so a lost WebGL context is never reused.
  const canvas = document.createElement('canvas');
  canvas.className = 'uni-gl';
  canvas.setAttribute('aria-hidden', 'true');
  stage.insertBefore(canvas, stage.firstChild);
  const panels = qa('.uni-panel');
  const chars = qa('.uni-keisha');
  const pinsRoot = q('.uni-pins');
  const chipsRoot = q('.uni-chips');
  const dotsRoot = q('.uni-dots');
  const motionBtn = q('.uni-motion');
  const loader = q('.uni-loader');
  const fill = q('.uni-loader-fill');
  const pctEl = q('.uni-loader-pct');

  const reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  // Phones and tablets start with motion paused: still scenes, no clips or zoom.
  // Visitors can still turn it on with the motion button.
  let reduce = reduceMq.matches || coarse || window.innerWidth <= 760;
  // Touch screens get no depth parallax: with no mouse it only drifts on its own, and
  // combined with momentum scrolling it reads as the background shaking.
  const isStill = () => reduce || coarse;
  const isMobile = () => window.innerWidth <= 760;

  let gl = null;
  try {
    gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    gl = null;
  }
  const hasGL = !!gl;

  let alive = true;
  let raf = 0;
  const cleanups = [];
  const on = (target, type, fn, o) => {
    target.addEventListener(type, fn, o);
    cleanups.push(() => target.removeEventListener(type, fn, o));
  };

  /* WebGL */
  let prog = null;
  let lprog = null;
  let quadBuf = null;
  const LU = {};
  const layerTex = {};
  const U = {};
  const textures = [];
  const depthData = [];

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }
  function initGL() {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['uTex', 'uDepth', 'uRes', 'uAsp', 'uZoom', 'uFocus', 'uMouse', 'uAmp', 'uShift', 'uAlpha', 'uTime'].forEach((n) => {
      U[n] = gl.getUniformLocation(prog, n);
    });
    gl.uniform1i(U.uTex, 0);
    gl.uniform1i(U.uDepth, 1);
    quadBuf = buf;
    lprog = gl.createProgram();
    gl.attachShader(lprog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(lprog, compile(gl.FRAGMENT_SHADER, LFRAG));
    gl.linkProgram(lprog);
    ['uTex', 'uRes', 'uAsp', 'uZoom', 'uFocus', 'uOff', 'uAlpha'].forEach((n) => {
      LU[n] = gl.getUniformLocation(lprog, n);
    });
    gl.useProgram(lprog);
    gl.uniform1i(LU.uTex, 0);
    gl.useProgram(prog);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  function makeTexture(img) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function makeLayerTexture(img) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function loadLayers() {
    if (!hasGL) return;
    Object.keys(LAYERS).forEach((si) => {
      LAYERS[si].forEach((ly, li) => {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => {
          if (!alive || !gl) return;
          if (!layerTex[si]) layerTex[si] = [];
          layerTex[si][li] = makeLayerTexture(im);
        };
        im.src = asset(ly.src);
      });
    });
  }

  /* assets */
  const toLoad = N * 2;
  let loaded = 0;
  function loadImg(src, cb) {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      loaded += 1;
      const pc = Math.round((loaded / toLoad) * 100);
      if (fill) fill.style.width = pc + '%';
      if (pctEl) pctEl.textContent = pc + '%';
      cb(im);
    };
    im.onerror = () => {
      loaded += 1;
      cb(null);
    };
    im.src = src;
  }
  function readDepth(im) {
    const c = document.createElement('canvas');
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    return { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data };
  }
  function depthAt(si, u, w) {
    const d = depthData[si];
    if (!d) return 0.5;
    const px = clamp(Math.round(u * (d.w - 1)), 0, d.w - 1);
    const py = clamp(Math.round(w * (d.h - 1)), 0, d.h - 1);
    return d.data[(py * d.w + px) * 4] / 255;
  }

  let pending = N;
  let ready = false;
  /* camera clips, loaded after the stills so the first paint is never delayed */
  const clipVids = [];
  let vidTex = null;
  let flatDepth = null;
  function loadClips() {
    if (!hasGL) return;
    vidTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, vidTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([2, 5, 9]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    flatDepth = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, flatDepth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([107, 107, 107]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const small = isMobile();
    CLIPS.forEach((name, i) => {
      const n = name ? FLIGHTS[name] || 0 : 0;
      if (!n) return;
      clipVids[i] = {
        dir: 'flights/' + name + (small ? '-m' : '') + '/',
        n,
        blobs: new Array(n), // compressed frames, all kept (about 60 KB each)
        got: 0,
        next: 0, // next frame index to download
        retry: [],
        errors: 0,
        ok: false, // every frame downloaded
        failed: false,
        bmp: new Map(), // decoded frames near the scroll position
        pending: new Set(),
        shown: -1, // frame in the GL texture
        want: 0,
        lastWant: 0,
      };
    });
    pump();
  }

  // Downloads frames, FETCHES at a time, nearest clip to the visitor first.
  let inflight = 0;
  let curScene = 0;
  function nextJob() {
    const order = [curScene, curScene - 1, curScene + 1, curScene + 2, curScene - 2, curScene + 3, curScene - 3];
    for (const ci of order) {
      const rec = clipVids[ci];
      if (!rec || rec.failed) continue;
      if (rec.retry.length) return { rec, k: rec.retry.shift() };
      if (rec.next < rec.n) return { rec, k: rec.next++ };
    }
    return null;
  }
  function pump() {
    while (alive && !reduce && inflight < FETCHES) {
      const job = nextJob();
      if (!job) return;
      const { rec, k } = job;
      inflight += 1;
      fetch(asset(rec.dir + String(k).padStart(3, '0') + '.webp'))
        .then((r) => {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.blob();
        })
        .then((b) => {
          if (!alive || rec.blobs[k]) return;
          rec.blobs[k] = b;
          rec.got += 1;
          if (rec.got === rec.n) rec.ok = true;
        })
        .catch(() => {
          rec.errors += 1;
          // A few retries, then the pair falls back to the depth crossfade.
          if (rec.errors > 6) rec.failed = true;
          else rec.retry.push(k);
        })
        .finally(() => {
          inflight -= 1;
          pump();
        });
    }
  }

  // Decodes frame k off the main thread so drawing never waits on it.
  function decodeFrame(rec, k) {
    if (k < 0 || k >= rec.n || rec.bmp.has(k) || rec.pending.has(k) || !rec.blobs[k]) return;
    rec.pending.add(k);
    let job;
    if (window.createImageBitmap) {
      job = window.createImageBitmap(rec.blobs[k]);
    } else {
      const url = URL.createObjectURL(rec.blobs[k]);
      const im = new Image();
      im.src = url;
      job = im.decode().then(() => { URL.revokeObjectURL(url); return im; });
    }
    job
      .then((bm) => {
        rec.pending.delete(k);
        if (!alive) { if (bm.close) bm.close(); return; }
        rec.bmp.set(k, bm);
        trimFrames(rec);
      })
      .catch(() => { rec.pending.delete(k); });
  }
  // Keeps the KEEP decoded frames nearest the scroll position.
  function trimFrames(rec) {
    if (rec.bmp.size <= KEEP) return;
    const far = [...rec.bmp.keys()]
      .filter((k) => k !== rec.shown)
      .sort((a, b) => Math.abs(b - rec.want) - Math.abs(a - rec.want));
    while (rec.bmp.size > KEEP && far.length) {
      const k = far.shift();
      const bm = rec.bmp.get(k);
      rec.bmp.delete(k);
      if (bm && bm.close) bm.close();
    }
  }
  // Frees a clip's decoded frames once the visitor has moved away from it.
  function releaseFrames(ci) {
    const rec = clipVids[ci];
    if (!rec || !rec.bmp.size) return;
    rec.bmp.forEach((bm) => { if (bm.close) bm.close(); });
    rec.bmp.clear();
    rec.shown = -1;
    if (texOwner === ci) texOwner = -1;
  }
  // Decode ahead in the direction of travel, plus a few frames behind.
  function warmFrames(rec, k, dir) {
    for (let d = 0; d <= 8; d += 1) decodeFrame(rec, k + dir * d);
    for (let d = 1; d <= 3; d += 1) decodeFrame(rec, k - dir * d);
  }

  function onAssetsReady() {
    if (!alive) return;
    ready = true;
    loadLayers();
    loadClips();
    if (loader) loader.classList.add('done');
    root.classList.add('is-ready');
    raf = requestAnimationFrame(frame);
  }
  SCENES.forEach((s, i) => {
    let imgRef = null;
    let depRef = null;
    let got = 0;
    const done = () => {
      got += 1;
      if (got < 2) return;
      if (!alive) return;
      if (hasGL && imgRef && depRef) {
        gl.activeTexture(gl.TEXTURE0);
        const a = makeTexture(imgRef);
        gl.activeTexture(gl.TEXTURE1);
        const b = makeTexture(depRef);
        textures[i] = { tex: a, depth: b };
        depthData[i] = readDepth(depRef);
      }
      pending -= 1;
      if (pending === 0) onAssetsReady();
    };
    loadImg(asset(s.id + '.webp'), (im) => { imgRef = im; done(); });
    loadImg(asset(s.id + '-depth.png'), (im) => { depRef = im; done(); });
  });

  /* pins, dots, chips */
  function linkAttrs(el, it) {
    if (it.district != null) {
      el.type = 'button';
      el.setAttribute('data-district', it.district);
      el.setAttribute('aria-pressed', String(it.district === activeDistrict));
    } else if (it.exhibit != null) {
      el.type = 'button';
      el.setAttribute('data-exhibit', it.exhibit);
    } else if (it.goto != null) {
      el.type = 'button';
      el.setAttribute('data-goto', it.goto);
    } else if (it.internal) {
      el.href = it.href;
      el.setAttribute('data-internal', '1');
    } else {
      el.href = it.href;
      el.target = '_blank';
      el.rel = 'noopener';
    }
  }
  const isBtn = (it) => it.goto != null || it.district != null || it.exhibit != null;
  let activeDistrict = 0;
  const pinEls = [];
  SCENES.forEach((s, si) => {
    pinEls[si] = [];
    (items[si] || []).forEach((it) => {
      const el = document.createElement(isBtn(it) ? 'button' : 'a');
      el.className = 'uni-pin' + (it.district != null ? ' station' : it.x > 0.72 ? ' flip' : '');
      linkAttrs(el, it);
      el.setAttribute('aria-label', it.sub ? it.label + ', ' + it.sub : it.label);
      el.tabIndex = -1;
      el.innerHTML = '<span class="dot"></span><span class="tag"><b></b><i></i></span>';
      el.querySelector('b').textContent = it.label;
      el.querySelector('i').textContent = it.sub || '';
      pinsRoot.appendChild(el);
      pinEls[si].push({ el, it });
    });
    const d = document.createElement('button');
    d.type = 'button';
    d.setAttribute('aria-label', 'Go to ' + s.name);
    d.setAttribute('data-goto', si);
    d.innerHTML = '<span>' + s.name + '</span>';
    dotsRoot.appendChild(d);
  });

  let chipScene = -1;
  let pinClip = false;
  function renderChips(si) {
    if (si === chipScene) return;
    chipScene = si;
    chipsRoot.innerHTML = '';
    (items[si] || []).forEach((it) => {
      const el = document.createElement(isBtn(it) ? 'button' : 'a');
      linkAttrs(el, it);
      el.innerHTML = '<b></b><i></i>';
      el.querySelector('b').textContent = it.label;
      el.querySelector('i').textContent = it.sub || '';
      chipsRoot.appendChild(el);
    });
    chipsRoot.scrollLeft = 0;
  }

  /* geometry */
  let W = 1;
  let H = 1;
  let headerH = 80;
  function measure() {
    const hdr = document.querySelector('.site-header');
    headerH = hdr ? hdr.offsetHeight : 80;
    root.style.setProperty('--uni-header', headerH + 'px');
    const r = stage.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.75 : 1.5);
    const cw = Math.round(W * dpr);
    const ch = Math.round(H * dpr);
    // Assigning canvas.width clears it, so only resize when the size really changed.
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
      if (hasGL) gl.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  /* navigation */
  function scrollRange() {
    return Math.max(1, track.offsetHeight - stage.offsetHeight);
  }
  function goTo(i) {
    const r = track.getBoundingClientRect();
    const trackTop = r.top + window.scrollY;
    const y = trackTop - headerH + (i / PMAX) * scrollRange() + 2;
    if (opts.scrollTo) opts.scrollTo(y);
    else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  }
  on(root, 'click', (e) => {
    const dsel = e.target.closest('[data-district]');
    if (dsel) {
      e.preventDefault();
      setDistrict(parseInt(dsel.getAttribute('data-district'), 10));
      return;
    }
    const ex = e.target.closest('[data-exhibit]');
    if (ex) {
      e.preventDefault();
      if (opts.onExhibit) opts.onExhibit(parseInt(ex.getAttribute('data-exhibit'), 10));
      return;
    }
    const g = e.target.closest('[data-goto]');
    if (g) {
      e.preventDefault();
      goTo(parseInt(g.getAttribute('data-goto'), 10));
      return;
    }
    const a = e.target.closest('a[data-internal]');
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      opts.navigate(a.getAttribute('href'));
    }
  });
  function setDistrict(n) {
    activeDistrict = n;
    qa('[data-district]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-district')) === n)));
    if (opts.onDistrict) opts.onDistrict(n);
  }
  on(window, 'uni:goto', (e) => {
    const d = e.detail;
    if (d && typeof d === 'object') {
      if (d.district != null) setDistrict(Number(d.district));
      goTo(Number(d.scene) || 0);
    } else goTo(Number(d) || 0);
  });

  function applyMotion(off) {
    reduce = off;
    root.classList.toggle('paused', off);
    if (motionBtn) {
      motionBtn.textContent = off ? 'Enable motion' : 'Pause motion';
      motionBtn.setAttribute('aria-pressed', String(off));
    }
    // Flights only play with motion on, so their frames load from then on.
    if (!off) pump();
  }
  applyMotion(reduce);
  if (motionBtn) on(motionBtn, 'click', () => applyMotion(!reduce));
  on(reduceMq, 'change', (e) => applyMotion(e.matches || coarse || window.innerWidth <= 760));

  /* scroll and pointer */
  let p = 0;
  let pT = 0;
  function readScroll() {
    const r = track.getBoundingClientRect();
    const t = clamp((headerH - r.top) / scrollRange(), 0, 1);
    pT = t * PMAX;
  }
  on(window, 'scroll', readScroll, { passive: true });

  const mouse = { x: 0, y: 0 };
  const mT = { x: 0, y: 0 };
  let lastMove = -9999;
  on(
    window,
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      const r = stage.getBoundingClientRect();
      mT.x = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
      mT.y = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
      lastMove = performance.now();
    },
    { passive: true },
  );

  on(window, 'resize', () => {
    measure();
    readScroll();
  });
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => { measure(); readScroll(); });
    ro.observe(stage);
    cleanups.push(() => ro.disconnect());
  }
  measure();
  readScroll();
  p = pT;

  /* drawing */
  function drawScene(i, zoom, alpha, time, shift) {
    const t = textures[i];
    if (!t) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, t.depth);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uAsp, ASPECT);
    gl.uniform1f(U.uZoom, zoom);
    const f = SCENES[i].focus;
    gl.uniform2f(U.uFocus, isMobile() ? f[0] : 0.5, f[1]);
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.uniform1f(U.uAmp, isStill() ? 0 : AMP);
    gl.uniform1f(U.uShift, isStill() ? 0 : shift);
    gl.uniform1f(U.uAlpha, alpha);
    gl.uniform1f(U.uTime, time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function drawLayers(i, zoom, alpha, shift) {
    const set = layerTex[i];
    if (!set || alpha <= 0.001) return;
    gl.useProgram(lprog);
    const loc = gl.getAttribLocation(lprog, 'p');
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(LU.uRes, canvas.width, canvas.height);
    gl.uniform1f(LU.uAsp, ASPECT);
    gl.uniform1f(LU.uZoom, zoom);
    const f = SCENES[i].focus;
    gl.uniform2f(LU.uFocus, isMobile() ? f[0] : 0.5, f[1]);
    gl.uniform1f(LU.uAlpha, alpha);
    gl.activeTexture(gl.TEXTURE0);
    const amp = reduce ? 0 : AMP;
    LAYERS[i].forEach((ly, li) => {
      if (!set[li]) return;
      gl.bindTexture(gl.TEXTURE_2D, set[li]);
      gl.uniform2f(LU.uOff, mouse.x * amp * ly.k, (mouse.y * amp * 0.7 + (reduce ? 0 : shift)) * ly.k);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog);
  }

  /* Draws the camera clip for scene i to i + 1 at scroll fraction f. Returns the
     alpha it was drawn with, or 0 when the clip is not ready. The clip uses the
     same crop, zoom and focus as the stills, so its ends line up with them. */
  let texOwner = -1;
  function drawClip(i, f, zoom, time) {
    const rec = clipVids[i];
    if (!rec || !rec.ok || rec.failed || !vidTex) return 0;
    const k = Math.round(clamp(f, 0, 1) * (rec.n - 1));
    const dir = k >= rec.lastWant ? 1 : -1;
    rec.lastWant = k;
    rec.want = k;
    warmFrames(rec, k, dir);
    // Show frame k, or while it decodes the nearest decoded frame (a frame or
    // two off at most), or else keep the frame already on screen.
    let pick = rec.bmp.has(k) ? k : -1;
    if (pick < 0) {
      let best = 4;
      rec.bmp.forEach((_, kk) => {
        const dd = Math.abs(kk - k);
        if (dd < best) { best = dd; pick = kk; }
      });
    }
    // The frame texture is shared by every clip, so re-upload whenever another clip last filled it.
    if (pick >= 0 && (pick !== rec.shown || texOwner !== i)) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, vidTex);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, rec.bmp.get(pick));
        rec.shown = pick;
        texOwner = i;
      } catch (e) {
        rec.failed = true;
        return 0;
      }
    }
    if (rec.shown < 0 || texOwner !== i) return 0;
    // fade in over the first 7% of the flight, out over the last 7%
    const a = smooth(0, 0.07, f) * (1 - smooth(0.93, 1, f));
    if (a <= 0.001) return 0;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, vidTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, flatDepth);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uAsp, ASPECT);
    gl.uniform1f(U.uZoom, zoom);
    const fa = SCENES[i].focus;
    const fb = SCENES[i + 1].focus;
    const fx = fa[0] + (fb[0] - fa[0]) * f;
    const fy = fa[1] + (fb[1] - fa[1]) * f;
    gl.uniform2f(U.uFocus, isMobile() ? fx : 0.5, fy);
    gl.uniform2f(U.uMouse, 0, 0);
    gl.uniform1f(U.uAmp, 0);
    gl.uniform1f(U.uShift, 0);
    gl.uniform1f(U.uAlpha, a);
    gl.uniform1f(U.uTime, time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return a;
  }

  // Screen position of an image point, matching the shader math.
  function imageToScreen(si, ux, uy, zoom, shift) {
    const va = W / H;
    let vx = va > ASPECT ? 1 : va / ASPECT;
    let vy = va > ASPECT ? ASPECT / va : 1;
    vx /= zoom;
    vy /= zoom;
    const fo = SCENES[si].focus;
    const fx = isMobile() ? fo[0] : 0.5;
    const fy = fo[1];
    const cx = clamp(fx, vx / 2, 1 - vx / 2);
    const cy = clamp(fy, vy / 2, 1 - vy / 2);
    const d = depthAt(si, ux, uy) - 0.42;
    const amp = isStill() ? 0 : AMP;
    const gx = ux + mouse.x * amp * d;
    const gy = uy + (mouse.y * amp * 0.7 + (isStill() ? 0 : shift)) * d;
    return { x: (0.5 + (gx - cx) / vx) * W, y: (0.5 + (gy - cy) / vy) * H };
  }
  const alphaFor = (k, pp) => clamp(1 - (Math.abs(pp - k) - 0.1) * 3.4, 0, 1);

  const start = performance.now();
  let lastBg = -1;

  function frame(now) {
    if (!alive) return;
    const tsec = (now - start) / 1000;

    p += (pT - p) * (reduce ? 1 : 0.09);
    const idle = coarse || now - lastMove > 2600;
    if (idle && !isStill()) {
      mT.x = Math.sin(tsec * 0.35) * 0.55;
      mT.y = Math.cos(tsec * 0.27) * 0.3;
    }
    mouse.x += (mT.x - mouse.x) * 0.05;
    mouse.y += (mT.y - mouse.y) * 0.05;

    const pc = Math.min(p, N - 1);
    let i = Math.min(Math.floor(pc), N - 1);
    let f = pc - i;
    if (i >= N - 1) { i = N - 1; f = 0; }
    const mixF = reduce ? (f > 0.5 ? 1 : 0) : smooth(0.52, 0.94, f);
    const extra = Math.max(0, p - (N - 1));
    const shift = (f - 0.5) * 0.02;

    if (curScene !== i) {
      curScene = i;
      pump();
    }
    // Ready the frames either side of where the visitor stands, so a flight
    // starts on a decoded frame; free the flights they have left.
    for (let ci = 0; ci < clipVids.length; ci += 1) {
      const r = clipVids[ci];
      if (!r) continue;
      if (ci !== i && ci !== i - 1) releaseFrames(ci);
      else if (r.ok && !reduce && f < 0.07) {
        if (ci === i) warmFrames(r, 0, 1);
        else warmFrames(r, r.n - 1, -1);
      }
    }

    if (hasGL) {
      const zOut = ZOOM + (reduce ? 0 : 0.5 * f * f * f) + extra * 0.08;
      gl.clearColor(0.02, 0.05, 0.09, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const rec = clipVids[i];
      const clipOn = !reduce && i < N - 1 && f > 0 && rec && rec.ok && !rec.failed && !!vidTex;
      if (clipOn) {
        // Camera clip: a still under the video at each end, the clip scrubbed by scroll between.
        const clipA = smooth(0, 0.07, f) * (1 - smooth(0.93, 1, f));
        const baseI = f < 0.5 ? i : i + 1;
        const zb = baseI === i ? zOut : ZOOM;
        const sh = baseI === i ? shift : shift - 0.02;
        drawScene(baseI, zb, 1, tsec, sh);
        if (LAYERS[baseI]) drawLayers(baseI, zb, 1 - clipA, sh);
        drawClip(i, f, ZOOM, tsec);
      } else {
        drawScene(i, zOut, 1, tsec, shift);
        if (LAYERS[i]) drawLayers(i, zOut, 1 - mixF, shift);
        if (mixF > 0.001 && i < N - 1) {
          const zIn = ZOOM - 0.04 * (1 - mixF);
          drawScene(i + 1, Math.max(1.06, zIn), mixF, tsec, shift - 0.02);
          if (LAYERS[i + 1]) drawLayers(i + 1, Math.max(1.06, zIn), mixF, shift - 0.02);
        }
      }
    } else {
      const bg = Math.round(Math.min(p, N - 1));
      if (bg !== lastBg) {
        lastBg = bg;
        stage.style.backgroundImage = 'url(' + asset(SCENES[bg].id + '.webp') + ')';
      }
    }

    for (let k = 0; k < panels.length; k += 1) {
      let a = alphaFor(k, p);
      const pe = panels[k];
      pe.style.opacity = a.toFixed(3);
      pe.style.visibility = a > 0.01 ? 'visible' : 'hidden';
      pe.style.transform = 'translateY(' + ((1 - a) * 22 * (p > k ? -1 : 1)).toFixed(1) + 'px)';
      pe.style.pointerEvents = a > 0.6 ? 'auto' : 'none';
    }

    chars.forEach((ch) => {
      const sc = Number(ch.getAttribute('data-scene')) || 0;
      const ka = clamp(1 - (Math.abs(p - sc) - 0.03) * 9, 0, 1);
      ch.style.opacity = ka.toFixed(3);
      ch.style.visibility = ka > 0.01 ? 'visible' : 'hidden';
      const kx = reduce ? 0 : -mouse.x * 14;
      const ky = reduce ? 0 : -mouse.y * 6;
      ch.style.transform = 'translate3d(' + (kx + (1 - ka) * 70 * (p > sc ? 0.3 : 1)).toFixed(1) + 'px,' + ky.toFixed(1) + 'px,0)';
    });

    // Portrait tablets crop the scene so some pins land off screen; then the
    // chips row stands in for the pins so every pillar stays reachable.
    let clipped = false;
    if (!isMobile() && hasGL) {
      for (let s = 0; s < N; s += 1) {
        const sa = clamp(1 - (Math.abs(p - s) - 0.03) * 9, 0, 1);
        const zoomS = s === i ? ZOOM + (reduce ? 0 : 0.5 * f * f * f) + extra * 0.08 : Math.max(1.06, ZOOM - 0.04 * (1 - mixF));
        const shS = s === i ? shift : shift - 0.02;
        for (let k = 0; k < pinEls[s].length; k += 1) {
          const pn = pinEls[s][k];
          const pos = imageToScreen(s, pn.it.x, pn.it.y, zoomS, shS);
          pn.el.style.left = pos.x.toFixed(1) + 'px';
          pn.el.style.top = pos.y.toFixed(1) + 'px';
          pn.el.style.opacity = sa.toFixed(3);
          pn.el.style.visibility = sa > 0.01 ? 'visible' : 'hidden';
          pn.el.style.pointerEvents = sa > 0.7 ? 'auto' : 'none';
          pn.el.tabIndex = sa > 0.7 ? 0 : -1;
          if (s === Math.round(p) && (pos.x < 24 || pos.x > W - 24)) clipped = true;
        }
      }
    }

    if (clipped !== pinClip) {
      pinClip = clipped;
      root.classList.toggle('pin-clip', clipped);
    }

    if (isMobile() || !hasGL || pinClip) {
      const near = Math.round(p);
      const showChips = near >= 0 && near < N && (items[near] || []).length > 0 && Math.abs(p - near) < 0.08 && extra < 0.05;
      renderChips(near < N ? near : N - 1);
      chipsRoot.classList.toggle('show', showChips);
    }

    const active = Math.round(Math.min(p, N - 1));
    const dts = dotsRoot.children;
    for (let d = 0; d < dts.length; d += 1) dts[d].classList.toggle('on', d === active);

    raf = requestAnimationFrame(frame);
  }

  // Pause drawing when the stage is far off screen (user scrolled to the footer).
  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver((entries) => {
      const vis = entries[0].isIntersecting;
      cancelAnimationFrame(raf);
      if (vis && ready && alive) raf = requestAnimationFrame(frame);
    });
    io.observe(stage);
    cleanups.push(() => io.disconnect());
  }

  if (hasGL) initGL();
  else {
    root.classList.add('no-gl');
  }

  return function destroy() {
    alive = false;
    cancelAnimationFrame(raf);
    cleanups.forEach((fn) => fn());
    if (hasGL) {
      textures.forEach((t) => {
        if (t) { gl.deleteTexture(t.tex); gl.deleteTexture(t.depth); }
      });
      if (vidTex) gl.deleteTexture(vidTex);
      if (flatDepth) gl.deleteTexture(flatDepth);
      clipVids.forEach((rec, ci) => {
        if (!rec) return;
        releaseFrames(ci);
        rec.blobs = [];
      });
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    }
    canvas.remove();
    pinsRoot.innerHTML = '';
    dotsRoot.innerHTML = '';
    chipsRoot.innerHTML = '';
  };
}
