import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { ALLIANCE_SPOTLIGHT } from '@/data/work.js';

/**
 * EVOALLIANCE Featured Spotlight — clean, spacious two-column showcase:
 * Left: concise editorial promise + single clear CTA.
 * Right: real platform preview frame + quiet 4-division selector.
 */
export default function AllianceSpotlight() {
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion();
  const pillar = ALLIANCE_SPOTLIGHT.pillars[active];

  return (
    <section id="alliance" className="academy academy--alliance" aria-labelledby="alliance-heading">
      <div className="evo-container academy__layout">
        <div className="academy__copy">
          <p className="academy__eyebrow">
            <img src="/favicon.png?v=2027" alt="" width="24" height="24" />
            01 · Featured Ecosystem
          </p>
          <h2 id="alliance-heading" className="academy__title">
            Where connections become <em>opportunities.</em>
          </h2>
          <p className="academy__intro">
            <strong>{ALLIANCE_SPOTLIGHT.name}</strong> connects entrepreneurs, executives, and strategic partners
            through explainable capability matching—uniting relationships, government contracting, operations,
            and applied AI in one ecosystem.
          </p>
          <div className="academy__actions">
            <a
              className="academy__btn academy__btn--primary"
              href={ALLIANCE_SPOTLIGHT.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Explore {ALLIANCE_SPOTLIGHT.name} <ArrowUpRight size={16} aria-hidden="true" />
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </div>
        </div>

        <div className="alliance-showcase">
          <a
            href={ALLIANCE_SPOTLIGHT.url}
            target="_blank"
            rel="noopener noreferrer"
            className="alliance-showcase__frame"
            aria-label={`Open ${ALLIANCE_SPOTLIGHT.name} live site (opens in new tab)`}
          >
            <img
              src="/projects/optimized/evoalliance-1024.webp?v=2"
              alt="EVOALLIANCE platform home page showing the four ecosystem divisions around Your Business"
              width="1024"
              height="552"
              loading="eager"
              decoding="async"
            />
          </a>

          <div className="alliance-showcase__pillars">
            <div className="alliance-showcase__tabs" role="tablist" aria-label="EVOALLIANCE divisions">
              {ALLIANCE_SPOTLIGHT.pillars.map((p, i) => (
                <button
                  key={p.short}
                  id={`alliance-tab-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  aria-controls="alliance-panel"
                  className="alliance-showcase__tab"
                  onClick={() => setActive(i)}
                >
                  <span>0{i + 1}</span> {p.short}
                </button>
              ))}
            </div>

            <div
              id="alliance-panel"
              role="tabpanel"
              aria-labelledby={`alliance-tab-${active}`}
              className="alliance-showcase__caption"
              aria-live="polite"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.22 }}
                >
                  <p className="alliance-showcase__tag">{pillar.tag}</p>
                  <p className="alliance-showcase__desc">{pillar.title}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
