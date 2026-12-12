// Spiral "vortex" of live-demo cards for the Our Work page.
// Ported from the MotionSites "Racing Portfolio" template (three.js spiral,
// curved cards, light core, shared-element flight into a case panel) and
// restyled in EVOBRAND colours and type.
import * as THREE from 'three';

/* ---------- helpers ---------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOut4 = (t) => 1 - (1 - t) ** 4;
const easeInOut3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const hex = (h) => { const e = parseInt(h.slice(1), 16); return new THREE.Vector3(((e >> 16) & 255) / 255, ((e >> 8) & 255) / 255, (e & 255) / 255); };

export const STAGE_BG = '#070b12';
const BG = hex(STAGE_BG);
const LIT = new THREE.Vector3(0.92, 0.98, 1);

/* ---------- card art: 1024 x 640 canvas per demo ---------- */
const CW = 1024, CH = 640;
const SERIF = 'Newsreader, Georgia, serif';
const LABEL = '"Glacial Indifference", "Public Sans", system-ui, sans-serif';

function rr(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
}
/** Edge colour of a screenshot (top-left and bottom-left pixels averaged), so a letterbox blends in. */
function edge(im) {
  try {
    const t = document.createElement('canvas'); t.width = 1; t.height = 2;
    const tc = t.getContext('2d');
    tc.drawImage(im, 4, 4, 1, 1, 0, 0, 1, 1);
    tc.drawImage(im, 4, im.naturalHeight - 5, 1, 1, 0, 1, 1, 1);
    const d = tc.getImageData(0, 0, 1, 2).data;
    return `rgb(${(d[0] + d[4]) >> 1},${(d[1] + d[5]) >> 1},${(d[2] + d[6]) >> 1})`;
  } catch { return null; }
}
/** Fill a window with a screenshot: cropped to cover, or whole (letterboxed) when contain is set. */
function cover(c, im, x, y, w, h, fy, bg, contain) {
  c.fillStyle = (contain && im && im.naturalWidth && edge(im)) || bg; c.fillRect(x, y, w, h);
  if (!im || !im.naturalWidth) return;
  const s = (contain ? Math.min : Math.max)(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * s, ih = im.naturalHeight * s;
  c.drawImage(im, x + (w - iw) / 2, y + (h - ih) * (contain ? 0.5 : fy), iw, ih);
}
function fit(c, lines, font, start, max) {
  let s = start;
  for (; s > 12; s -= 2) { c.font = font(s); if (lines.every((l) => c.measureText(l).width <= max)) break; }
  return s;
}
/** "● LIVE DEMO" label with a ring dot, like the template's brand pill. */
function pill(c, text, x, y, s, ink, color, align = 'right') {
  c.font = `700 ${s}px ${LABEL}`;
  c.letterSpacing = `${s * 0.12}px`;
  c.textBaseline = 'middle';
  c.textAlign = align;
  c.fillStyle = ink;
  const tw = c.measureText(text).width, r = s * 0.4;
  const left = align === 'right' ? x - tw : x;
  c.fillText(text, align === 'right' ? x : x + r * 2 + s * 0.4, y);
  const cx = align === 'right' ? left - r - s * 0.4 : x + r;
  c.beginPath(); c.arc(cx, y, r, 0, Math.PI * 2); c.fill();
  c.fillStyle = color; c.beginPath(); c.arc(cx, y, r * 0.42, 0, Math.PI * 2); c.fill();
  c.letterSpacing = '0px';
}
/** Split a title into two balanced lines. */
export function twoLines(t) {
  const w = t.split(' ');
  if (w.length < 2) return [t];
  let best = 1, bd = 1e9;
  for (let i = 1; i < w.length; i++) {
    const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length);
    if (d < bd) { bd = d; best = i; }
  }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
}

