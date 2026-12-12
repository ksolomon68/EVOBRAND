import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from 'lucide-react';
import LaunchGallery from '@/components/work/LaunchGallery.jsx';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

const pad = (n) => String(n).padStart(2, '0');
const shortTitle = (t) => t.split(/\s[—–-]\s/)[0];
const CARD_W = 360; // info card width beside a frame (px)

/**
 * Recent launches as a walk-through gallery (MotionSites "Print Gallery" template):
 * a curved passage with the sites framed on both walls. Drag to walk, click a
 * frame to look closer, click again to open the project. "List" switches to the
 * filterable grid. Looking closer keeps you in the hallway: an info card sits
 * beside the frame, and clicking the frame opens the live site.
 */
export default function PrintGallery({ items, onInspect }) {
  const reduce = useReducedMotion();
  const [canGL, setCanGL] = useState(true);
  const [view, setView] = useState('gallery');
  const [mode, setMode] = useState('walk');
  const [current, setCurrent] = useState(0);
  const [ready, setReady] = useState(false);
  const [place, setPlace] = useState(null);

  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const pillRef = useRef(null);
  const engineRef = useRef(null);
  const infoRef = useRef(null);

  useEffect(() => { setCanGL(webglAvailable()); }, []);

  // Engine lifecycle
  useEffect(() => {
    if (!canGL || view !== 'gallery') return undefined;
    const canvas = canvasRef.current, stage = stageRef.current;
    if (!canvas || !stage) return undefined;
    let engine;
    let cancelled = false;
    let cleanup = () => {};
    // three.js is heavy: fetch it only when the gallery is shown.
    import('@/components/work/printGalleryScene.js').then(({ createPrintGallery }) => {
      if (cancelled) return;
      try {
        engine = createPrintGallery({
          canvas,
          items,
          reduce: !!reduce,
          onCurrent: setCurrent,
          onMode: setMode,
          onReady: () => setReady(true),
          onOpen: (i) => { const u = items[i]?.link; if (u) window.open(u, '_blank', 'noopener'); },
          onPill: (on, x, y) => {
            const p = pillRef.current; if (!p) return;
            p.classList.toggle('is-on', !!on);
            if (on) p.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
          },
        });
      } catch {
        setCanGL(false);
        return;
      }
      engineRef.current = engine;

      const ro = new ResizeObserver(([e]) => engine.resize(e.contentRect.width, e.contentRect.height));
      ro.observe(stage);
      const io = new IntersectionObserver(([e]) => engine.setInView(e.isIntersecting), { rootMargin: '100px' });
      io.observe(stage);
      const onScroll = () => {
        const r = stage.getBoundingClientRect();
        const p = (innerHeight - r.top) / (innerHeight + r.height);
        engine.setScroll(Math.min(1, Math.max(0, p)));
      };
      onScroll();
      addEventListener('scroll', onScroll, { passive: true });

      cleanup = () => {
        removeEventListener('scroll', onScroll);
        ro.disconnect(); io.disconnect();
        engine.dispose();
        engineRef.current = null;
      };
    }).catch(() => { if (!cancelled) setCanGL(false); });

    return () => {
      cancelled = true;
      cleanup();
      setReady(false);
    };
    // openProject is stable for the life of the engine
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canGL, view, items, reduce]);

  /* ---------- info card beside the frame being looked at ---------- */
  const placeCard = useCallback(() => {
    const r = engineRef.current?.focusRect(), stage = stageRef.current;
    if (!r || !stage) { setPlace(null); return; }
    const W = stage.clientWidth, H = stage.clientHeight, g = 20;
    const room = W - (r.x + r.w) - g * 2;
    if (room >= 260) {
      const w = Math.min(CARD_W, room);
      setPlace({ side: true, left: r.x + r.w + g + Math.max(0, (room - w) / 2) * 0.25, top: Math.max(g, Math.min(r.y + r.h / 2, H - g)), width: w });
    } else {
      setPlace({ side: false, top: Math.min(r.y + r.h + 12, H - 120) });
    }
  }, []);
  useEffect(() => {
    if (mode !== 'focus') { setPlace(null); return undefined; }
    placeCard();
    const ro = new ResizeObserver(() => requestAnimationFrame(placeCard));
    if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [mode, current, placeCard]);

  /* ---------- input ---------- */
  const local = (e) => {
    const r = stageRef.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('button, a, .pg-info')) return;
    const [x, y] = local(e);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    engineRef.current?.pointerDown(x, y, e.pointerId);
  };
  const onPointerMove = (e) => {
    const [x, y] = local(e);
    const dragging = engineRef.current?.pointerMove(x, y, e.pointerId, e.pointerType !== 'mouse');
    stageRef.current?.classList.toggle('is-dragging', !!dragging);
  };
  const onPointerUp = (e) => {
    const [x, y] = local(e);
    stageRef.current?.classList.remove('is-dragging');
    engineRef.current?.pointerUp(x, y, e.pointerId);
  };
  const onKeyDown = (e) => {
    const eng = engineRef.current;
    if (e.key === 'Escape') {
      if (eng?.mode === 'focus') { e.preventDefault(); eng.stepBack(); }
      return;
    }
    if (!eng || e.target !== stageRef.current) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); eng.step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); eng.step(-1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); eng.activateCurrent(); }
  };

  const item = items[current] || items[0];
  const looking = mode === 'focus' && place;
  const showList = !canGL || view === 'list';

  return (
    <div className="pg">
      <div className="evo-container pg-bar">
        <p className="pg-bar__count">{pad(items.length)} launches · walk the gallery or browse the list</p>
        {canGL && (
          <div className="pg-toggle" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'gallery'} onClick={() => setView('gallery')}>GALLERY</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>LIST</button>
          </div>
        )}
      </div>

      {showList ? (
        <div className="evo-container">
          <LaunchGallery items={items} onInspect={onInspect} />
        </div>
      ) : (
        <div
          ref={stageRef}
          className={`pg-stage${ready ? ' is-ready' : ''}${looking ? ' is-looking' : ''}`}
          tabIndex={0}
          role="region"
          aria-roledescription="3D gallery"
          aria-label="Recent launches gallery. Use the left and right arrow keys to walk, Enter to look closer and open a project."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => engineRef.current?.pointerLeave()}
          onKeyDown={onKeyDown}
        >
          <canvas ref={canvasRef} className="pg-gl" aria-hidden="true" />
          <div className="pg-veil" aria-hidden="true" />

          <div className="pg-gui">
            <div className="pg-arrows">
              <button type="button" className="pg-rbtn" onClick={() => engineRef.current?.step(-1)} aria-label="Previous project"><ArrowLeft aria-hidden="true" /></button>
              <button type="button" className="pg-rbtn" onClick={() => engineRef.current?.step(1)} aria-label="Next project"><ArrowRight aria-hidden="true" /></button>
            </div>
            <p className="pg-hint" aria-hidden="true">
              <span className="pg-mask"><span>{mode === 'focus' ? 'Click the site to visit it' : 'Drag or swipe to walk round'}</span></span>
              <span className="pg-mask"><span>{mode === 'focus' ? 'Esc or click away to step back' : 'Click a site to look closer'}</span></span>
            </p>
            <div className="pg-cap">
              <p className="pg-kicker"><span className="pg-mask"><span>{mode === 'focus' ? 'YOU ARE LOOKING AT' : 'YOU ARE WALKING PAST'} · {pad(current + 1)} / {pad(items.length)}</span></span></p>
              <div className="pg-headrow">
                <p className="pg-headline" aria-live="polite"><span className="pg-mask"><span key={current}>{shortTitle(item.title)}</span></span></p>
                <button type="button" className="pg-enter" onClick={() => engineRef.current?.activateCurrent()}>
                  <span className="pg-mask"><span>{mode === 'focus' ? 'VISIT THE SITE →' : 'LOOK CLOSER →'}</span></span>
                </button>
              </div>
            </div>
          </div>
          <div ref={pillRef} className="pg-pill" aria-hidden="true">VISIT THE SITE</div>

          {/* Screen readers and no-pointer users get the same projects as plain links. */}
          <ul className="sr-only">
            {items.map((it) => (
              <li key={it.id}>{it.link ? <a href={it.link} target="_blank" rel="noopener noreferrer">{it.title} (opens in new tab)</a> : it.title}</li>
            ))}
          </ul>

          {looking && (
            <aside
              ref={infoRef}
              key={current}
              className={`pg-info${place.side ? ' is-side' : ' is-below'}`}
              style={place.side ? { left: place.left, top: place.top, width: place.width } : { top: place.top }}
              aria-label={item.title}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              <p className="pg-info__k" style={{ '--i': 0 }}><i /> {pad(current + 1)} / {pad(items.length)} · {item.industry}</p>
              <h3 className="pg-info__h" style={{ '--i': 1 }}>{item.title}</h3>
              {item.subtitle && <p className="pg-info__t" style={{ '--i': 2 }}>{item.subtitle}</p>}
              <p className="pg-info__p" style={{ '--i': 3 }}>{item.description}</p>
              {item.highlights?.length > 0 && (
                <ul className="pg-info__chips" style={{ '--i': 4 }} aria-label="Highlights">
                  {item.highlights.slice(0, 3).map((h) => <li key={h}>{h}</li>)}
                </ul>
              )}
              <div className="pg-info__acts" style={{ '--i': 5 }}>
                {item.link && (
                  <a className="pg-info__cta" href={item.link} target="_blank" rel="noopener noreferrer">
                    Visit the live site <ArrowUpRight size={16} aria-hidden="true" /><span className="sr-only"> (opens in new tab)</span>
                  </a>
                )}
                <Link className="pg-info__more" to="/book-consultation" data-cta="work-gallery-start">Start one like it</Link>
              </div>
              <button type="button" className="pg-info__x" aria-label="Step back" onClick={() => engineRef.current?.stepBack()}><X size={16} aria-hidden="true" /></button>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
