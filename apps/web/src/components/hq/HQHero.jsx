import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLoadedMotion, prefersReducedMotion } from '@/lib/motion.js';
import './hq.css';

// EVOBRAND HQ: the home page's scroll-through hero. Four stops (campus, lobby,
// operations floor, meeting room). Scrolling pushes the camera from one to the
// next; the pointer moves it through each room's depth.

const HEADER = 80;

const LINKS = {
  services: '/services',
  govcon: 'https://evogovcon.com/',
  alliance: 'https://alliance.evobrand.net/',
  core: 'https://evobrand.net/evocore/',
  ai: 'https://evobrandai.com/',
  pivotal: 'https://pivotalvoice.org/',
  vibehyr: 'https://vibehyr.com/',
};

// The four pillars of EVOBRAND ONE (opened from the operations floor).
const PLATFORMS = [
  {
    pillar: 'Connect',
    name: 'EVOALLIANCE',
    description: 'Connect businesses, strengthen member relationships and build more active professional communities.',
    features: ['Member and relationship management', 'Business networking', 'Community engagement'],
    link: LINKS.alliance,
  },
  {
    pillar: 'Compete',
    name: 'EVOGOVCON',
    description: 'Bring contractors, subcontractors and opportunities together in a government contracting ecosystem.',
    features: ['Opportunity discovery', 'Contractor connections', 'Teaming and collaboration'],
    link: LINKS.govcon,
  },
  {
    pillar: 'Evolve',
    name: 'EVOBRAND AI',
    description: 'Move beyond AI awareness toward practical implementation, executive education and intelligent workflows.',
    features: ['AI implementation labs', 'Executive education', 'Automation strategy'],
    link: LINKS.ai,
  },
  {
    pillar: 'Execute',
    name: 'EVOCORE',
    description: 'Architect intelligent operational cores with websites, custom software and automation built around real business needs.',
    features: ['Custom software and web development', 'AI-powered automation', 'Digital transformation and accessibility'],
    link: LINKS.core,
  },
];

// Project exhibits (opened from the lobby).
const PROJECTS = [
  ['EVOALLIANCE', 'Member engagement', 'An intelligent business network connecting entrepreneurs, executives and partners through capability matching.', LINKS.alliance],
  ['EVOGOVCON', 'Contracting intelligence', 'Connecting primes, subcontractors and workers through a government contracting platform.', LINKS.govcon],
  ['EVOCORE', 'Intelligent operations', 'An operational core concept for integrating business workflows and digital tools.', LINKS.core],
  ['EVOBRAND AI', 'AI implementation', 'Practical AI education, implementation labs and intelligent workflow transformation.', LINKS.ai],
  ['Vibe Hyr', 'Connected experiences', 'A platform designed for personal, educator and business experiences.', LINKS.vibehyr],
  ['Pivotal Voice', 'Civic media', 'A civic media platform focused on community conversations.', LINKS.pivotal],
];
const ASPECT = 16 / 9;

