// EVOBRAND HQ: layered depth scene for the home hero.
//
// Each stop is a still plus a depth map (white = near). The fragment shader
// shifts every pixel by its depth so the pointer moves the camera through real
// space. A big word is set *inside* the scene at a chosen depth: anything
// nearer than that depth (mountains, columns, the icon) passes in front of it.
//
// Moving between stops pushes the camera forward through the depth of the
// current room while the next one settles in from slightly closer.
//
// createHQScene(canvas, stops, opts) → { set, resize, dispose, ready }.

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p*0.5+0.5;gl_Position=vec4(p,0.0,1.0);}';

const FRAG = [
  'precision highp float;',
  'varying vec2 v;',
  'uniform sampler2D uTex;uniform sampler2D uDepth;uniform sampler2D uWord;',
  'uniform vec2 uRes;uniform float uAsp;uniform float uZoom;uniform vec2 uFocus;',
  'uniform vec2 uMouse;uniform float uAmp;uniform float uPush;uniform float uAlpha;',
  'uniform float uWordDepth;uniform float uWordAlpha;uniform vec3 uWordCol;uniform float uTime;',
  'vec2 shift(float d){',
  '  float k=d-0.42;',
  '  return vec2(uMouse.x*uAmp*k, uMouse.y*uAmp*k*0.7);',
  '}',
  'void main(){',
  '  vec2 s=vec2(v.x,1.0-v.y);',
  '  float va=uRes.x/uRes.y;',
  '  vec2 vis=va>uAsp?vec2(1.0,uAsp/va):vec2(va/uAsp,1.0);',
  '  vis/=uZoom;',
  '  vec2 c=clamp(uFocus,vis*0.5,1.0-vis*0.5);',
  '  vec2 uv=c+(s-0.5)*vis;',
  // Dolly: near pixels spread away from the focus faster than far ones.
  '  float d=texture2D(uDepth,uv).r;',
  '  vec2 dol=(uv-uFocus)*uPush*0.18*d;',
  '  vec2 uv1=clamp(uv-shift(d)-dol,0.0,1.0);',
  '  d=texture2D(uDepth,uv1).r;',
  '  dol=(uv-uFocus)*uPush*0.18*d;',
  '  vec2 uv2=clamp(uv-shift(d)-dol,0.0,1.0);',
  '  vec3 col=texture2D(uTex,uv2).rgb;',
  '  float sd=texture2D(uDepth,uv2).r;',
  // The word lives at uWordDepth: it moves like a surface at that depth and
  // is hidden wherever the scene is nearer than it.
  '  vec2 wuv=clamp(uv-shift(uWordDepth)-(uv-uFocus)*uPush*0.18*uWordDepth,0.0,1.0);',
  '  vec4 w=texture2D(uWord,wuv);',
  '  float behind=1.0-smoothstep(uWordDepth-0.015,uWordDepth+0.015,sd);',
  '  col=mix(col,uWordCol,w.a*behind*uWordAlpha);',
  '  col+=vec3(0.02,0.07,0.11)*smoothstep(0.6,1.0,sd)*0.06*(0.6+0.4*sin(uTime*0.8));',
  '  gl_FragColor=vec4(col,uAlpha);',
  '}',
].join('\n');

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (t) => t * t * (3 - 2 * t);

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('Image failed: ' + src));
    im.src = src;
  });
}

/** Draws the stop's word into a transparent canvas in image space. */
function wordCanvas(stop, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  const word = stop.word;
  if (!word) return cv;
  const size = word.size * h;
  g.font = `700 ${size}px "Glacial Indifference", "Public Sans", system-ui, sans-serif`;
  g.textBaseline = 'alphabetic';
  g.textAlign = word.align || 'center';
  if (word.tracking) g.letterSpacing = `${word.tracking * size}px`;
  g.fillStyle = '#fff';
  g.fillText(word.text, word.x * w, word.y * h);
  return cv;
}

