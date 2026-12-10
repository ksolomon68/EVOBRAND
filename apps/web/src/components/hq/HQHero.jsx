import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLoadedMotion, prefersReducedMotion } from '@/lib/motion.js';
import './hq.css';

// EVOBRAND HQ: the home page's scroll-through hero. Four stops (campus, lobby,
// operations floor, meeting room). Scrolling pushes the camera from one to the
// next; the pointer moves it through each room's depth. A big word sits inside
// every scene at a set depth, so the icon and nearer objects pass in front.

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
    name: 'EVOBRAND CONCEPTS',
    description: 'Architect intelligent operational cores with websites, custom software and automation built around real business needs.',
    features: ['Custom software and web development', 'AI-powered automation', 'Digital transformation and accessibility'],
    link: LINKS.services,
    internal: true,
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
    depth: '/hq/1-campus-depth.png',
    aspect: ASPECT,
    focus: [0.5, 0.42],
    word: { text: 'EVOBRAND', x: 0.5, y: 0.275, size: 0.2, depth: 0.025, tracking: 0.02 },
    headline: 'Find your way.',
    card: {
      label: 'Every level',
      title: 'Choose where to go',
      big: 'HQ',
      dot: 'Websites, apps and AI under one roof',
      line: 'Dallas–Fort Worth · Nationwide',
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
    depth: '/hq/2-lobby-depth.png',
    aspect: ASPECT,
    focus: [0.5, 0.4],
    word: { text: 'WELCOME', x: 0.5, y: 0.4, size: 0.19, depth: 0.2, tracking: 0.04 },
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
    depth: '/hq/3-floor-depth.png',
    aspect: ASPECT,
    focus: [0.5, 0.42],
    word: { text: 'EXECUTE', x: 0.52, y: 0.39, size: 0.19, depth: 0.12, tracking: 0.04 },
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
  },
  {
    id: 'meeting',
    src: '/hq/4-meeting.webp',
    srcSmall: '/hq/4-meeting-sm.webp',
    depth: '/hq/4-meeting-depth.png',
    aspect: 1672 / 941,
    focus: [0.62, 0.5],
    word: { text: 'CONNECT', x: 0.68, y: 0.47, size: 0.16, depth: 0.05, tracking: 0.04 },
    headline: 'Come meet us.',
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
const FILMS = ['/hq/film-1.mp4', '/hq/film-2.mp4', '/hq/film-3.mp4'];
const MOVE = [1.5, 0.85, 0.85];
// How much of each move the film takes to dissolve into the next still. The
// lobby→floor film ends on a slightly different view, so it melts in slowly.
const FADE_OUT = [0.05, 0.3, 0.05];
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
  const dialogRef = useRef(null);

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
  const c = stop.card;
  const live = mode === 'live';

  return (
    <section
      ref={rootRef}
      className={`hq hq--${mode}${glReady ? ' is-ready' : ''}`}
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

          <div className="hq-copy">
            <p className="hq-kicker">EVOBRAND</p>
            <h1 className="sr-only">EVOBRAND: websites, custom applications and AI workflows</h1>
            <p className="hq-headline" aria-live="polite">
              <span key={stop.id} className="hq-headline__in">
                {stop.headline}
              </span>
            </p>
          </div>

          <figure className={`hq-keisha${stop.id === 'meeting' ? ' is-on' : ''}`} aria-hidden={stop.id !== 'meeting'}>
            <img
              src="/universe/keisha-ai.webp"
              alt="Keisha AI, digital twin of EVOBRAND founder Keisha Solomon, welcoming visitors"
              width="760"
              height="1140"
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <span className="hq-keisha__say">Welcome to EVOBRAND. I&rsquo;m Keisha AI, your digital guide.</span>
              <strong>
                KEISHA <em>AI</em>
              </strong>
              <span className="hq-keisha__role">Your digital welcome host</span>
            </figcaption>
          </figure>

          <aside className="hq-card" aria-label={c.label}>
            <div key={stop.id} className="hq-card__in">
              <p className="hq-card__label">{c.label}</p>
              <p className="hq-card__title">{c.title}</p>
              <p className="hq-card__big" aria-hidden="true">
                {c.big}
              </p>
              <p className="hq-card__dot">
                <i aria-hidden="true" />
                {c.dot}
              </p>
              <p className="hq-card__line">{c.line}</p>
              <dl className="hq-card__facts">
                {c.facts.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="hq-card__actions">
                {c.to ? (
                  <Link className="hq-btn" to={c.to}>
                    {c.cta}
                  </Link>
                ) : (
                  <button type="button" className="hq-btn" onClick={() => goTo(active + 1)}>
                    {c.cta}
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

          <nav className="hq-dots" aria-label="Tour stops">
            {STOPS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-current={i === active ? 'step' : undefined}
                aria-label={`${s.card.label}: ${s.headline}`}
                onClick={() => goTo(i)}
              >
                <span>{s.card.label}</span>
              </button>
            ))}
          </nav>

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
