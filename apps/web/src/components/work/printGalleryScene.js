// Curved gallery passage for the Recent Launches section.
// Adapted from the MotionSites "Print Gallery" template: a ring-shaped corridor
// with framed work on both walls. Drag to walk, click a frame to glide up to it,
// click it again to open the project.
import * as THREE from 'three';

const R = 18;        // outer wall radius
const RIN = 12.2;    // inner wall radius
const H = 6.2;       // wall height
const ASPECT = 1.6;  // frame aspect (site screenshots are landscape)
const PW = 2.25;
const PH = PW / ASPECT;
const PY = 2.0;      // frame centre height
const D_WALK = 0.14; // walk offset so the chosen frame sits near-right

const lerp = (a, b, t) => a + (b - a) * t;
const mixPose = (a, b, t) => ({ th: lerp(a.th, b.th, t), r: lerp(a.r, b.r, t), yaw: lerp(a.yaw, b.yaw, t), y: lerp(a.y, b.y, t), pitch: lerp(a.pitch, b.pitch, t) });
// Camera travel leads and the turn lags, so the frame slides in from the right and settles.
const glidePose = (a, b, t) => {
  const m = 1 - (1 - t) ** 4, q = 1 - (1 - t) ** 2, c = 1 - (1 - t) ** 3;
  return { th: lerp(a.th, b.th, m), r: lerp(a.r, b.r, c), yaw: lerp(a.yaw, b.yaw, q), y: lerp(a.y, b.y, c), pitch: lerp(a.pitch, b.pitch, c) };
};
const expo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

