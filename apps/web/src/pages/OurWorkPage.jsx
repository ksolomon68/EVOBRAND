import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, ExternalLink, Eye, Play, Sparkles } from 'lucide-react';
import SEO from '@/components/SEO.jsx';
import { CtaBand, InnerHero } from '@/components/inner/InnerKit.jsx';
import { ButtonLink, SectionHeading } from '@/components/system/Section.jsx';
import AllianceSpotlight from '@/components/work/AllianceSpotlight.jsx';
import DemoExplorer from '@/components/work/DemoExplorer.jsx';
import PrintGallery from '@/components/work/PrintGallery.jsx';
import ProjectQuickLook from '@/components/work/ProjectQuickLook.jsx';
import { ALLIANCE_SPOTLIGHT, DASHBOARD_DEMOS, FLAGSHIP, RECENT_LAUNCHES, TESTIMONIALS } from '@/data/work.js';

gsap.registerPlugin(ScrollTrigger);

const pad = (n) => String(n).padStart(2, '0');

const CHAPTERS = [
  { id: 'alliance', num: '01', label: 'EVOALLIANCE' },
  { id: 'flagship', num: '02', label: 'Flagships', count: FLAGSHIP.length },
  { id: 'dashboard-demos', num: '03', label: 'Live demos', count: DASHBOARD_DEMOS.length },
  { id: 'recent-launches', num: '04', label: 'Launches', count: RECENT_LAUNCHES.length },
  { id: 'videos', num: '05', label: 'Videos' },
  { id: 'testimonials', num: '06', label: 'Clients' },
];

/**
 * Sticky floating chapter dock (synthesized from Lightdash's chapter index &
 * Slash's smoked navigation glass). Appears after the hero and lets visitors
 * jump across chapters or open the interactive project showcase from anywhere.
 */
function WorkChapterDock({ onOpenShowcase }) {
  const [visible, setVisible] = useState(false);
  const [activeId, setActiveId] = useState('academy');
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setVisible(y > 460);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollPct(Math.min(1, Math.max(0, y / max)));

      let current = CHAPTERS[0].id;
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (el) {
          const top = el.getBoundingClientRect().top;
          if (top <= 220) current = ch.id;
        }
      }
      setActiveId(current);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className={`work-dock ${visible ? 'is-visible' : ''}`} role="navigation" aria-label="Our Work chapters">
      <div className="work-dock__inner">
        <span className="work-dock__progress" style={{ transform: `scaleX(${scrollPct})` }} aria-hidden="true" />
        <div className="work-dock__links">
          {CHAPTERS.map((ch) => (
            <a
              key={ch.id}
              href={`#${ch.id}`}
              className={`work-dock__link ${activeId === ch.id ? 'is-active' : ''}`}
            >
              <span className="work-dock__num">{ch.num}</span>
              <span>{ch.label}</span>
              {ch.count != null && <span className="work-dock__count">{ch.count}</span>}
            </a>
          ))}
        </div>
        <button
          type="button"
          className="work-dock__spotlight"
          onClick={onOpenShowcase}
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>Quick-browse all ({1 + FLAGSHIP.length + DASHBOARD_DEMOS.length + RECENT_LAUNCHES.length})</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Flagship platforms: pinned and sliding sideways on desktop, stacked on phones.
 * Upgraded with an interactive quick-jump selector pill strip, active index tracking,
 * Slash-style masked rim lighting, and in-page Quick Look previews.
 */