export function createHQScene(canvas, stops, opts = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL unavailable');

  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  [
    'uTex', 'uDepth', 'uWord', 'uRes', 'uAsp', 'uZoom', 'uFocus', 'uMouse', 'uAmp', 'uPush', 'uAlpha',
    'uWordDepth', 'uWordAlpha', 'uWordCol', 'uTime',
  ].forEach((n) => {
    U[n] = gl.getUniformLocation(prog, n);
  });
  gl.uniform1i(U.uTex, 0);
  gl.uniform1i(U.uDepth, 1);
  gl.uniform1i(U.uWord, 2);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const tex = (source) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  const small = window.innerWidth <= 820;
  const loaded = new Array(stops.length).fill(null);
  let alive = true;
  let raf = 0;
  let dirty = true;

  const state = { pos: 0, mx: 0, my: 0, tx: 0, ty: 0 };

  async function loadStop(i) {
    const s = stops[i];
    const [im, dm] = await Promise.all([loadImage(small && s.srcSmall ? s.srcSmall : s.src), loadImage(s.depth)]);
    if (!alive) return;
    const ww = small ? 1024 : 2048;
    const wc = wordCanvas(s, ww, Math.round(ww / s.aspect));
    loaded[i] = { color: tex(im), depth: tex(dm), word: tex(wc) };
    dirty = true;
  }

  // First stop first, then the rest in order.
  const ready = (async () => {
    if (document.fonts?.load) {
      await Promise.race([
        Promise.all([document.fonts.load('700 100px "Glacial Indifference"'), document.fonts.load('700 100px "Public Sans"')]),
        new Promise((r) => setTimeout(r, 2500)),
      ]).catch(() => {});
    }
    await loadStop(0);
    opts.onProgress?.(1 / stops.length);
    for (let i = 1; i < stops.length; i++) {
      await loadStop(i).catch(() => {});
      opts.onProgress?.((i + 1) / stops.length);
    }
  })();

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    dirty = true;
  }

  function drawStop(i, zoom, push, alpha, time) {
    const L = loaded[i];
    if (!L || alpha <= 0.001) return;
    const s = stops[i];
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, L.color);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, L.depth);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, L.word);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uAsp, s.aspect);
    gl.uniform1f(U.uZoom, zoom);
    gl.uniform2f(U.uFocus, s.focus[0], s.focus[1]);
    gl.uniform2f(U.uMouse, state.mx, state.my);
    gl.uniform1f(U.uAmp, opts.amp ?? 0.03);
    gl.uniform1f(U.uPush, push);
    gl.uniform1f(U.uAlpha, alpha);
    gl.uniform1f(U.uWordDepth, s.word ? s.word.depth : 2);
    gl.uniform1f(U.uWordAlpha, s.word ? s.word.alpha ?? 0.92 : 0);
    gl.uniform3f(U.uWordCol, 0.96, 0.97, 0.98);
    gl.uniform1f(U.uTime, time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const BASE = opts.base ?? 1.06; // leaves room for parallax at the edges
  function frame(t) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    // Ease the pointer.
    state.mx += (state.tx - state.mx) * 0.06;
    state.my += (state.ty - state.my) * 0.06;
    const moving = Math.abs(state.tx - state.mx) + Math.abs(state.ty - state.my) > 0.0005;
    if (!dirty && !moving && !opts.alwaysDraw) return;
    dirty = false;

    gl.clearColor(0.016, 0.031, 0.059, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const time = t / 1000;
    const pos = clamp(state.pos, 0, stops.length - 1);
    const i = Math.floor(pos);
    const f = pos - i;
    if (f < 1e-4 || i >= stops.length - 1) {
      drawStop(Math.min(i, stops.length - 1), BASE, 0, 1, time);
      return;
    }
    // Leaving: push into the room. Arriving: settle in from closer.
    const out = ease(f);
    drawStop(i, BASE * (1 + 0.45 * out), out * 1.6, 1, time);
    const a = ease(clamp((f - 0.45) / 0.5, 0, 1));
    drawStop(i + 1, BASE * (1 + 0.18 * (1 - ease(f))), (1 - ease(f)) * -0.6, a, time);
  }
  raf = requestAnimationFrame(frame);

  resize();

  return {
    ready,
    isLoaded: (i) => !!loaded[i],
    /** pos: 0 … stops−1 (fractions move between stops). mx/my: −1 … 1. */
    set({ pos, mx, my }) {
      if (pos !== undefined && pos !== state.pos) {
        state.pos = pos;
        dirty = true;
      }
      if (mx !== undefined) state.tx = mx;
      if (my !== undefined) state.ty = my;
    },
    resize,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      loaded.forEach((L) => L && [L.color, L.depth, L.word].forEach((t) => gl.deleteTexture(t)));
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