export const STOPS = [
  {
    id: 'campus',
    src: '/hq/1-campus.webp',
    srcSmall: '/hq/1-campus-sm.webp',
    depth: '/hq/1-campus-depth-v2.png',
    aspect: ASPECT,
    focus: [0.5, 0.42],
    headline: 'Find your way.',
    card: {
      label: 'Every level',
      title: 'Choose where to go',
      big: 'HQ',
      dot: 'Websites, apps and AI under one roof',
      line: 'Intelligent solutions for real business problems',
      facts: [
        ['Build', 'Web & apps'],
        ['Evolve', 'Practical AI'],
        ['Start', 'Free consult'],
      ],
      cta: 'Step inside',
    },
  },
  {
    id: 'lobby',
    src: '/hq/2-lobby.webp',
    srcSmall: '/hq/2-lobby-sm.webp',
    depth: '/hq/2-lobby-depth-v2.png',
    aspect: ASPECT,
    focus: [0.5, 0.4],
    headline: 'Walk with us.',
    card: {
      label: 'The lobby',
      title: 'Where every project begins',
      big: '01',
      dot: 'We listen before we build',
      line: 'Quiet precision',
      facts: [
        ['Listen', 'Your goals'],
        ['Plan', 'The roadmap'],
        ['Build', 'The product'],
      ],
      cta: 'Walk to the operations floor',
      panel: { id: 'projects', label: 'See the work' },
    },
  },
  {
    id: 'floor',
    src: '/hq/3-floor.webp',
    srcSmall: '/hq/3-floor-sm.webp',
    depth: '/hq/3-floor-depth-v2.png',
    aspect: ASPECT,
    focus: [0.5, 0.42],
    headline: 'Watch it run.',
    card: {
      label: 'Operations floor',
      title: 'Our platforms, running live',
      big: '02',
      dot: 'Built and run by EVOBRAND',
      line: 'Lit from within',
      facts: [
        ['Connect', 'EVOALLIANCE'],
        ['Compete', 'EVOGOVCON'],
        ['Evolve', 'EVOBRAND AI'],
      ],
      cta: 'Step into the meeting room',
      panel: { id: 'platforms', label: 'Explore the platforms' },
    },
    // Hotspots on the floor's screens, one per pillar (index into PLATFORMS).
    // Points are inside the image (0 to 1); `d` is the depth there, so a pin
    // moves with the parallax. Narrower views see less of the room, and on
    // mid widths the card covers the right-hand desks (`mid` overrides `wide`).
    pins: [
      { pillar: 0, wide: [0.195, 0.225, 0.11], narrow: [0.47, 0.44, 0.05] },
      { pillar: 1, wide: [0.22, 0.565, 0.45], narrow: [0.405, 0.511, 0.24] },
      { pillar: 2, wide: [0.42, 0.52, 0.25], narrow: [0.443, 0.522, 0.27] },
      { pillar: 3, wide: [0.62, 0.475, 0.16], mid: [0.47, 0.44, 0.05], narrow: [0.58, 0.47, 0.12] },
    ],
  },
  {
    id: 'meeting',
    src: '/hq/4-meeting-v2.webp',
    srcSmall: '/hq/4-meeting-sm-v2.webp',
    depth: '/hq/4-meeting-depth-v2.png',
    aspect: ASPECT,
    focus: [0.62, 0.5],
    headline: 'Meet us.',
    card: {
      label: 'The meeting room',
      title: "Let's talk about your project",
      big: '03',
      dot: 'Free strategy consultation',
      line: 'Bring your challenge. We’ll help you architect an intelligent solution.',
      creds: 'EVOBRAND CONCEPTS, LLC · MBE / SBE / WBE · SAM.gov registered',
      facts: [
        ['Web', 'Sites & apps'],
        ['AI', 'Workflows'],
        ['Access', 'WCAG 2.1 AA'],
      ],
      cta: 'Book a consultation',
      to: '/book-consultation',
    },
  },
];

const N = STOPS.length;
// Scroll layout in screens: a short hold at each stop, a longer move between.
const HOLD = 0.35;
// Films between stops; each starts on one still and ends on the next. The
// 10-second campus fly-in gets more scroll than the 4-second walks.
const FILMS = ['/hq/film-1.mp4', '/hq/film-2.mp4', '/hq/film-3-v2.mp4'];
const MOVE = [1.5, 0.85, 0.85];
// How much of each move the film takes to dissolve into the next still.
const FADE_OUT = [0.05, 0.05, 0.05];
const ZOOM = 1.06; // scene and films share this framing
const RANGE = HOLD * N + MOVE.reduce((a, b) => a + b, 0); // screens of scroll inside the deck

/** Maps deck scroll (in screens) to a stop position 0 … N−1 with holds. */
function toPos(screens) {
  let s = Math.max(0, screens);
  for (let i = 0; i < N; i++) {
    if (s <= HOLD) return i;
    s -= HOLD;
    if (i === N - 1) return i;
    if (s <= MOVE[i]) return i + s / MOVE[i];
    s -= MOVE[i];
  }
  return N - 1;
}