export function drawCard(o, im, cv = document.createElement('canvas')) {
  cv.width = CW; cv.height = CH;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, CW, CH);
  c.fillStyle = o.color; c.fillRect(0, 0, CW, CH);
  const L = twoLines(o.title), m = 30, shot = '#0c1420';
  c.textAlign = 'left';
  if (o.clean) {
    c.save(); rr(c, 18, 18, CW - 36, CH - 36, 22); c.clip(); cover(c, im, 18, 18, CW - 36, CH - 36, 0, shot, o.fit !== 'cover'); c.restore();
  } else if (o.layout === 'band') {
    c.save(); rr(c, m, 168, CW - m * 2, CH - 168 - m, 18); c.clip(); cover(c, im, m, 168, CW - m * 2, CH - 168 - m, 0, shot, o.fit !== 'cover'); c.restore();
    const s = fit(c, L, (z) => `500 ${z}px ${SERIF}`, 66, 640);
    c.fillStyle = o.ink; c.textBaseline = 'alphabetic'; c.letterSpacing = `${-s * 0.015}px`;
    const lh = s * 0.98, y0 = 168 / 2 - (lh * L.length) / 2 + s * 0.78;
    L.forEach((l, i) => c.fillText(l, m + 12, y0 + i * lh));
    c.letterSpacing = '0px';
    pill(c, 'LIVE DEMO', CW - m - 10, 64, 26, o.ink, o.color);
  } else if (o.layout === 'side') {
    c.save(); rr(c, 250, m, CW - 250 - m, CH - m * 2, 18); c.clip(); cover(c, im, 250, m, CW - 250 - m, CH - m * 2, 0, shot, o.fit !== 'cover'); c.restore();
    c.save(); c.translate(m + 8, CH - m - 4); c.rotate(-Math.PI / 2);
    const U = L.map((l) => l.toUpperCase());
    const s = fit(c, U, (z) => `700 ${z}px ${LABEL}`, 92, CH - m * 2 - 40);
    c.fillStyle = o.ink; c.textBaseline = 'top'; c.letterSpacing = `${s * 0.02}px`;
    U.forEach((l, i) => c.fillText(l, 0, i * s * 0.98));
    c.restore(); c.letterSpacing = '0px';
  } else {
    c.save(); rr(c, 18, 18, CW - 36, CH - 36, 22); c.clip(); cover(c, im, 18, 18, CW - 36, CH - 36, 0, shot, o.fit !== 'cover');
    const g = c.createLinearGradient(0, CH * 0.32, 0, CH);
    g.addColorStop(0, 'rgba(4,8,15,0)'); g.addColorStop(1, 'rgba(4,8,15,0.86)');
    c.fillStyle = g; c.fillRect(0, 0, CW, CH); c.restore();
    const s = fit(c, L, (z) => `500 ${z}px ${SERIF}`, 74, 700);
    c.fillStyle = '#f5f8fb'; c.textBaseline = 'alphabetic'; c.letterSpacing = `${-s * 0.015}px`;
    const lh = s * 0.98;
    L.forEach((l, i) => c.fillText(l, 58, CH - 62 - (L.length - 1 - i) * lh));
    c.letterSpacing = '0px';
    c.font = `700 22px ${LABEL}`; c.letterSpacing = '2.6px';
    const pw = c.measureText('LIVE DEMO').width + 70; c.letterSpacing = '0px';
    c.fillStyle = o.color; rr(c, CW - 18 - pw - 22, 40, pw, 52, 26); c.fill();
    pill(c, 'LIVE DEMO', CW - 18 - 46, 66, 22, o.ink, o.color);
  }
  return cv;
}