function FlagshipReel({ onInspect }) {
  const reelRef = useRef(null);
  const trackRef = useRef(null);
  const progressRef = useRef(null);
  const stRef = useRef(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const track = trackRef.current;
      const section = reelRef.current;
      if (!track || !section) return undefined;
      const distance = () => Math.max(0, track.scrollWidth - track.parentElement.clientWidth);
      const tween = gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: section,
          start: 'top 80px', // below the sticky header
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressRef.current) progressRef.current.style.transform = `scaleX(${self.progress})`;
            const idx = Math.min(FLAGSHIP.length - 1, Math.round(self.progress * (FLAGSHIP.length - 1)));
            setActiveIdx(idx);
          },
        },
      });
      stRef.current = tween.scrollTrigger;
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      return () => {
        stRef.current = null;
        tween.scrollTrigger?.kill();
        tween.kill();
      };
    });
    return () => mm.revert();
  }, []);

  const jumpToFlagship = (index) => {
    setActiveIdx(index);
    const st = stRef.current;
    if (st) {
      const ratio = FLAGSHIP.length > 1 ? index / (FLAGSHIP.length - 1) : 0;
      const targetScroll = st.start + (st.end - st.start) * ratio;
      window.scrollTo({ top: targetScroll, behavior: 'smooth' });
      return;
    }
    const cardEl = trackRef.current?.querySelector(`[data-flagship-idx="${index}"]`);
    cardEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
  };

  const onCardPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <section id="flagship" ref={reelRef} className="work-reel" aria-labelledby="flagship-heading">
      <div className="work-reel__stage">
        <div className="evo-container work-reel__head">
          <div className="work-reel__top-row">
            <SectionHeading
              id="flagship-heading"
              label="02 · Flagship platforms"
              lead="Products we built"
              emphasis="and still run."
            />
            <div className="work-reel__Arrows" aria-label="Navigate flagship platforms">
              <button
                type="button"
                className="work-reel__step-btn"
                onClick={() => jumpToFlagship(Math.max(0, activeIdx - 1))}
                disabled={activeIdx === 0}
                aria-label="Previous flagship platform"
              >
                <ArrowLeft size={16} />
              </button>
              <span className="work-reel__step-count">
                {pad(activeIdx + 1)} / {pad(FLAGSHIP.length)}
              </span>
              <button
                type="button"
                className="work-reel__step-btn"
                onClick={() => jumpToFlagship(Math.min(FLAGSHIP.length - 1, activeIdx + 1))}
                disabled={activeIdx === FLAGSHIP.length - 1}
                aria-label="Next flagship platform"
              >
                <ArrowRight size={16} />
              </button>
            </div>
          </div>

          {/* Interactive quick-jump selector pills */}
          <div className="work-reel__pills" role="tablist" aria-label="Jump to flagship platform">
            {FLAGSHIP.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={i === activeIdx}
                className={`work-reel__pill ${i === activeIdx ? 'is-active' : ''}`}
                onClick={() => jumpToFlagship(i)}
              >
                <span className="work-reel__pill-num">{pad(i + 1)}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </div>

          <div className="work-reel__progress" aria-hidden="true"><span ref={progressRef} /></div>
        </div>

        <div className="work-reel__viewport">
          <div ref={trackRef} className="work-reel__track">
            {FLAGSHIP.map((item, i) => (
              <article
                key={item.id}
                data-flagship-idx={i}
                className={`work-card work-card--wide work-card--interactive ${i === activeIdx ? 'is-current' : ''}`}
                onPointerMove={onCardPointerMove}
              >
                <span className="work-card__rim" aria-hidden="true" />
                <div className="work-card__media">
                  <img
                    src={item.image}
                    className={item.fit === 'cover' ? 'is-cover' : undefined}
                    alt={`${item.title} home page`}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="work-card__index">{pad(i + 1)} / {pad(FLAGSHIP.length)}</span>
                  <em className="work-card__live"><span />Live platform</em>
                </div>
                <div className="work-card__body">
                  <p className="work-card__meta">{item.category} · {item.industry}</p>
                  <h3 className="work-card__title">{item.title}</h3>
                  <p className="work-card__text">{item.description}</p>
                  <ul className="work-card__chips">
                    {item.highlights.map((h) => <li key={h}>{h}</li>)}
                  </ul>
                  <div className="work-card__footer-actions">
                    <button
                      type="button"
                      className="launch__btn launch__btn--inspect"
                      onClick={() => onInspect(item, FLAGSHIP)}
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>Interactive preview</span>
                    </button>
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="work-card__cta"
                    >
                      Visit live site <ExternalLink size={15} aria-hidden="true" />
                      <span className="sr-only"> (opens in new tab)</span>
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** One quote at a time. Rotates on its own until someone interacts. */
function QuoteRotator() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const n = TESTIMONIALS.length;
  const t = TESTIMONIALS[i];

  useEffect(() => {
    if (reduce || paused) return undefined;
    const id = setTimeout(() => setI((x) => (x + 1) % n), 7000);
    return () => clearTimeout(id);
  }, [i, paused, reduce, n]);

  const go = (d) => {
    setPaused(true);
    setI((x) => (x + d + n) % n);
  };

  return (
    <div className="quote-rotator" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.figure
          key={i}
          className="quote-rotator__figure"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <blockquote>“{t.quote}”</blockquote>
          <figcaption>
            <span className="quote-card__mono" aria-hidden="true">{t.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
            <span>
              <strong>{t.name}</strong>
              <span>{t.role}, {t.company}</span>
            </span>
          </figcaption>
        </motion.figure>
      </AnimatePresence>
      <div className="quote-rotator__controls">
        <button type="button" onClick={() => go(-1)} aria-label="Previous testimonial"><ArrowLeft size={18} /></button>
        <span aria-live="polite">{pad(i + 1)} / {pad(n)}</span>
        <button type="button" onClick={() => go(1)} aria-label="Next testimonial"><ArrowRight size={18} /></button>
      </div>
    </div>
  );
}

export default function OurWorkPage() {
  const [quickLook, setQuickLook] = useState({ project: null, list: [] });

  const allianceCard = useMemo(
    () => ({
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
    }),
    []
  );

  const allProjects = useMemo(
    () => [allianceCard, ...FLAGSHIP, ...DASHBOARD_DEMOS, ...RECENT_LAUNCHES],
    [allianceCard]
  );

  const openInspector = (project, list = allProjects) => {
    setQuickLook({ project, list });
  };

  return (
    <>
      <SEO
        title="Our Work: EVOALLIANCE, EVOGOVCON, Platforms, Websites and Case Studies"
        description="Selected EVOBRAND work for businesses, government agencies, and nonprofits: EVOALLIANCE, EVOGOVCON, operations platforms, live dashboard demos, websites, and EVOBRAND AI."
        keywords="EVOBRAND portfolio, EVOALLIANCE, EVOGOVCON, EVOBRAND AI, web development portfolio, Ellis County web design, SaaS development, government contracting platform"
        canonical="https://evobrand.net/our-work"
      />

      <MotionConfig reducedMotion="user">
        <InnerHero
          crumbs={[{ label: 'Our work' }]}
          label="Web · SaaS · Government · Nonprofit · Education"
          lead="Built for real people."
          emphasis="Put to work every day."
          intro="Platforms for business networking, contracting, membership, workforce development and civic participation, applied AI programs, and websites for businesses and nonprofits. Everything here is live; preview any of it right on this page or open the live deployment."
          actions={[
            { to: '/book-consultation', label: 'Start a project', cta: 'work-hero-start' },
            { to: '#dashboard-demos', label: 'Try a live demo', cta: 'work-hero-demo' },
          ]}
          facts={[
            { label: 'Featured', value: 'EVOALLIANCE network' },
            { label: 'Flagship', value: `${FLAGSHIP.length} platforms led by EVOGOVCON` },
            { label: 'Live demos', value: `${DASHBOARD_DEMOS.length} portals you can click through` },
            { label: 'Launches', value: `${RECENT_LAUNCHES.length} recent websites` },
          ]}
          jumps={[
            { href: '#alliance', label: 'EVOALLIANCE' },
            { href: '#flagship', label: 'Flagship platforms' },
            { href: '#dashboard-demos', label: 'Live demos' },
            { href: '#recent-launches', label: 'Recent launches' },
            { href: '#videos', label: 'Video library' },
            { href: '#testimonials', label: 'Clients' },
          ]}
        />

        <WorkChapterDock onOpenShowcase={() => openInspector(allianceCard, allProjects)} />

        <AllianceSpotlight onInspect={openInspector} />

        <FlagshipReel onInspect={openInspector} />

        <section id="dashboard-demos" className="evo-block evo-block--slate" aria-labelledby="demos-heading">
          <div className="evo-container">
            <div className="work-section-head">
              <SectionHeading
                id="demos-heading"
                label="03 · Dashboard demos"
                lead="Live portals"
                emphasis="you can click through."
                intro="Custom portals, workforce consoles, community hubs and operations dashboards. Hover or auto-tour to preview, test-drive inside our interactive theater, or launch the working demo."
              />
              <ButtonLink to="/free-demo-portal" variant="secondary">Request your own demo</ButtonLink>
            </div>
            <DemoExplorer demos={DASHBOARD_DEMOS} onInspect={openInspector} />
          </div>
        </section>

        <section id="recent-launches" className="evo-block evo-block--ink" aria-labelledby="launches-heading">
          <div className="evo-container">
            <div className="work-section-head">
              <SectionHeading
                id="launches-heading"
                label="04 · Recent launches"
                lead="Websites for businesses,"
                emphasis="nonprofits and campaigns."
                intro="Walk the 3D gallery: drag along the wall, click a site to look closer, click again for the story—or switch to List to search, filter by sector, and inspect live previews."
              />
              <ButtonLink to="/services/web-development" variant="secondary">Web development service</ButtonLink>
            </div>
          </div>
          <PrintGallery items={RECENT_LAUNCHES} onInspect={openInspector} />
        </section>

        <section id="videos" className="evo-block evo-block--slate" aria-labelledby="videos-heading">
          <div className="evo-container video-teaser">
            <SectionHeading
              id="videos-heading"
              label="05 · Video library"
              lead="Watch the work,"
              emphasis="explained on screen."
              intro="Walkthroughs, AI tutorials and client stories from our animated series, with new videos every week."
            />
            <Link to="/our-work/videos" className="video-teaser__card">
              <span className="video-teaser__play" aria-hidden="true"><Play size={28} fill="currentColor" /></span>
              <span className="video-teaser__text">
                <span className="work-card__meta">Branding · Automation · AI · Growth</span>
                <span className="video-teaser__title">Open the video library</span>
              </span>
              <ArrowUpRight className="video-teaser__arrow" size={22} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section id="testimonials" className="evo-block evo-block--deep" aria-labelledby="testimonials-heading">
          <div className="evo-container quote-layout">
            <SectionHeading id="testimonials-heading" label="06 · What clients say" lead="In their" emphasis="own words." />
            <QuoteRotator />
          </div>
        </section>

        <CtaBand
          label="Start your project"
          lead="Your platform"
          emphasis="could be next."
          intro="Tell us what needs to work. We will map it with you and show you what it could look like, often with a live demo before you commit."
          secondary={{ to: '/free-demo-portal', label: 'Get a free demo portal', cta: 'work-band-demo' }}
        />

        <ProjectQuickLook
          project={quickLook.project}
          projects={quickLook.list}
          onSelect={(next) => setQuickLook((prev) => ({ ...prev, project: next }))}
          onClose={() => setQuickLook({ project: null, list: [] })}
        />
      </MotionConfig>
    </>
  );
}