/** Scroll offset (in screens) of the middle of stop i's hold. */
const holdAt = (i) => i * HOLD + MOVE.slice(0, i).reduce((a, b) => a + b, 0) + HOLD / 2;

const FLOOR = STOPS.findIndex((s) => s.id === 'floor');
const MEET = STOPS.findIndex((s) => s.id === 'meeting');

/*
 * Keisha stands on the meeting-room floor in image coordinates: feet on the
 * floor near the camera, head a little above the room's horizon, so she is
 * life-size for the room. x moves with the screen shape so she stays between
 * the headline and the card. d is the floor depth at her feet, so she drifts
 * with the room when the pointer moves.
 */
const KEISHA = { feet: 0.9, head: 0.33, d: 0.82, x: { wide: 0.42, mid: 0.54 } };

/**
 * Where an image point lands in the view, in pixels. Live mode matches the
 * shader (zoom, clamped focus, depth shift); static mode matches the plate's
 * object-fit: cover with object-position at the focus.
 */
function project(stop, [x, y, d], w, h, live, ptr, amp) {
  const va = w / h;
  let vx = va > stop.aspect ? 1 : va / stop.aspect;
  let vy = va > stop.aspect ? stop.aspect / va : 1;
  let cx;
  let cy;
  if (live) {
    vx /= ZOOM;
    vy /= ZOOM;
    cx = Math.min(1 - vx / 2, Math.max(vx / 2, stop.focus[0]));
    cy = Math.min(1 - vy / 2, Math.max(vy / 2, stop.focus[1]));
    const k = d - 0.42;
    x += ptr.x * amp * k;
    y += ptr.y * amp * k * 0.7;
  } else {
    cx = stop.focus[0] * (1 - vx) + vx / 2;
    cy = stop.focus[1] * (1 - vy) + vy / 2;
  }
  return [((x - cx) / vx + 0.5) * w, ((y - cy) / vy + 0.5) * h];
}

/** The glass card's content for one pillar picked on the floor. */
function pillarCard(n) {
  const pf = PLATFORMS[n];
  return {
    label: `EVOBRAND ONE · ${pf.pillar}`,
    title: pf.name,
    big: `0${n + 1}`,
    dot: `${pf.pillar} pillar`,
    line: pf.description,
    long: true,
    facts: pf.features.map((f, j) => [`0${j + 1}`, f]),
    pf,
  };
}

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

