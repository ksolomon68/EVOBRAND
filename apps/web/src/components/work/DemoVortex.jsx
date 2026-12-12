import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import DemoExplorer from '@/components/work/DemoExplorer.jsx';
import { PALETTE } from '@/components/work/cardPalette.js';

/*
 * Live demos as a scroll-driven spiral (MotionSites "Racing Portfolio" layout,
 * in EVOBRAND colours). Scroll flies the next portal to the front; click one to
 * fly it into a panel with its details and the live-demo link.
 */

const HEADER = 80; // sticky site header height; the stage pins just below it
const FADE = 0.14; // share of the viewport the fadeIn variant spends fading in (matches .vx--home)
const LAYOUTS = ['band', 'full', 'side'];
const pad = (v) => String(v).padStart(2, '0');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isHost = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

/**
 * @param {object[]} demos
 * @param {string} [backdrop]       photo painted behind the spiral (dimmed)
 * @param {string} [backdropSmall]  lighter copy of it for phones
 * @param {number} [backdropZoom]  how far the photo is zoomed in (1 = cover)
 * @param {boolean} [minimal]       hide the counter, sector line and big title
 * @param {boolean} [fadeIn]        stay invisible until pinned, then fade in (for
 *                                  overlapping the end of the section above)
 * @param {string} [anchorId]       id of a jump target placed where the first card is in view
 * @param {string} [className]      extra class on the root
 */
