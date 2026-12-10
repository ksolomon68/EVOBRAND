import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ExternalLink, X } from 'lucide-react';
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

/**
 * Recent launches as a walk-through gallery (MotionSites "Print Gallery" template):
 * a curved passage with the sites framed on both walls. Drag to walk, click a
 * frame to look closer, click again to open the project. "List" switches to the
 * filterable grid.
 */
export default function PrintGallery({ items, onInspect }) {
  const reduce = useReducedMotion();
  const [canGL, setCanGL] = useState(true);
  const [view, setView] = useState('gallery');
  const [mode, setMode] = useState('walk');
  const [current, setCurrent] = useState(0);
  const [openIdx, setOpenIdx] = useState(null);
  const [ready, setReady] = useState(false);
  const [detailsOn, setDetailsOn] = useState(false);

  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const pillRef = useRef(null);
  const engineRef = useRef(null);
  const pageRef = useRef(null);
  const pimgRef = useRef(null);
  const backRef = useRef(null);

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
          onOpen: (i, rect) => openProject(i, rect),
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

  /* ---------- project page ---------- */
  const flyFrom = useCallback((rect, i) => {
    const stage = stageRef.current, img = pimgRef.current;
    if (!stage || !img || !rect || reduce) return;
    const s = stage.getBoundingClientRect(), to = img.getBoundingClientRect();
    if (!to.width) return;
    const fl = document.createElement('img');
    fl.src = items[i].image; fl.alt = '';
    fl.className = 'pg-flyer';
    Object.assign(fl.style, { width: `${to.width}px`, height: `${to.height}px` });
    document.body.appendChild(fl);
    img.style.visibility = 'hidden';
    const a = fl.animate([
      { transform: `translate(${s.left + rect.x}px, ${s.top + rect.y}px) scale(${rect.w / to.width}, ${rect.h / to.height})` },
      { transform: `translate(${to.left}px, ${to.top}px) scale(1, 1)` },
    ], { duration: 420, easing: 'cubic-bezier(.25,.75,.25,1)', fill: 'forwards' });
    a.onfinish = () => { img.style.visibility = ''; fl.remove(); };
  }, [items, reduce]);

  function openProject(i, rect) {
    setOpenIdx(i);
    setDetailsOn(false);
    engineRef.current?.setPaused(true);
    requestAnimationFrame(() => {
      if (pageRef.current) pageRef.current.scrollTop = 0;
      flyFrom(rect, i);
      backRef.current?.focus({ preventScroll: true });
      setTimeout(() => setDetailsOn(true), reduce ? 0 : 450);
    });
  }

  const closeProject = useCallback(() => {
    if (openIdx == null) return;
    const i = openIdx;
    setOpenIdx(null);
    engineRef.current?.returnTo(i);
    stageRef.current?.focus({ preventScroll: true });
  }, [openIdx]);

  const switchProject = (i) => {
    setOpenIdx(i);
    setDetailsOn(false);
    requestAnimationFrame(() => {
      pageRef.current?.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      setTimeout(() => setDetailsOn(true), reduce ? 0 : 250);
    });
  };

  /* ---------- input ---------- */
  const local = (e) => {
    const r = stageRef.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const onPointerDown = (e) => {
    if (e.button !== 0 || openIdx != null || e.target.closest('button, a')) return;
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
      if (openIdx != null) { e.preventDefault(); closeProject(); return; }
      if (eng?.mode === 'focus') { e.preventDefault(); eng.stepBack(); }
      return;
    }
    if (openIdx != null || !eng || e.target !== stageRef.current) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); eng.step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); eng.step(-1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); eng.activateCurrent(); }
  };

  const item = items[current] || items[0];
  const open = openIdx != null ? items[openIdx] : null;
  const showList = !canGL || view === 'list';

  return (
    <div className="pg">
      <div className="evo-container pg-bar">
        <p className="pg-bar__count">{pad(items.length)} launches · walk the gallery or browse the list</p>
        {canGL && (
          <div className="pg-toggle" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'gallery'} onClick={() => setView('gallery')}>GALLERY</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => { setOpenIdx(null); setView('list'); }}>LIST</button>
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
          className={`pg-stage${ready ? ' is-ready' : ''}${open ? ' is-paged' : ''}`}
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
              <span className="pg-mask"><span>{mode === 'focus' ? 'Click the site to open it' : 'Drag or swipe to walk round'}</span></span>
              <span className="pg-mask"><span>{mode === 'focus' ? 'Esc or click away to step back' : 'Click a site to look closer'}</span></span>
            </p>
            <div className="pg-cap">
              <p className="pg-kicker"><span className="pg-mask"><span>{mode === 'focus' ? 'YOU ARE LOOKING AT' : 'YOU ARE WALKING PAST'} · {pad(current + 1)} / {pad(items.length)}</span></span></p>
              <div className="pg-headrow">
                <p className="pg-headline" aria-live="polite"><span className="pg-mask"><span key={current}>{shortTitle(item.title)}</span></span></p>
                <button type="button" className="pg-enter" onClick={() => engineRef.current?.activateCurrent()}>
                  <span className="pg-mask"><span>{mode === 'focus' ? 'OPEN THE PROJECT →' : 'LOOK CLOSER →'}</span></span>
                </button>
              </div>
            </div>
          </div>
          <div ref={pillRef} className="pg-pill" aria-hidden="true">OPEN THE PROJECT</div>

          {/* Screen readers and no-pointer users get the same projects as plain links. */}
          <ul className="sr-only">
            {items.map((it) => (
              <li key={it.id}>{it.link ? <a href={it.link} target="_blank" rel="noopener noreferrer">{it.title} (opens in new tab)</a> : it.title}</li>
            ))}
          </ul>

          <section
            ref={pageRef}
            className={`pg-page${open ? ' is-on' : ''}`}
            aria-label={open ? open.title : undefined}
            aria-hidden={!open}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            {open && (
              <>
                <div className="pg-page__grid">
                  <div className="pg-page__left">
                    <button ref={backRef} type="button" className="pg-back" onClick={closeProject}>
                      <ArrowLeft size={16} aria-hidden="true" /> Back to the gallery
                    </button>
                    <div className="pg-page__media">
                      <img
                        ref={pimgRef}
                        src={open.image}
                        className={open.fit === 'contain' ? 'is-contain' : undefined}
                        alt={`${open.title} website`}
                        decoding="async"
                      />
                    </div>
                    <p className={`pg-page__meta${detailsOn ? ' is-on' : ''}`}>
                      <span>{pad(openIdx + 1)} / {pad(items.length)}</span>
                      <span>{open.category}</span>
                    </p>
                  </div>
                  <div className={`pg-page__right${detailsOn ? ' is-on' : ''}`}>
                    <p className="pg-page__industry">{open.industry}</p>
                    <h3 className="pg-page__title">{open.title}</h3>
                    <p className="pg-page__desc">{open.description}</p>
                    {open.highlights?.length > 0 && (
                      <div className="pg-page__grp">
                        <p className="pg-page__label">Highlights</p>
                        <ul className="pg-chips">
                          {open.highlights.map((h) => <li key={h}>{h}</li>)}
                        </ul>
                      </div>
                    )}
                    <div className="pg-page__buy">
                      {open.link && (
                        <a className="pg-visit" href={open.link} target="_blank" rel="noopener noreferrer">
                          VISIT THE LIVE SITE <ExternalLink size={16} aria-hidden="true" /><span className="sr-only"> (opens in new tab)</span>
                        </a>
                      )}
                      <Link className="pg-start" to="/book-consultation" data-cta="work-gallery-start">START A PROJECT LIKE THIS</Link>
                    </div>
                  </div>
                </div>
                <div className={`pg-coll${detailsOn ? ' is-on' : ''}`}>
                  <h4>MORE LAUNCHES</h4>
                  <div className="pg-cards">
                    {[1, 2, 3, 4].map((k) => {
                      const j = (openIdx + k) % items.length, it = items[j];
                      return (
                        <button key={it.id} type="button" className="pg-card" onClick={() => switchProject(j)}>
                          <i><img src={it.image} className={it.fit === 'contain' ? 'is-contain' : undefined} alt="" loading="lazy" decoding="async" /></i>
                          <b>{shortTitle(it.title)}</b>
                          <small>{it.industry}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button type="button" className="pg-close" onClick={closeProject} aria-label="Close project"><X aria-hidden="true" /></button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