export default function HQHero() {
  const rootRef = useRef(null);
  const deckRef = useRef(null);
  const canvasRef = useRef(null);
  const filmRef = useRef(null);
  const sceneRef = useRef(null);
  const [mode, setMode] = useState('pending'); // pending | live | static
  const [glReady, setGlReady] = useState(false);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const [panel, setPanel] = useState(null); // 'projects' | 'platforms' | null
  const [pillar, setPillar] = useState(null); // pillar picked from a floor hotspot
  const pinsRef = useRef(null);
  const keishaRef = useRef(null);
  const dialogRef = useRef(null);

  // A picked pillar belongs to the floor; leaving the floor puts its card back.
  useEffect(() => {
    if (active !== FLOOR) setPillar(null);
  }, [active]);

  // Keep the floor's pins on their screens while the floor is in view.
  useEffect(() => {
    if (active !== FLOOR || mode === 'pending') return undefined;
    const box = pinsRef.current;
    const view = rootRef.current?.querySelector('.hq-view');
    if (!box || !view) return undefined;
    const stop = STOPS[FLOOR];
    const els = [...box.children];
    const card = view.querySelector('.hq-card');
    let raf = 0;
    const place = () => {
      const w = view.clientWidth;
      const h = view.clientHeight;
      const scene = sceneRef.current;
      const live = mode === 'live' && !!scene;
      const ptr = live ? scene.pointer() : { x: 0, y: 0 };
      const va = w / h;
      const at = (p) => (va < 1.1 ? p.narrow : va < 1.6 ? p.mid || p.wide : p.wide);
      // Pins under the glass card hide rather than sit behind it.
      const vr = view.getBoundingClientRect();
      const cr = card?.getBoundingClientRect();
      const cx0 = cr ? cr.left - vr.left - 24 : w;
      const cy0 = cr ? cr.top - vr.top - 6 : h;
      stop.pins.forEach((p, k) => {
        const el = els[k];
        if (!el) return;
        const [px, py] = project(stop, at(p), w, h, live, ptr, live ? scene.amp : 0);
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
        el.classList.toggle('is-flip', px > w * 0.55);
        el.classList.toggle('is-out', px < 18 || px > w - 18 || py < 60 || py > h - 18 || (px > cx0 && py > cy0));
      });
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [active, mode]);

  // Keep Keisha standing on the meeting-room floor (desktop and tablet).
  useEffect(() => {
    if (active !== MEET || mode === 'pending') return undefined;
    const view = rootRef.current?.querySelector('.hq-view');
    const fig = keishaRef.current;
    if (!view || !fig) return undefined;
    const stop = STOPS[MEET];
    let raf = 0;
    const place = () => {
      const w = view.clientWidth;
      const h = view.clientHeight;
      if (w <= 760) {
        fig.classList.remove('is-placed');
      } else {
        const scene = sceneRef.current;
        const live = mode === 'live' && !!scene;
        const ptr = live ? scene.pointer() : { x: 0, y: 0 };
        const va = w / h;
        const x = va < 1.6 ? KEISHA.x.mid : KEISHA.x.wide;
        const amp = live ? scene.amp : 0;
        const [fx, fy] = project(stop, [x, KEISHA.feet, KEISHA.d], w, h, live, ptr, amp);
        const [, hy] = project(stop, [x, KEISHA.head, KEISHA.d], w, h, live, ptr, amp);
        fig.style.setProperty('--kx', `${fx.toFixed(1)}px`);
        fig.style.setProperty('--ky', `${hy.toFixed(1)}px`);
        fig.style.setProperty('--kh', `${(fy - hy).toFixed(1)}px`);
        fig.classList.add('is-placed');
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [active, mode]);

  // Panels open as modal dialogs; page scrolling pauses while one is open.
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const lenis = getLoadedMotion()?.lenis;
    if (panel && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
      lenis?.stop();
    }
    if (!panel) {
      if (d.open) d.close();
      lenis?.start();
    }
  }, [panel]);
  useEffect(() => () => getLoadedMotion()?.lenis?.start(), []);

  // Decide between the live scene and the static fallback.
  useEffect(() => {
    setMode(!prefersReducedMotion() && webglOK() ? 'live' : 'static');
  }, []);

  // Live scene: WebGL, scroll and pointer.
  useEffect(() => {
    if (mode !== 'live') return undefined;
    const canvas = canvasRef.current;
    const deck = deckRef.current;
    const view = rootRef.current.querySelector('.hq-view');
    let scene;
    let player = null;
    const filmReady = FILMS.map(() => false);
    let alive = true;
    let raf = 0;
    const cleanups = [];
    const on = (t, type, fn, o) => {
      t.addEventListener(type, fn, o);
      cleanups.push(() => t.removeEventListener(type, fn, o));
    };

    Promise.all([import('./hqScene.js'), import('./filmCache.js')])
      .then(([{ createHQScene }, { cacheFilm, FilmPlayer }]) => {
        if (!alive) return;
        try {
          scene = createHQScene(canvas, STOPS, { amp: 0.034, base: ZOOM });
        } catch {
          setMode('static');
          return;
        }
        sceneRef.current = scene;
        // The first stop is ready as soon as its textures are up.
        const firstReady = () => {
          if (!alive) return;
          if (scene.isLoaded(0)) setGlReady(true);
          else requestAnimationFrame(firstReady);
        };
        firstReady();

        const filmEl = filmRef.current;
        const read = () => {
          const r = deck.getBoundingClientRect();
          const h = view.clientHeight || 1;
          const screens = (HEADER - r.top) / h;
          const pos = toPos(screens);
          const i = Math.floor(pos);
          const f = pos - i;
          if (player && f > 0 && i < N - 1 && filmReady[i]) {
            // Between stops: the film scrubs with the scroll, framed like the
            // stills, and fades in and out over the matching still at each end.
            const a = STOPS[i].focus;
            const b = STOPS[i + 1].focus;
            player.setView({ zoom: ZOOM, focus: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] });
            player.set(`f${i}`, f);
            filmEl.style.opacity = String(Math.min(1, f / 0.05, (1 - f) / FADE_OUT[i]));
            scene.set({ pos: f < 0.5 ? i : i + 1 });
          } else {
            filmEl.style.opacity = '0';
            scene.set({ pos });
          }
          const a = Math.min(N - 1, Math.max(0, Math.round(pos)));
          if (a !== activeRef.current) {
            activeRef.current = a;
            setActive(a);
          }
          view.style.setProperty('--hq-move', String(Math.abs(pos - Math.round(pos)) * 2));
        };
        read();
        on(window, 'scroll', read, { passive: true });

        // Films cache after the stills, in tour order. Until one is ready,
        // its move falls back to the depth push.
        player = new FilmPlayer(filmEl);
        const size = window.innerWidth <= 820 ? { w: 1024, h: 576 } : { w: 1280, h: 720 };
        scene.ready
          .then(async () => {
            for (let k = 0; k < FILMS.length && alive; k++) {
              try {
                const blobs = await cacheFilm(FILMS[k], size);
                if (!alive) return;
                player.add(`f${k}`, blobs);
                filmReady[k] = true;
                read();
              } catch {
                /* keep the depth push for this move */
              }
            }
          })
          .catch(() => {});

        const coarse = window.matchMedia('(pointer: coarse)').matches;
        if (!coarse) {
          on(view, 'pointermove', (e) => {
            const r = view.getBoundingClientRect();
            scene.set({ mx: ((e.clientX - r.left) / r.width) * 2 - 1, my: ((e.clientY - r.top) / r.height) * 2 - 1 });
          });
          on(view, 'pointerleave', () => scene.set({ mx: 0, my: 0 }));
        } else {
          // Touch: a slow drift keeps the depth alive.
          const drift = (t) => {
            if (!alive) return;
            raf = requestAnimationFrame(drift);
            scene.set({ mx: Math.sin(t / 3100) * 0.55, my: Math.cos(t / 4300) * 0.35 });
          };
          raf = requestAnimationFrame(drift);
        }
        const ro = new ResizeObserver(() => {
          scene.resize();
          player?.resize();
          read();
        });
        ro.observe(view);
        cleanups.push(() => ro.disconnect());
      })
      .catch(() => alive && setMode('static'));

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cleanups.forEach((f) => f());
      scene?.dispose();
      player?.dispose();
      sceneRef.current = null;
    };
  }, [mode]);

  const goTo = useCallback(
    (i) => {
      if (mode !== 'live') {
        setActive(i);
        return;
      }
      const deck = deckRef.current;
      const view = rootRef.current.querySelector('.hq-view');
      const top = deck.getBoundingClientRect().top + window.scrollY - HEADER;
      const y = top + holdAt(i) * view.clientHeight;
      const dist = Math.abs(y - window.scrollY) / view.clientHeight;
      const lenis = getLoadedMotion()?.lenis;
      if (lenis) lenis.scrollTo(y, { duration: Math.min(3.2, Math.max(0.8, dist * 1.1)) });
      else window.scrollTo({ top: y, behavior: 'smooth' });
    },
    [mode],
  );

  const stop = STOPS[active];
  const picked = active === FLOOR && pillar != null;
  const c = picked ? pillarCard(pillar) : stop.card;
  const live = mode === 'live';

  return (
    <section
      ref={rootRef}
      className={`hq hq--${mode}${glReady ? ' is-ready' : ''}${active === FLOOR ? ' is-floor' : ''}`}
      aria-label="Tour of EVOBRAND HQ"
      style={{ '--hq-range': live ? RANGE : 0 }}
    >
      <div ref={deckRef} className="hq-deck">
        <div className="hq-view">
          {/* The still shows at once and stays as the static fallback. */}
          {STOPS.map((s, i) => (
            <img
              key={s.id}
              className={`hq-plate${(live ? i === 0 : i === active) ? ' is-on' : ''}`}
              src={s.srcSmall}
              srcSet={`${s.srcSmall} 1024w, ${s.src} 2000w`}
              sizes="100vw"
              alt=""
              aria-hidden="true"
              loading={i === 0 ? 'eager' : 'lazy'}
              style={{ objectPosition: `${s.focus[0] * 100}% ${s.focus[1] * 100}%` }}
            />
          ))}
          {live && <canvas ref={canvasRef} className="hq-gl" aria-hidden="true" />}
          {live && <canvas ref={filmRef} className="hq-film" aria-hidden="true" />}
          <div className="hq-shade" aria-hidden="true" />

          {/* Floor hotspots: one per pillar, sitting on the screens. */}
          <div
            ref={pinsRef}
            className={`hq-pins${active === FLOOR ? ' is-on' : ''}`}
            role="group"
            aria-label="Platform hotspots"
            hidden={active !== FLOOR}
          >
            {STOPS[FLOOR].pins.map((p) => {
              const pf = PLATFORMS[p.pillar];
              return (
                <button
                  key={pf.name}
                  type="button"
                  className="hq-pin"
                  aria-pressed={pillar === p.pillar}
                  aria-label={`${pf.pillar}: ${pf.name}`}
                  onClick={() => setPillar(pillar === p.pillar ? null : p.pillar)}
                >
                  <span className="hq-pin__dot" aria-hidden="true" />
                  <span className="hq-pin__tag" aria-hidden="true">
                    <b>{pf.pillar}</b>
                    {pf.name}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hq-copy">
            <p className="hq-kicker">EVOBRAND</p>
            <h1 className="sr-only">EVOBRAND: websites, custom applications and AI workflows</h1>
            <p className="hq-headline" aria-live="polite">
              <span key={stop.id} className="hq-headline__in">
                {stop.headline}
              </span>
            </p>
          </div>

          <figure ref={keishaRef} className={`hq-keisha${stop.id === 'meeting' ? ' is-on' : ''}`} aria-hidden={stop.id !== 'meeting'}>
            <img className="hq-keisha__ref" src="/universe/keisha-ai.webp" alt="" width="760" height="1140" loading="lazy" decoding="async" aria-hidden="true" />
            <img
              className="hq-keisha__me"
              src="/universe/keisha-ai.webp"
              alt="Keisha, digital twin of EVOBRAND founder Keisha Solomon, welcoming visitors"
              width="760"
              height="1140"
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <span className="hq-keisha__say">Welcome to EVOBRAND. I&rsquo;m Keisha, your digital guide.</span>
              <strong>KEISHA</strong>
              <span className="hq-keisha__role">Your digital welcome host</span>
            </figcaption>
          </figure>

          <aside className="hq-card" aria-label={c.label}>
            <div key={picked ? `p${pillar}` : stop.id} className="hq-card__in">
              <p className="hq-card__label">{c.label}</p>
              <p className="hq-card__title">{c.title}</p>
              <p className="hq-card__big" aria-hidden="true">
                {c.big}
              </p>
              <p className="hq-card__dot">
                <i aria-hidden="true" />
                {c.dot}
              </p>
              <p className={`hq-card__line${c.long ? ' hq-card__line--long' : ''}`}>{c.line}</p>
              <dl className={`hq-card__facts${c.long ? ' hq-card__facts--small' : ''}`}>
                {c.facts.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="hq-card__actions">
                {c.pf ? (
                  c.pf.internal ? (
                    <Link className="hq-btn" to={c.pf.link}>
                      Visit {c.pf.name}
                    </Link>
                  ) : (
                    <a className="hq-btn" href={c.pf.link} target="_blank" rel="noopener noreferrer">
                      Visit {c.pf.name}
                      <span className="sr-only"> (opens in a new tab)</span>
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  )
                ) : c.to ? (
                  <Link className="hq-btn" to={c.to}>
                    {c.cta}
                  </Link>
                ) : (
                  <button type="button" className="hq-btn" onClick={() => goTo(active + 1)}>
                    {c.cta}
                  </button>
                )}
                {c.pf && (
                  <button type="button" className="hq-link" onClick={() => setPillar(null)}>
                    <span aria-hidden="true">← </span>
                    Back to the floor
                  </button>
                )}
                {c.panel && (
                  <button type="button" className="hq-link" onClick={() => setPanel(c.panel.id)} aria-haspopup="dialog">
                    {c.panel.label}
                    <span aria-hidden="true"> →</span>
                  </button>
                )}
              </div>
              {c.creds && <p className="hq-card__creds">{c.creds}</p>}
            </div>
          </aside>

          {live && (
            <p className={`hq-hint${active > 0 ? ' is-off' : ''}`} aria-hidden="true">
              Scroll to walk in
              <i />
            </p>
          )}
        </div>
      </div>

      <dialog
        ref={dialogRef}
        className="hq-panel"
        aria-labelledby="hq-panel-title"
        onClose={() => setPanel(null)}
        onClick={(e) => e.target === e.currentTarget && setPanel(null)}
        data-lenis-prevent
      >
        {panel && (
          <div className="hq-panel__in">
            <button type="button" className="hq-panel__x" aria-label="Close" onClick={() => setPanel(null)}>
              ×
            </button>
            {panel === 'projects' ? (
              <>
                <p className="hq-card__label">Project exhibits</p>
                <h2 id="hq-panel-title">Real problems. Intelligent solutions.</h2>
                <ul className="hq-panel__grid">
                  {PROJECTS.map(([name, tag, desc, href]) => (
                    <li key={name}>
                      <p className="hq-panel__tag">{tag}</p>
                      <h3>{name}</h3>
                      <p>{desc}</p>
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        Visit {name}
                        <span className="sr-only"> (opens in a new tab)</span>
                        <span aria-hidden="true"> ↗</span>
                      </a>
                    </li>
                  ))}
                </ul>
                <Link className="hq-link hq-panel__more" to="/our-work" onClick={() => setPanel(null)}>
                  See all of our work <span aria-hidden="true">→</span>
                </Link>
              </>
            ) : (
              <>
                <p className="hq-card__label">EVOBRAND ONE</p>
                <h2 id="hq-panel-title">One ecosystem. Four pillars.</h2>
                <ul className="hq-panel__grid hq-panel__grid--four">
                  {PLATFORMS.map((pf) => (
                    <li key={pf.name}>
                      <p className="hq-panel__tag">{pf.pillar}</p>
                      <h3>{pf.name}</h3>
                      <p>{pf.description}</p>
                      <ul className="hq-panel__features">
                        {pf.features.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                      {pf.internal ? (
                        <Link to={pf.link} onClick={() => setPanel(null)}>
                          Visit {pf.name} <span aria-hidden="true">→</span>
                        </Link>
                      ) : (
                        <a href={pf.link} target="_blank" rel="noopener noreferrer">
                          Visit {pf.name}
                          <span className="sr-only"> (opens in a new tab)</span>
                          <span aria-hidden="true"> ↗</span>
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </dialog>
    </section>
  );
}