function gradTex(stops) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function radial(inner, outer, a) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, inner); g.addColorStop(a, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function floorTex() {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(512, 512, 512 * RIN / R, 512, 512, 512);
  g.addColorStop(0, '#0a1220'); g.addColorStop(0.55, '#0d1828'); g.addColorStop(1, '#0b1523');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function labelTex(item) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 210;
  const x = c.getContext('2d');
  x.fillStyle = '#f5f8fb';
  let size = 66;
  x.font = `500 ${size}px Newsreader, Georgia, serif`;
  while (x.measureText(item.title).width > 980 && size > 34) { size -= 2; x.font = `500 ${size}px Newsreader, Georgia, serif`; }
  x.fillText(item.title, 20, 86);
  x.font = '600 30px "Glacial Indifference", "Public Sans", sans-serif';
  x.fillStyle = '#22c8e5';
  x.globalAlpha = 0.9;
  const meta = `${item.industry} · ${item.link ? 'LIVE SITE' : 'LAUNCH'}`.toUpperCase();
  x.fillText(meta.split('').join(String.fromCharCode(8202)), 22, 160);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param {Array} o.items            projects: { title, industry, image, link }
 * @param {boolean} o.reduce         prefers-reduced-motion
 * @param {(i:number)=>void} o.onCurrent  the project nearest the viewer changed
 * @param {(m:string)=>void} o.onMode     'walk' | 'focus'
 * @param {(i:number, rect:object)=>void} o.onOpen  open a project; rect is the frame on screen (stage px)
 * @param {(on:boolean,x:number,y:number)=>void} o.onPill  hover pill over the focused frame
 */
export function createPrintGallery({ canvas, items, reduce, onCurrent, onMode, onOpen, onPill, onReady }) {
  const n = items.length;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f1419');
  scene.fog = new THREE.Fog(new THREE.Color('#0f1419'), 9, 40);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.05, 100);


  const disposables = [];
  const keep = (o) => { disposables.push(o); return o; };

  const outer = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(R, R, H, 160, 1, true)),
    keep(new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: keep(gradTex([[0, '#0a1626'], [0.2, '#102238'], [0.6, '#0f2034'], [0.86, '#0c1a2c'], [1, '#08111d']])) })),
  );
  outer.position.y = H / 2; scene.add(outer);
  const inner = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(RIN, RIN, H, 120, 1, true)),
    keep(new THREE.MeshBasicMaterial({ map: keep(gradTex([[0, '#0b1828'], [0.3, '#12263d'], [0.8, '#10223a'], [1, '#09131f']])) })),
  );
  inner.position.y = H / 2; scene.add(inner);
  const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(R, 160)), keep(new THREE.MeshBasicMaterial({ map: keep(floorTex()) })));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const ceil = new THREE.Mesh(keep(new THREE.CircleGeometry(R, 160)), keep(new THREE.MeshBasicMaterial({ color: '#0a121c', side: THREE.BackSide })));
  ceil.rotation.x = -Math.PI / 2; ceil.position.y = H; scene.add(ceil);

  const haloTex = keep(radial('rgba(34,200,229,0.14)', 'rgba(34,200,229,0)', 0));
  const shadowTex = keep(radial('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 0.3));

  // Screenshots: one texture per project. Default fits the whole screenshot;
  // every item shows the full uncropped screenshot, letterboxed cleanly, unless it sets fit: 'cover'.
  const loader = new THREE.TextureLoader();
  let loaded = 0;
  const textures = items.map((item) => {
    const t = loader.load(item.image, (tex) => {
      const img = tex.image;
      const ia = img.width / img.height;
      if (item.fit !== 'cover') {
        const cw = 1024;
        const ch = Math.round(cw / ASPECT);
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext('2d');
        // Sample top-left & bottom-left edge color from the screenshot so padding blends seamlessly
        const sample = document.createElement('canvas');
        sample.width = 1;
        sample.height = 2;
        const sctx = sample.getContext('2d');
        sctx.drawImage(img, 4, 4, 1, 1, 0, 0, 1, 1);
        sctx.drawImage(img, 4, Math.max(0, img.height - 5), 1, 1, 0, 1, 1, 1);
        const d = sctx.getImageData(0, 0, 1, 2).data;
        const grad = ctx.createLinearGradient(0, 0, 0, ch);
        grad.addColorStop(0, `rgb(${d[0]},${d[1]},${d[2]})`);
        grad.addColorStop(1, `rgb(${d[4]},${d[5]},${d[6]})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cw, ch);

        const scale = Math.min(cw / img.width, ch / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
        tex.image = c;
        tex.repeat.set(1, 1);
        tex.offset.set(0, 0);
      } else if (ia > ASPECT) {
        tex.repeat.set(ASPECT / ia, 1);
        tex.offset.set((1 - ASPECT / ia) / 2, 0);
      } else {
        tex.repeat.set(1, ia / ASPECT);
        tex.offset.set(0, 1 - ia / ASPECT);
      }
      tex.needsUpdate = true;
      loaded += 1;
      if (loaded === n) ready.art = true;
    }, undefined, () => { loaded += 1; if (loaded === n) ready.art = true; });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return keep(t);
  });

  // Slots: the outer wall repeats the set to fill the ring; the inner wall shows it offset.
  const NOUT = n * Math.max(1, Math.round(28 / n));
  const STEP = (Math.PI * 2) / NOUT;
  const NIN = Math.max(8, Math.round((2 * Math.PI * RIN) / 4));
  const frames = [];
  const frameMat = keep(new THREE.MeshBasicMaterial({ color: '#2a3a4f' }));
  const frameGeo = keep(new THREE.BoxGeometry(PW + 0.08, PH + 0.08, 0.06));
  const printGeo = keep(new THREE.PlaneGeometry(PW, PH));
  const haloGeo = keep(new THREE.PlaneGeometry(PW * 1.9, PH * 2.1));
  const shadowGeo = keep(new THREE.PlaneGeometry(PW * 1.2, PH * 1.25));
  const labelGeo = keep(new THREE.PlaneGeometry(1.7, (1.7 * 210) / 1024));
  const haloMat = keep(new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false }));
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  const printMats = textures.map((map) => keep(new THREE.MeshBasicMaterial({ map })));

  function buildFrames() {
    const labelMats = items.map((it) => keep(new THREE.MeshBasicMaterial({ map: keep(labelTex(it)), transparent: true })));
    const list = [];
    for (let s = 0; s < NOUT; s++) list.push({ side: 'out', a: s * STEP, idx: s % n });
    const shift = Math.floor(n / 2);
    for (let k = 0; k < NIN; k++) list.push({ side: 'in', a: ((k + 0.5) * Math.PI * 2) / NIN, idx: (k + shift) % n });
    list.forEach(({ side, a, idx }, slot) => {
      const g = new THREE.Group();
      const rr = side === 'out' ? R - 0.02 : RIN + 0.02;
      g.position.set(rr * Math.cos(a), 0, rr * Math.sin(a));
      if (side === 'out') g.lookAt(0, 0, 0); else g.lookAt(2 * g.position.x, 0, 2 * g.position.z);
      const halo = new THREE.Mesh(haloGeo, haloMat); halo.position.set(0, PY + 0.05, 0.005); g.add(halo);
      const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.position.set(0.05, PY - 0.06, 0.01); g.add(sh);
      const fr = new THREE.Mesh(frameGeo, frameMat); fr.position.set(0, PY, 0.045); g.add(fr);
      const pr = new THREE.Mesh(printGeo, printMats[idx]); pr.position.set(0, PY, 0.077); pr.userData.slot = slot; g.add(pr);
      const lb = new THREE.Mesh(labelGeo, labelMats[idx]); lb.position.set(-PW / 2 + 0.85, PY - PH / 2 - 0.34, 0.02); g.add(lb);
      scene.add(g);
      frames.push({ slot, idx, side, a, group: g, print: pr });
    });
  }

  /* ---------- camera ---------- */
  let width = 1, height = 1;
  // Looking-closer framing: the camera's view is zoomed (z) around a centre (cx, cy) in screen px,
  // so the frame and the info card beside it fill the stage together. Identity is the plain view.
  const vo = { cx: 0, cy: 0, z: 1, on: false }, voT = { cx: 0, cy: 0, z: 1 };
  function applyView() {
    if (!vo.on) { if (camera.view?.enabled) { camera.clearViewOffset(); } return; }
    const w = width / vo.z, h = height / vo.z;
    camera.setViewOffset(width, height, vo.cx - w / 2, vo.cy - h / 2, w, h);
  }
  function resetView() { voT.cx = width / 2; voT.cy = height / 2; voT.z = 1; }
  const portrait = () => width < height;
  const WALK = { r: 15.6, yaw: -0.3, y: 1.92, pitch: -0.12 };
  const WALK_P = { r: 15.4, yaw: -0.42, y: 1.9, pitch: -0.1 };
  const focusFor = (side) => {
    const d = portrait() ? 4.9 : 3.9;
    const y = portrait() ? PY - 0.7 : PY - 0.38;
    return side === 'in' ? { r: RIN + d, yaw: -Math.PI / 2, y, pitch: 0 } : { r: R - d, yaw: Math.PI / 2, y, pitch: 0 };
  };
  const D = () => (portrait() ? D_WALK + STEP * 0.9 : D_WALK);
  const poseFor = (kind, th, side = 'out') => ({ th, ...(kind === 'walk' ? (portrait() ? WALK_P : WALK) : focusFor(side)) });
  const tmpL = new THREE.Vector3();
  function applyPose(p) {
    const c = Math.cos(p.th), s = Math.sin(p.th);
    camera.position.set(p.r * c, p.y, p.r * s);
    const tx = s, tz = -c; // forward tangent, centre on the left
    const dx = Math.cos(p.yaw) * tx + Math.sin(p.yaw) * c;
    const dz = Math.cos(p.yaw) * tz + Math.sin(p.yaw) * s;
    tmpL.set(camera.position.x + dx, p.y + p.pitch, camera.position.z + dz);
    camera.lookAt(tmpL);
  }

  /* ---------- state ---------- */
  const GLIDE = reduce ? 0 : 950;
  const TAU_WALK = 0.36;
  const st = { mode: 'walk', base: 0, scroll: 0, th: 0, glide: null, focusSlot: -1, pose: null, current: -1, pointer: { x: -1, y: -1 }, inView: true, paused: false };
  const ready = { art: false, fonts: false };
  const target = () => st.base + st.scroll;

  const setMode = (m) => { if (st.mode !== m) { st.mode = m; if (m === 'walk' || m === 'focus') onMode?.(m); } };
  function startGlide(to, then) {
    st.glide = { from: { ...st.pose }, to, t0: performance.now(), dur: GLIDE, then };
    st.mode = 'glide';
  }
  function focusSlot(s) {
    const f = frames[s];
    let a = f.a;
    while (a - st.pose.th > Math.PI) a -= Math.PI * 2;
    while (a - st.pose.th < -Math.PI) a += Math.PI * 2;
    st.focusSlot = s;
    setCurrent(f.idx);
    startGlide(poseFor('focus', a, f.side), () => { setMode('focus'); st.th = a + D(); st.base = st.th - st.scroll; });
  }
  function stepBack() {
    if (st.mode !== 'focus') return;
    st.th = st.pose.th + D(); st.base = st.th - st.scroll;
    onPill?.(false);
    resetView();
    startGlide(poseFor('walk', st.th), () => { setMode('walk'); st.focusSlot = -1; });
  }
  function step(d) {
    if (st.mode === 'focus') stepBack();
    if (st.mode !== 'walk' && st.mode !== 'glide') return;
    const t = (Math.round((target() - D()) / STEP) - d) * STEP + D();
    st.base = t - st.scroll;
  }
  function setCurrent(i) { if (i !== st.current) { st.current = i; onCurrent?.(i); } }
  function nearestOutSlot(th) {
    const here = (((th - D()) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let best = null, bd = 1e9;
    frames.forEach((f) => {
      if (f.side !== 'out') return;
      let d = Math.abs(f.a - here); d = Math.min(d, 2 * Math.PI - d);
      if (d < bd) { bd = d; best = f; }
    });
    return best;
  }

  /* ---------- picking ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmpV = new THREE.Vector3();
  const printMeshes = () => frames.map((f) => f.print);
  function pick(x, y) {
    ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(printMeshes(), false)[0];
    return hit ? hit.object.userData.slot : -1;
  }
  function projectSlot(s) {
    const f = frames[s];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    [[-PW / 2, PY + PH / 2], [PW / 2, PY + PH / 2], [-PW / 2, PY - PH / 2], [PW / 2, PY - PH / 2]].forEach(([px, py]) => {
      tmpV.set(px, py, 0.08); f.group.localToWorld(tmpV); tmpV.project(camera);
      const sx = ((tmpV.x + 1) / 2) * width, sy = ((1 - tmpV.y) / 2) * height;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function open(slot) {
    onPill?.(false);
    onOpen?.(frames[slot].idx, projectSlot(slot));
  }

  /* ---------- input (coords are relative to the stage) ---------- */
  let drag = null;
  function pointerDown(x, y, id) { drag = { x, y, base: st.base, moved: false, id }; }
  function pointerMove(x, y, id, touch) {
    st.pointer.x = x; st.pointer.y = y;
    if (!drag || drag.id !== id) return false;
    const dx = x - drag.x, dy = y - drag.y;
    if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      if (st.mode === 'focus') { stepBack(); drag = null; return true; }
    }
    if (!drag.moved && touch && Math.abs(dy) > 8) { drag = null; return false; } // let the page scroll
    if (drag.moved && st.mode === 'walk') st.base = drag.base + dx * (touch ? 0.0042 : 0.0022);
    return drag.moved;
  }
  function pointerUp(x, y, id) {
    if (!drag || drag.id !== id) return;
    const wasDrag = drag.moved; drag = null;
    if (wasDrag) return;
    const s = pick(x, y);
    if (st.mode === 'walk' && s >= 0) focusSlot(s);
    else if (st.mode === 'focus') { if (s === st.focusSlot) open(s); else if (s >= 0) focusSlot(s); else stepBack(); }
  }
  function pointerLeave() { st.pointer.x = -1; onPill?.(false); }
  const isDragging = () => !!drag?.moved;

  /** Enter / the caption link: look closer, then open. */
  function activateCurrent() {
    if (st.mode === 'focus') { open(st.focusSlot); return; }
    if (st.mode !== 'walk') return;
    const f = nearestOutSlot(st.th);
    if (f) focusSlot(f.slot);
  }
  /** Coming back from the project page: stand in front of that project. */
  function returnTo(idx) {
    st.paused = false;
    const here = st.pose.th;
    const f = frames.filter((fr) => fr.side === 'out' && fr.idx === idx)
      .sort((p, q) => Math.abs(p.a - here) - Math.abs(q.a - here))[0];
    if (f) { setMode('walk'); focusSlot(f.slot); }
  }
  function slotRectFor(idx) {
    const f = frames[st.focusSlot]?.idx === idx ? frames[st.focusSlot] : frames.find((fr) => fr.side === 'out' && fr.idx === idx);
    return f ? projectSlot(f.slot) : null;
  }

  /* ---------- loop ---------- */
  let started = false, intro = null, raf = 0, last = performance.now(), disposed = false;
  function maybeStart() {
    if (started || !ready.art || !ready.fonts || disposed) return;
    started = true;
    if (!frames.length) buildFrames();
    const end = poseFor('walk', st.th);
    st.pose = { ...end, th: end.th + (reduce ? 0 : 0.16), r: end.r - (reduce ? 0 : 0.35) };
    intro = { t0: performance.now(), dur: reduce ? 0 : 1400, from: { ...st.pose }, to: end };
    onReady?.();
  }
  st.th = st.base = D(); st.pose = poseFor('walk', st.th);
  const readyTimer = setInterval(maybeStart, 120);
  document.fonts?.ready.then(() => { ready.fonts = true; maybeStart(); });
  const failsafe = setTimeout(() => { ready.art = ready.fonts = true; maybeStart(); }, 4000);
  if (!document.fonts) ready.fonts = true;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!started || !st.inView || st.paused) return;
    if (intro) {
      const t = intro.dur ? Math.min(1, (now - intro.t0) / intro.dur) : 1;
      st.pose = mixPose(intro.from, intro.to, expo(t));
      if (t >= 1) intro = null;
    } else if (st.mode === 'walk') {
      const k = reduce ? 1 : 1 - Math.exp(-dt / TAU_WALK);
      st.th += (target() - st.th) * k;
      st.pose = poseFor('walk', st.th);
      const f = nearestOutSlot(st.th); if (f) setCurrent(f.idx);
    } else if (st.mode === 'glide') {
      const g = st.glide, t = g.dur ? Math.min(1, (now - g.t0) / g.dur) : 1;
      st.pose = glidePose(g.from, g.to, t);
      if (t >= 1) { st.glide = null; g.then?.(); }
    }
    {
      const k = reduce ? 1 : 1 - Math.exp(-dt / 0.16);
      vo.cx += (voT.cx - vo.cx) * k; vo.cy += (voT.cy - vo.cy) * k; vo.z += (voT.z - vo.z) * k;
      const idle = Math.abs(vo.z - 1) < 1e-3 && Math.abs(vo.cx - width / 2) < 0.5 && Math.abs(vo.cy - height / 2) < 0.5;
      vo.on = !(idle && voT.z === 1);
      applyView();
    }
    applyPose(st.pose);
    const { x, y } = st.pointer;
    if (st.mode === 'focus') {
      if (portrait()) {
        const r = projectSlot(st.focusSlot);
        onPill?.(true, r.x + r.w / 2, r.y + r.h * 0.55);
      } else if (x >= 0) {
        const s = pick(x, y), on = s === st.focusSlot;
        onPill?.(on, x, y);
        canvas.style.cursor = s >= 0 ? 'pointer' : '';
      }
    } else if (st.mode === 'walk' && x >= 0 && !drag) {
      canvas.style.cursor = pick(x, y) >= 0 ? 'pointer' : '';
    }
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(tick);

  function resize(w, h) {
    width = Math.max(1, w); height = Math.max(1, h);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width / height < 1 ? 70 : 56;
    camera.updateProjectionMatrix();
    if (!vo.on) { vo.cx = width / 2; vo.cy = height / 2; resetView(); }
  }

  return {
    resize,
    step,
    stepBack,
    activateCurrent,
    returnTo,
    slotRectFor,
    pointerDown,
    pointerMove,
    pointerUp,
    pointerLeave,
    isDragging,
    get mode() { return st.mode; },
    /** 0..1 progress of the section through the viewport: a gentle walk as the page scrolls. */
    setScroll(p) {
      const s = -p * 0.9;
      if (st.mode !== 'walk') st.base += st.scroll - s; // hold still while looking at a frame
      st.scroll = s;
    },
    setInView(v) { st.inView = v; },
    setPaused(v) { st.paused = v; },
    /** Where the frame being looked at sits on screen (stage px), or null when walking. */
    focusRect() { return st.mode === 'focus' && st.focusSlot >= 0 ? projectSlot(st.focusSlot) : null; },
    /**
     * Frame the project being looked at together with a card beside it: zoom and slide the view so
     * frame + gap + card sit centred between `pad` margins. Returns where the frame and card end up
     * (stage px), or null when there is no room for a side card (the caller docks it below instead).
     */
    frameWithCard({ card, gap, pad, minCard = 260 }) {
      if (st.mode !== 'focus' || st.focusSlot < 0) return null;
      const was = camera.view?.enabled; camera.clearViewOffset(); camera.updateProjectionMatrix();
      const r = projectSlot(st.focusSlot);
      if (was) applyView();
      const avail = width - pad * 2;
      const cw = Math.min(card, avail - gap - r.w);
      if (cw < minCard) { resetView(); return null; }
      const z = Math.max(1, Math.min(1.9, (avail - gap - cw) / r.w, (height * 0.74) / r.h));
      const fw = r.w * z, fh = r.h * z;
      const left = pad + (avail - (fw + gap + cw)) / 2;
      const tx = left + fw / 2, ty = height / 2;
      const fx = r.x + r.w / 2, fy = r.y + r.h / 2;
      voT.z = z; voT.cx = fx + (width / 2 - tx) / z; voT.cy = fy + (height / 2 - ty) / z;
      return { frame: { x: left, y: ty - fh / 2, w: fw, h: fh }, card: { left: left + fw + gap, top: ty, width: cw } };
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf); clearTimeout(failsafe); clearInterval(readyTimer);
      disposables.forEach((d) => d.dispose?.());
      renderer.dispose();
    },
  };
}