/* ---------- shaders (from the template) ---------- */
const CARD_W = 2.5, CARD_H = CARD_W / 1.6, SEG = 40;
const cardVS = `varying vec2 vUv;varying vec3 vN;varying vec3 vW;
void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const cardFS = `uniform sampler2D map;uniform vec3 uBack;uniform vec3 uFog;uniform vec3 uCore;uniform vec3 uLit;uniform vec2 uSize;
uniform float uFogAmt;uniform float uAlpha;uniform float uHover;uniform float uGlint;uniform float uLoaded;
varying vec2 vUv;varying vec3 vN;varying vec3 vW;
void main(){
  vec2 q=(vUv-0.5)*uSize;float rad=0.085;vec2 b=uSize*0.5-rad;vec2 e=abs(q)-b;
  float d=length(max(e,0.0))+min(max(e.x,e.y),0.0)-rad;float aa=max(fwidth(d)*1.2,1e-4);
  float m=1.0-smoothstep(-aa,aa,d);if(m<0.002)discard;
  vec3 V=normalize(cameraPosition-vW);vec3 N=normalize(vN);vec3 col;
  if(gl_FrontFacing){col=mix(uBack,texture2D(map,vUv).rgb,uLoaded);}else{col=uBack*0.58;N=-N;}
  float facing=clamp(dot(N,V),0.0,1.0);vec3 L=normalize(uCore-vW);float lam=max(dot(N,L),0.0);
  float edge=smoothstep(-0.05,0.0,d);float fres=pow(1.0-facing,3.0);
  col*=0.84+0.16*facing;col+=uLit*(edge*0.3+fres*0.22)*(0.35+lam);
  float g=vUv.x*0.85+vUv.y*0.4-uGlint;col+=uLit*0.2*exp(-g*g*60.0)*step(-0.4,uGlint)*step(uGlint,1.6);
  col+=uHover*0.035;col=mix(col,uFog,clamp(uFogAmt,0.0,1.0));
  gl_FragColor=vec4(col,m*uAlpha);
}`;
const bgVS = 'void main(){gl_Position=vec4(position.xy,0.0,1.0);}';
const bgFS = `uniform sampler2D uPlate;uniform float uPlateOn;uniform float uPlateAR;uniform float uPlateZoom;uniform vec2 uRes;uniform vec2 uCore;uniform vec3 uBg;uniform vec3 uAccent;uniform float uTime;uniform float uSpin;uniform float uTravel;uniform float uDim;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 frag=gl_FragCoord.xy;vec2 p=(frag-uCore)/uRes.y;float r=length(p);float a=atan(p.y,p.x);vec2 uv=frag/uRes;
  float vig=smoothstep(1.3,0.15,length((uv-0.5)*vec2(uRes.x/uRes.y,1.0)));
  float rays=(0.5+0.5*sin(a*9.0+uSpin*2.0))*(0.5+0.5*sin(a*23.0-uSpin*3.0+1.7));
  rays=pow(rays,3.0)*exp(-r*2.4)*smoothstep(0.0,0.14,r);
  float ring=1.0-abs(fract(log(r+0.001)*2.4-uTravel)-0.5)*2.0;ring=pow(ring,22.0)*smoothstep(0.06,0.35,r)*exp(-r*1.1);
  float halo=exp(-r*5.2);float core=exp(-r*r*260.0);
  vec3 tint=mix(vec3(0.62,0.9,1.0),uAccent,0.35);vec3 col=uBg;
  if(uPlateOn>0.5){float A=uRes.x/uRes.y;vec2 pu=A>uPlateAR?vec2(uv.x,(uv.y-0.5)*uPlateAR/A+0.5):vec2((uv.x-0.5)*A/uPlateAR+0.5,uv.y);
    pu=(pu-0.5)/uPlateZoom+0.5;vec3 pl=texture2D(uPlate,pu).rgb;col=mix(uBg,pl*0.62,0.92);}
  col*=mix(0.5,1.0,vig);col+=tint*(halo*0.3+rays*0.16)+vec3(0.8,0.95,1.0)*ring*0.05;col+=vec3(0.9,0.98,1.0)*core*0.72;col*=1.0-uDim*0.6;
  col+=(hash(frag+fract(uTime)*97.0)-0.5)*0.035;
  gl_FragColor=vec4(col,1.0);
}`;

class Card {
  constructor(canvas, color, aniso) {
    this.k = -1; this.hover = 0; this.glint = 2; this.alpha = 0; this.ov = 0; this.from = 0; this.to = 0; this.t = 1; this.roll = 1;
    const g = new THREE.PlaneGeometry(CARD_W, CARD_H, SEG, 1), p = g.attributes.position.array;
    this.base = new Float32Array((p.length / 3) * 2);
    for (let i = 0; i < p.length / 3; i++) { this.base[i * 2] = p[i * 3]; this.base[i * 2 + 1] = p[i * 3 + 1]; }
    this.tex = new THREE.CanvasTexture(canvas);
    this.tex.colorSpace = THREE.NoColorSpace; this.tex.anisotropy = aniso; this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = new THREE.ShaderMaterial({
      vertexShader: cardVS, fragmentShader: cardFS, transparent: true, side: THREE.DoubleSide,
      uniforms: {
        map: { value: this.tex }, uBack: { value: hex(color) }, uFog: { value: BG.clone() }, uCore: { value: new THREE.Vector3() }, uLit: { value: LIT.clone() },
        uSize: { value: new THREE.Vector2(CARD_W, CARD_H) }, uFogAmt: { value: 0 }, uAlpha: { value: 1 }, uHover: { value: 0 }, uGlint: { value: 2 }, uLoaded: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
  }
  bend(k) {
    if (Math.abs(k - this.k) < 1e-4) return;
    this.k = k;
    const g = this.mesh.geometry, p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < this.base.length / 2; i++) {
      const x = this.base[i * 2], y = this.base[i * 2 + 1];
      if (k < 1e-4) { p[i * 3] = x; p[i * 3 + 2] = 0; n[i * 3] = 0; n[i * 3 + 2] = 1; }
      else { const a = x * k; p[i * 3] = Math.sin(a) / k; p[i * 3 + 2] = (1 - Math.cos(a)) / k; n[i * 3] = -Math.sin(a); n[i * 3 + 2] = Math.cos(a); }
      p[i * 3 + 1] = y; n[i * 3 + 1] = 0;
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.computeBoundingSphere();
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); }
}

/**
 * @param {HTMLElement} host   element the canvas fills
 * @param {object} o
 * @param {HTMLCanvasElement[]} o.canvases  card art, one per demo
 * @param {string[]} o.colors
 * @param {boolean} o.reduced
 * @param {(disp:number)=>void} o.onFrame   the animated position, every frame
 */
export class DemoVortex {
  constructor(host, o) {
    this.host = host; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(52, 1, 0.05, 120); this.cards = []; this.ray = new THREE.Raycaster();
    this.raf = 0; this.last = 0; this.running = false; this.visible = true; this.w = 1; this.h = 1;
    this.target = 0; this.disp = -5.5; this.warp = 0; this.spin = 0; this.travel = 0; this.time = 0;
    this.accent = new THREE.Vector3(0.13, 0.78, 0.9); this.accentTo = new THREE.Vector3(); this.pointer = new THREE.Vector2(); this.look = new THREE.Vector2();
    this.hovered = -1; this.openIdx = null; this.openAny = 0; this.slot = null;
    this.m4 = new THREE.Matrix4(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.vx = new THREE.Vector3(); this.vy = new THREE.Vector3(); this.vn = new THREE.Vector3();
    this.q1 = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.q3 = new THREE.Quaternion(); this.e1 = new THREE.Euler(); this.core = new THREE.Vector3();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setClearColor(new THREE.Color(BG.x, BG.y, BG.z), 1);
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.className = 'vx-gl';
    host.appendChild(this.renderer.domElement);
    this.reduced = o.reduced; this.onFrame = o.onFrame;
    if (this.reduced) this.disp = 0;
    this.colors = o.colors.map(hex);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.bg = new THREE.Mesh(tri, new THREE.ShaderMaterial({
      vertexShader: bgVS, fragmentShader: bgFS, depthTest: false, depthWrite: false,
      uniforms: { uPlate: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }, uPlateOn: { value: 0 }, uPlateAR: { value: 16 / 9 }, uPlateZoom: { value: 1.03 }, uRes: { value: new THREE.Vector2(1, 1) }, uCore: { value: new THREE.Vector2() }, uBg: { value: BG.clone() }, uAccent: { value: this.accent }, uTime: { value: 0 }, uSpin: { value: 0 }, uTravel: { value: 0 }, uDim: { value: 0 } },
    }));
    this.bg.frustumCulled = false; this.bg.renderOrder = -10; this.scene.add(this.bg);
    const an = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    o.canvases.forEach((cv, i) => { const c = new Card(cv, o.colors[i], an); this.cards.push(c); this.scene.add(c.mesh); });
    this.frame = this.frame.bind(this); this.sync = this.sync.bind(this);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.sync(); }); this.io.observe(host);
    document.addEventListener('visibilitychange', this.sync);
    this.resize(); this.sync();
  }
  sync() {
    const on = this.visible && document.visibilityState === 'visible';
    if (on && !this.running) { this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
    else if (!on && this.running) { this.running = false; cancelAnimationFrame(this.raf); }
  }
  frame(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const h = Math.min(0.05, (now - this.last) / 1e3); this.last = now; this.time += h;
    const d = this.cards.length, p = this.rig, m = this.reduced, prev = this.disp;
    this.disp += (this.target - this.disp) * (1 - Math.exp(-h * (m ? 40 : 6)));
    const vel = h > 0 ? (this.disp - prev) / h : 0, wt = m ? 0 : clamp(Math.abs(vel) * 0.32, 0, 1.3);
    this.warp += (wt - this.warp) * (1 - Math.exp(-h * 5));
    if (!m) this.spin += h * 0.03 * (1 - this.openAny * 0.7);
    this.travel = this.disp * 0.5 + (m ? 0 : this.time * 0.04);
    this.onFrame?.(this.disp);
    const op = this.openIdx === null ? 0 : 1; this.openAny += (op - this.openAny) * (1 - Math.exp(-h * 5));
    const lk = m ? 0 : 1;
    this.look.x += (this.pointer.x * lk - this.look.x) * (1 - Math.exp(-h * 3));
    this.look.y += (this.pointer.y * lk - this.look.y) * (1 - Math.exp(-h * 3));
    this.camera.rotation.set(this.look.y * 0.035, -this.look.x * 0.05, 0); this.camera.updateMatrixWorld();
    const ai = this.openIdx ?? (((Math.round(this.disp) % d) + d) % d);
    this.accentTo.copy(this.colors[ai]); this.accent.lerp(this.accentTo, 1 - Math.exp(-h * 3));
    this.core.set(p.axis.x, p.axis.y, p.z0 - p.dz * (d - 2));
    const pr = this.renderer.getPixelRatio(); this.v1.copy(this.core).project(this.camera);
    const u = this.bg.material.uniforms;
    u.uCore.value.set(((this.v1.x + 1) / 2) * this.w * pr, ((this.v1.y + 1) / 2) * this.h * pr);
    u.uTime.value = this.time; u.uSpin.value = this.spin * 2 + this.disp * 0.15; u.uTravel.value = this.travel; u.uDim.value = this.openAny;
    let sx = 0, sy = 0, sd = 4;
    if (this.slot && (this.openIdx !== null || this.openAny > 0.01)) {
      const hr = this.host.getBoundingClientRect(), r = this.slot.getBoundingClientRect();
      const F = Math.max(40, Math.min(r.width, r.height * 1.6)), T = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      sd = (CARD_W * this.h) / (2 * F * T); const U = this.h / (2 * sd * T);
      sx = (r.left - hr.left + r.width / 2 - this.w / 2) / U; sy = -(r.top - hr.top + r.height / 2 - this.h / 2) / U;
    }
    for (let j = 0; j < d; j++) {
      const c = this.cards[j], F = c.mesh.material.uniforms;
      let X = (((j - this.disp) % d) + d) % d; if (X > d - 2.5) X -= d;
      const U = p.theta0 + p.dir * X * p.step * (1 - this.warp * 0.06) + this.spin, z = p.z0 - X * p.dz * (1 + this.warp * 0.2), V = Math.cos(U), S = Math.sin(U);
      c.hover += ((this.hovered === j && this.openIdx === null ? 1 : 0) - c.hover) * (1 - Math.exp(-h * 9));
      if (c.glint < 1.6) c.glint += h * 2.2;
      this.vn.set(-V, -S, p.tilt * (1 + c.hover * 0.35)).normalize();
      this.vy.set(0, 1, 0).addScaledVector(this.vn, -this.vn.y).normalize(); this.vx.crossVectors(this.vy, this.vn);
      this.m4.makeBasis(this.vx, this.vy, this.vn); this.q1.setFromRotationMatrix(this.m4);
      this.v1.set(p.axis.x + p.r * V, p.axis.y + p.r * S, z); this.v1.x -= V * 0.32 * c.hover; this.v1.y -= S * 0.32 * c.hover; this.v1.z += 0.3 * c.hover;
      if (c.t < 1) {
        c.t = Math.min(1, c.t + h / (m ? 0.32 : c.to > c.from ? 0.95 : 0.85));
        const e = c.to > c.from ? easeInOut3(c.t) : easeOut4(c.t); c.ov = c.from + (c.to - c.from) * e;
      }
      let tt = c.ov, lt = 1;
      if (m && c.t < 1) { tt = c.t < 0.5 ? c.from : c.to; lt = Math.abs(1 - 2 * c.t); }
      if (tt > 1e-4) {
        this.v2.set(sx, sy, -sd).applyMatrix4(this.camera.matrixWorld);
        this.e1.set(this.pointer.y * 0.1 * (m ? 0 : 1), -this.pointer.x * 0.14 * (m ? 0 : 1), 0);
        this.q2.setFromEuler(this.e1).premultiply(this.camera.quaternion);
        this.v1.lerp(this.v2, tt);
        const arc = Math.sin(Math.PI * tt) * (m ? 0 : 1);
        this.v2.set(0, 0, 1).applyQuaternion(this.camera.quaternion).multiplyScalar(arc * 0.7); this.v1.add(this.v2);
        this.q1.slerp(this.q2, tt); this.q3.setFromAxisAngle(this.v2.set(0, 0, 1), arc * 0.22 * c.roll); this.q1.multiply(this.q3);
      }
      c.mesh.position.copy(this.v1); c.mesh.quaternion.copy(this.q1); c.mesh.scale.setScalar(1 + c.hover * 0.035);
      const bendK = 0.42 * (1 + this.warp * 0.9) * (1 - c.hover * 0.25); c.bend(bendK * (1 - sstep(0.12, 0.85, tt)));
      const B = sstep(1.5, d - 3, X), J = sstep(-0.95, -0.25, X) * (1 - B * 0.9) * (1 - sstep(d - 4.5, d - 2.7, X)), W = 1 - this.openAny * (1 - tt) * 0.6;
      c.alpha = (J + (1 - J) * tt) * lt * W; F.uAlpha.value = c.alpha;
      const dim = this.openAny * (1 - tt) * 0.6; F.uFogAmt.value = Math.min(1, B * 0.35 * (1 - tt) + dim);
      F.uHover.value = c.hover; F.uGlint.value = c.glint; F.uCore.value.copy(this.core);
      c.mesh.visible = c.alpha > 0.002; c.mesh.renderOrder = tt > 0.001 ? 5 : 0; c.mesh.material.depthTest = tt < 0.02;
    }
    this.renderer.render(this.scene, this.camera);
  }
  setTarget(v) { this.target = v; }
  setPointer(x, y) { this.pointer.set(x, y); }
  setHover(i) { if (i !== this.hovered) { this.hovered = i; if (i >= 0 && !this.reduced) this.cards[i].glint = -0.4; } }
  setSlot(el) { this.slot = el; }
  refresh(i) { const c = this.cards[i]; if (c) { c.tex.needsUpdate = true; c.mesh.material.uniforms.uLoaded.value = 1; } }
  open(i) {
    const prev = this.openIdx; this.openIdx = i;
    const go = (c, to) => { c.from = c.ov; c.to = to; c.t = 0; c.roll = Math.random() > 0.5 ? 1 : -1; };
    if (prev !== null && prev !== i) go(this.cards[prev], 0);
    if (i !== null && prev !== i) go(this.cards[i], 1);
  }
  pick(x, y) {
    const r = this.host.getBoundingClientRect();
    const v = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const ms = this.cards.filter((c) => c.alpha > 0.35).map((c) => c.mesh), hit = this.ray.intersectObjects(ms, false)[0];
    return hit ? this.cards.findIndex((c) => c.mesh === hit.object) : -1;
  }
  /** Paint a photo behind the spiral (cover-fit, dimmed, zoomed in by `zoom`). */
  setPlate(img, zoom = 1.03) {
    const u = this.bg.material.uniforms, t = new THREE.Texture(img);
    t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.plate?.dispose(); this.plate = t;
    u.uPlate.value = t; u.uPlateAR.value = img.naturalWidth / img.naturalHeight; u.uPlateOn.value = 1; u.uPlateZoom.value = zoom;
  }
  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight); this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    const a = w / h, tall = a < 0.85;
    this.rig = tall
      ? { axis: new THREE.Vector2(0.65, -0.75), r: 2.45, step: 0.82, dz: 1.4, z0: -6.4, tilt: 0.95, theta0: 1.95, dir: -1, fov: 64 }
      : { axis: new THREE.Vector2(1.6, -0.45), r: 2.8, step: 0.8, dz: 1.35, z0: -5.4, tilt: 0.86, theta0: 2.75, dir: -1, fov: 50 };
    this.camera.fov = this.rig.fov; this.camera.aspect = a; this.camera.updateProjectionMatrix();
    this.bg.material.uniforms.uRes.value.copy(this.renderer.getDrawingBufferSize(new THREE.Vector2()));
  }
  dispose() {
    this.running = false; cancelAnimationFrame(this.raf);
    this.ro.disconnect(); this.io.disconnect(); document.removeEventListener('visibilitychange', this.sync);
    this.cards.forEach((c) => c.dispose());
    this.bg.geometry.dispose(); this.bg.material.dispose(); this.plate?.dispose(); this.bg.material.uniforms.uPlate.value.dispose?.();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