export default function DemoVortex({ demos, backdrop, backdropSmall, backdropZoom, minimal = false, fadeIn = false, anchorId, className = '' }) {
  const N = demos.length;
  const cards = useRef(demos.map((d, i) => ({ ...d, ...PALETTE[i % PALETTE.length], layout: LAYOUTS[i % LAYOUTS.length] }))).current;

  const [fallback, setFallback] = useState(false);
  const [cur, setCur] = useState(0);
  const [openIdx, setOpenIdx] = useState(null);
  const [indexOpen, setIndexOpen] = useState(false);
  const [hovered, setHovered] = useState(-1);
  const [scrolled, setScrolled] = useState(false);

  const rootRef = useRef(null);
  const pinRef = useRef(null);
  const stageRef = useRef(null);
  const slotRef = useRef(null);
  const barRef = useRef(null);
  const followRef = useRef(null);
  const sceneRef = useRef(null);
  const artRef = useRef({ canvases: [], images: [], draw: null });
  const curRef = useRef(0);
  const hovRef = useRef(-1);
  const openRef = useRef(null);
  const indexRef = useRef(false);
  openRef.current = openIdx;
  indexRef.current = indexOpen;

  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- scroll geometry ---------- */
  // With fadeIn the first stretch of scroll (FADE of the viewport) only fades
  // the stage in; the cards start travelling after it.
  const lead = useCallback(() => (fadeIn ? window.innerHeight * FADE : 0), [fadeIn]);
  const geo = useCallback(() => {
    const r = rootRef.current.getBoundingClientRect();
    const l = lead();
    const span = Math.max(1, r.height - pinRef.current.clientHeight - l);
    return { r, span, l, top: window.scrollY + r.top - HEADER + l };
  }, [lead]);
  const progress = useCallback(() => {
    const { r, span, l } = geo();
    return clamp((HEADER - l - r.top) / span, 0, 1) * (N - 1);
  }, [geo, N]);
  const scrollToIdx = useCallback((i, behavior = 'smooth') => {
    const { span, top } = geo();
    window.scrollTo({ top: top + (clamp(i, 0, N - 1) / (N - 1)) * span, behavior: reduced ? 'auto' : behavior });
  }, [geo, N, reduced]);

  /* ---------- scene ---------- */
  useEffect(() => {
    if (!webglAvailable()) { setFallback(true); return undefined; }
    let cancelled = false;
    let scene = null;
    const vertical = () => !window.matchMedia('(max-width: 760px)').matches;
    import('@/components/work/demoVortexScene.js').then(({ DemoVortex: Vortex, drawCard }) => {
      if (cancelled || !stageRef.current) return;
      const canvases = cards.map((c) => drawCard(c, null));
      artRef.current = { canvases, images: [], draw: drawCard };
      try {
        scene = new Vortex(stageRef.current, {
          canvases,
          colors: cards.map((c) => c.color),
          reduced,
          onFrame: (d) => {
            const f = clamp(d / (N - 1), 0, 1);
            if (barRef.current) barRef.current.style.transform = vertical() ? `scaleY(${f})` : `scaleX(${f})`;
            const a = Math.round(clamp(d, 0, N - 1));
            if (a !== curRef.current) { curRef.current = a; setCur(a); }
          },
        });
      } catch {
        setFallback(true);
        return;
      }
      sceneRef.current = scene;
      scene.setSlot(slotRef.current);
      if (backdrop) {
        const bi = new Image();
        bi.decoding = 'async';
        bi.src = backdropSmall && window.matchMedia('(max-width: 760px)').matches ? backdropSmall : backdrop;
        bi.decode().then(() => { if (!cancelled) scene.setPlate(bi, backdropZoom); }).catch(() => {});
      }
      scene.setTarget(progress());
      const fonts = Promise.all([
        document.fonts?.load('500 64px Newsreader'),
        document.fonts?.load('700 64px "Glacial Indifference"'),
      ]).catch(() => {});
      cards.forEach((c, i) => {
        const im = new Image();
        im.decoding = 'async';
        im.src = c.image;
        Promise.all([im.decode().catch(() => {}), fonts]).then(() => {
          if (cancelled) return;
          artRef.current.images[i] = im;
          drawCard({ ...c, clean: openRef.current === i }, im, canvases[i]);
          scene.refresh(i);
        });
      });
    }).catch(() => { if (!cancelled) setFallback(true); });
    return () => {
      cancelled = true;
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [cards, N, progress, reduced, backdrop, backdropSmall, backdropZoom]);

  /* ---------- scroll: target + snap, and block scrolling while a panel is open ---------- */
  useEffect(() => {
    if (fallback) return undefined;
    let snapT = 0;
    const onScroll = () => {
      if (fadeIn && pinRef.current) {
        const a = clamp((HEADER - rootRef.current.getBoundingClientRect().top) / lead(), 0, 1);
        pinRef.current.style.opacity = a.toFixed(3);
        pinRef.current.style.pointerEvents = a > 0.5 ? 'auto' : 'none';
      }
      const v = progress();
      sceneRef.current?.setTarget(v);
      if (v > 0.05) setScrolled(true);
      clearTimeout(snapT);
      snapT = setTimeout(() => {
        if (openRef.current !== null || indexRef.current) return;
        const { r, l } = geo();
        const pinned = r.top <= HEADER - l + 1 && r.bottom >= HEADER + pinRef.current.clientHeight - 1;
        const p = progress();
        if (pinned && Math.abs(p - Math.round(p)) > 0.01) scrollToIdx(Math.round(p));
      }, 170);
    };
    const block = (e) => {
      if (openRef.current === null && !indexRef.current) return;
      if (!e.target.closest?.('.vx-panel, .vx-list')) e.preventDefault();
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('wheel', block, { passive: false });
    addEventListener('touchmove', block, { passive: false });
    onScroll();
    return () => {
      clearTimeout(snapT);
      removeEventListener('scroll', onScroll);
      removeEventListener('wheel', block);
      removeEventListener('touchmove', block);
    };
  }, [fallback, fadeIn, geo, lead, progress, scrollToIdx]);

  /* ---------- follow pill ---------- */
  useEffect(() => {
    if (fallback) return undefined;
    const fp = { x: 0, y: 0, tx: 0, ty: 0 };
    let raf = 0;
    const move = (e) => { fp.tx = e.clientX; fp.ty = e.clientY; };
    const loop = () => {
      fp.x += (fp.tx - fp.x) * 0.22; fp.y += (fp.ty - fp.y) * 0.22;
      if (followRef.current) followRef.current.style.transform = `translate3d(${fp.x}px, ${fp.y}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    addEventListener('pointermove', move, { passive: true });
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', move); };
  }, [fallback]);

  /* ---------- case panel ---------- */
  const setHover = (i) => {
    if (i === hovRef.current) return;
    hovRef.current = i;
    sceneRef.current?.setHover(i);
    setHovered(i);
  };
  // An open card shows only its framed screenshot; the big title comes back once it has flown home.
  const paint = useCallback((i, clean) => {
    const a = artRef.current, im = a.images[i];
    if (i == null || !a.draw || !im) return;
    a.draw({ ...cards[i], clean }, im, a.canvases[i]);
    sceneRef.current?.refresh(i);
  }, [cards]);
  const openCase = (i) => {
    const prev = openRef.current;
    if (prev !== null && prev !== i) paint(prev, false);
    paint(i, true);
    setIndexOpen(false);
    setHover(-1);
    sceneRef.current?.open(i);
    scrollToIdx(i, 'instant');
    setOpenIdx(i);
  };
  const closeCase = useCallback(() => {
    const i = openRef.current;
    if (i !== null) setTimeout(() => { if (openRef.current !== i) paint(i, false); }, reduced ? 0 : 900);
    sceneRef.current?.open(null);
    setOpenIdx(null);
    stageRef.current?.focus({ preventScroll: true });
  }, [paint, reduced]);
  const step = (dir) => {
    if (openRef.current !== null) openCase((openRef.current + dir + N) % N);
    else scrollToIdx(clamp(curRef.current + dir, 0, N - 1));
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (openRef.current !== null) closeCase();
      setIndexOpen(false);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [closeCase]);

  /* ---------- pointer on the stage ---------- */
  const drag = useRef({ id: -1, x: 0, y: 0, moved: false });
  const onPinMove = (e) => {
    const r = pinRef.current.getBoundingClientRect();
    sceneRef.current?.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const onDown = (e) => {
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    if (e.pointerType === 'mouse') stageRef.current.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    const g = drag.current;
    if (g.id === e.pointerId && e.buttons && e.pointerType === 'mouse') {
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) > 5) g.moved = true;
      if (g.moved) { window.scrollBy(0, -(dy * 2.2 + dx * 1.4)); g.x = e.clientX; g.y = e.clientY; }
      return;
    }
    if (e.pointerType !== 'mouse' || openRef.current !== null) return;
    setHover(sceneRef.current ? sceneRef.current.pick(e.clientX, e.clientY) : -1);
  };
  const onUp = (e) => {
    const g = drag.current;
    if (g.id !== e.pointerId) return;
    g.id = -1;
    if (g.moved || !sceneRef.current) return;
    const i = sceneRef.current.pick(e.clientX, e.clientY);
    if (i >= 0) openCase(i);
  };
  const onLeave = () => { setHover(-1); sceneRef.current?.setPointer(0, 0); };
  const onStageKey = (e) => {
    const k = e.key;
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(k)) step(1);
    else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(k)) step(-1);
    else if (k === 'Home') scrollToIdx(0);
    else if (k === 'End') scrollToIdx(N - 1);
    else if (k === 'Enter' || k === ' ') openCase(curRef.current);
    else return;
    e.preventDefault();
  };
  const onCaseKey = (e) => {
    if (['ArrowRight', 'ArrowDown'].includes(e.key)) step(1);
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) step(-1);
    else return;
    e.preventDefault();
  };

  if (fallback) {
    return (
      <div className="evo-container" id={anchorId}>
        <DemoExplorer demos={demos} />
      </div>
    );
  }

  const open = openIdx !== null ? cards[openIdx] : null;
  const hov = hovered >= 0 ? cards[hovered] : null;
  const stackClass = (k) => `vx-cap-item${k === cur ? ' is-cur' : k < cur ? ' is-past' : ''}`;

  return (
    <div
      ref={rootRef}
      className={`vx${minimal ? ' vx--minimal' : ''}${openIdx !== null ? ' is-case' : ''}${indexOpen ? ' is-index' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--n': N, ...(backdrop ? { '--vx-plate': `url(${backdrop})` } : null) }}
    >
      {anchorId && <span id={anchorId} className="vx-anchor" aria-hidden="true" />}
      <div ref={pinRef} className="vx-pin" onPointerMove={onPinMove}>
        <div
          ref={stageRef}
          className={`vx-stage${hovered >= 0 ? ' is-hover' : ''}`}
          tabIndex={0}
          role="group"
          aria-roledescription="carousel"
          aria-label={`${N} live demos. Scroll or use the arrow keys to move through them, Enter to open the one in front.`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onLeave}
          onKeyDown={onStageKey}
        />

        <header className="vx-top">
          <div>
            <p className="vx-mark">Live demos</p>
            <p className="vx-tag">{N} working portals you can open today</p>
          </div>
          <nav className="vx-nav" aria-label="Demos">
            <button
              type="button"
              className="vx-pillbtn"
              aria-expanded={indexOpen}
              aria-controls="vx-index"
              onClick={() => setIndexOpen((v) => !v)}
            >
              Index<sup>{N}</sup>
            </button>
            <Link to="/free-demo-portal" className="vx-pillbtn" data-cta="work-demos-request">Request yours</Link>
          </nav>
        </header>

        <div className="vx-cap">
          {!minimal && (
            <>
            <p className="vx-count">
              <span className="vx-roll" aria-hidden="true">
                <span style={{ transform: `translateY(${-cur * 1.3}em)` }}>
                  {cards.map((_, i) => <span key={i}>{pad(i + 1)}</span>)}
                </span>
              </span>
              <span aria-hidden="true">/ {pad(N)}</span>
            </p>
            <div className="vx-stack vx-stack--line" aria-hidden="true">
              {cards.map((c, k) => (
                <div key={c.id} className={stackClass(k)}><p className="vx-cap-line">{c.subtitle} · {c.industry}</p></div>
              ))}
            </div>
            </>
          )}
          <p className={`vx-hint${scrolled ? ' is-gone' : ''}`} aria-hidden="true">Scroll to travel · click a portal to open it</p>
          {!minimal && (
            <div className="vx-stack vx-stack--title" aria-hidden="true">
              {cards.map((c, k) => (
                <div key={c.id} className={stackClass(k)}>
                  <p className="vx-cap-brand"><i style={{ background: c.dot }} />{c.title}</p>
                </div>
              ))}
            </div>
          )}
          <p className="sr-only" aria-live="polite">Demo {cur + 1} of {N}: {cards[cur].title}, {cards[cur].subtitle}</p>
        </div>

        <div className="vx-meter">
          <ol className="vx-ticks">
            {cards.map((c, i) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="vx-tick"
                  style={{ '--c': c.dot }}
                  aria-label={`${c.title}, ${c.subtitle}`}
                  aria-current={i === cur ? 'true' : undefined}
                  onClick={() => scrollToIdx(i)}
                >
                  <span className="vx-tick-tip">{c.title}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="vx-bar" aria-hidden="true"><span ref={barRef} /></div>
        </div>

        <div
          className={`vx-case${open ? ' is-open' : ''}`}
          role="dialog"
          aria-modal="false"
          aria-labelledby="vx-case-title"
          aria-hidden={!open}
          inert={open ? undefined : ''}
          onClick={(e) => { if (e.target === e.currentTarget) closeCase(); }}
          onKeyDown={onCaseKey}
        >
          <div ref={slotRef} className="vx-slot" aria-hidden="true" />
          {open && (
            <div key={openIdx} className="vx-panel" style={{ '--c': open.dot }}>
              <p className="vx-k" style={{ '--i': 0 }}><i /> Demo {pad(openIdx + 1)} / {pad(N)} · {open.industry}</p>
              <h3 id="vx-case-title" className="vx-h" style={{ '--i': 1 }}>{open.title}</h3>
              <p className="vx-t" style={{ '--i': 2 }}>{open.subtitle}</p>
              <p className="vx-p" style={{ '--i': 3 }}>{open.description}</p>
              {open.highlights?.length > 0 && (
                <ul className="vx-chips" style={{ '--i': 4 }} aria-label="What it does">
                  {open.highlights.map((h) => <li key={h}>{h}</li>)}
                </ul>
              )}
              <dl className="vx-dl" style={{ '--i': 5 }}>
                <div><dt>Industry</dt><dd>{open.industry}</dd></div>
                <div><dt>Address</dt><dd>{isHost(open.link)}</dd></div>
              </dl>
              <div className="vx-acts" style={{ '--i': 6 }}>
                <a className="vx-cta" href={open.link} target="_blank" rel="noopener noreferrer">
                  Open live demo <ArrowUpRight size={16} aria-hidden="true" />
                  <span className="sr-only"> (opens in new tab)</span>
                </a>
                <div className="vx-pager">
                  <button type="button" className="vx-round" aria-label="Previous demo" onClick={() => step(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
                  <button type="button" className="vx-round" aria-label="Next demo" onClick={() => step(1)}><ChevronRight size={18} aria-hidden="true" /></button>
                </div>
              </div>
              <p className="vx-more" style={{ '--i': 7 }}>
                Want one for your organization? <Link to="/free-demo-portal">Request a custom demo</Link>
              </p>
            </div>
          )}
          <button type="button" className="vx-round vx-close" aria-label="Close demo" onClick={closeCase}><X size={18} aria-hidden="true" /></button>
        </div>

        <div id="vx-index" className={`vx-index${indexOpen ? ' is-open' : ''}`} inert={indexOpen ? undefined : ''} aria-hidden={!indexOpen}>
          <ol className="vx-list">
            {cards.map((c, i) => (
              <li key={c.id} style={{ '--i': i }}>
                <button
                  type="button"
                  className={i === cur ? 'is-cur' : undefined}
                  onClick={() => openCase(i)}
                  onPointerOver={() => scrollToIdx(i)}
                  onFocus={() => scrollToIdx(i)}
                >
                  <span className="vx-list-n">{pad(i + 1)}</span>
                  <i style={{ background: c.dot }} />
                  <span className="vx-list-b">{c.title}</span>
                  <span className="vx-list-t">{c.subtitle}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div ref={followRef} className="vx-follow" aria-hidden="true">
        <span className={`vx-follow-pill${hov && openIdx === null ? ' is-on' : ''}`}>
          <i style={{ background: hov?.dot }} />{hov?.title}<em>Open</em>
        </span>
      </div>
    </div>
  );
}
