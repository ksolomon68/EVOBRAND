import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Eye } from 'lucide-react';
import { ProofLedger } from '@/components/system/Section.jsx';
import { ALLIANCE_SPOTLIGHT } from '@/data/work.js';

const AUTO_MS = 4400;

/**
 * EVOALLIANCE Featured Spotlight at the top of Our Work (#1 featured ecosystem,
 * leading seamlessly into EVOGOVCON #2 at the start of Flagship Platforms).
 */
export default function AllianceSpotlight({ onInspect }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const reduce = useReducedMotion();
  const rootRef = useRef(null);
  const pillar = ALLIANCE_SPOTLIGHT.pillars[active];

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduce || paused || !inView) return undefined;
    const t = setTimeout(() => setActive((i) => (i + 1) % ALLIANCE_SPOTLIGHT.pillars.length), AUTO_MS);
    return () => clearTimeout(t);
  }, [active, paused, inView, reduce]);

  const onKey = (e) => {
    const n = ALLIANCE_SPOTLIGHT.pillars.length;
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (active + (e.key === 'ArrowRight' ? 1 : -1) + n) % n;
    setActive(next);
    setPaused(true);
    rootRef.current?.querySelector(`#alliance-tab-${next}`)?.focus();
  };

  return (
    <section id="alliance" ref={rootRef} className="academy academy--alliance" aria-labelledby="alliance-heading">
      <div className="academy__grid-bg" aria-hidden="true" />
      <div className="evo-container academy__layout">
        <div className="academy__copy">
          <p className="academy__eyebrow">
            <img src="/favicon.png" alt="" width="28" height="28" />
            {ALLIANCE_SPOTLIGHT.name} · Featured Ecosystem
          </p>
          <h2 id="alliance-heading" className="academy__title">
            Where connections become opportunities. <em>One intelligent network.</em>
          </h2>
          <p className="academy__intro">
            {ALLIANCE_SPOTLIGHT.name} connects entrepreneurs, executives, chambers, and strategic partners
            through explainable capability matching—uniting relationships, government contracting, applied AI,
            and custom execution in a single connected ecosystem.
          </p>
          <ProofLedger className="academy__stats" items={ALLIANCE_SPOTLIGHT.stats} />
          <div className="academy__actions">
            <a
              className="academy__btn academy__btn--primary"
              href={ALLIANCE_SPOTLIGHT.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Visit {ALLIANCE_SPOTLIGHT.name} <ArrowUpRight size={16} aria-hidden="true" />
              <span className="sr-only"> (opens in new tab)</span>
            </a>
            {onInspect && (
              <button
                type="button"
                className="academy__btn"
                onClick={() =>
                  onInspect({
                    id: 313,
                    title: ALLIANCE_SPOTLIGHT.name,
                    subtitle: 'The Intelligent Business Network',
                    category: 'SaaS Platform',
                    industry: 'Business Network',
                    image: '/projects/optimized/evoalliance-1024.webp?v=2',
                    highlights: ['Capability Matching', 'Strategic Referrals', 'Government Contracting', 'Applied AI'],
                    description:
                      'Connects entrepreneurs, executives, and strategic partners through explainable capability matching, uniting relationships, government contracting, applied AI, and custom execution in one ecosystem.',
                    link: ALLIANCE_SPOTLIGHT.url,
                  })
                }
              >
                <Eye size={15} aria-hidden="true" style={{ marginRight: '0.4rem' }} />
                Interactive preview
              </button>
            )}
          </div>
        </div>

        <div
          className="academy__board"
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
        >
          <p className="academy__label">Four divisions · Connect · Compete · Execute · Evolve</p>
          <div
            className="academy__tabs"
            role="tablist"
            aria-label="EVOALLIANCE ecosystem pillars"
            onKeyDown={onKey}
            style={{ gridTemplateColumns: `repeat(${ALLIANCE_SPOTLIGHT.pillars.length}, minmax(0, 1fr))` }}
          >
            {ALLIANCE_SPOTLIGHT.pillars.map((p, i) => (
              <button
                key={p.short}
                id={`alliance-tab-${i}`}
                type="button"
                role="tab"
                aria-selected={i === active}
                aria-controls="alliance-panel"
                tabIndex={i === active ? 0 : -1}
                className="academy__tab"
                onClick={() => { setActive(i); setPaused(true); }}
              >
                <span>0{i + 1} · {p.short}</span>
                {i === active && !reduce && !paused && inView && (
                  <span className="academy__tab-timer" style={{ animationDuration: `${AUTO_MS}ms` }} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>

          <div
            id="alliance-panel"
            role="tabpanel"
            aria-labelledby={`alliance-tab-${active}`}
            className="academy__panel"
            aria-live="polite"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={active}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
                <p className="academy__meta">Pillar 0{active + 1} · {pillar.tag}</p>
                <h3 className="academy__session">{pillar.title}</h3>
                <p className="academy__deliverable">
                  <span>Outcome</span>
                  {pillar.outcome}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="academy-show">
            <p className="academy__label">Ecosystem intelligence · your business at the core node</p>
            <div style={{ display: 'grid', gap: '0.5rem' }}>
              {ALLIANCE_SPOTLIGHT.signals.map((s) => (
                <div
                  key={s.code}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '10px',
                    background: 'rgba(6, 12, 24, 0.65)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    fontSize: '0.8rem',
                  }}
                >
                  <span style={{ fontFamily: 'var(--font-label)', color: 'var(--cyan-300)', letterSpacing: '0.08em' }}>
                    {s.code}
                  </span>
                  <span style={{ flex: 1, color: 'var(--paper)', fontWeight: 500 }}>{s.label}</span>
                  <span
                    style={{
                      fontFamily: 'var(--font-label)',
                      fontSize: '0.68rem',
                      letterSpacing: '0.1em',
                      padding: '0.18rem 0.55rem',
                      borderRadius: '999px',
                      background: 'rgba(88, 196, 220, 0.12)',
                      border: '1px solid rgba(88, 196, 220, 0.32)',
                      color: '#7ad4e8',
                      fontWeight: 700,
                    }}
                  >
                    {s.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
