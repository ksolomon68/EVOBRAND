import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as fm, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronRight, Plus } from 'lucide-react';
import { prefersReducedMotion, useMotion } from '@/lib/motion.js';
import { ButtonLink, Eyebrow, SectionHeading } from '@/components/system/Section.jsx';
import SectionWipe from '@/components/cinematic/SectionWipe.jsx';

/*
 * Building blocks for the inner pages, so every page opens, reads and closes
 * the same way as the homepage: a drafting-grid hero with a serif headline,
 * editorial sections, link cards in the mega-menu style, and one closing CTA.
 * Everything is visible without JavaScript; motion only adds to it.
 */

/**
 * Children matching `selector` rise into place as they scroll into view,
 * a few at a time. No-op under reduced motion or before the engine loads.
 */
export function useStaggerReveal(ref, selector = '[data-reveal-item]') {
  const motion = useMotion();
  useLayoutEffect(() => {
    const root = ref.current;
    if (!motion || !root) return undefined;
    const { gsap, ScrollTrigger } = motion;
    const items = root.querySelectorAll(selector);
    if (!items.length) return undefined;
    const below = [...items].filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.92);
    if (!below.length) return undefined;
    gsap.set(below, { autoAlpha: 0, y: 36 });
    const triggers = ScrollTrigger.batch(below, {
      start: 'top 90%',
      once: true,
      onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08, overwrite: true }),
    });
    return () => {
      triggers.forEach((t) => t.kill());
      gsap.set(below, { clearProps: 'opacity,visibility,transform' });
    };
  }, [motion, ref, selector]);
}

function Crumbs({ items }) {
  if (!items?.length) return null;
  return (
    <nav className="inner-crumbs" aria-label="Breadcrumb">
      <ol>
        <li><Link to="/">Home</Link></li>
        {items.map((c, i) => (
          <li key={c.label}>
            <ChevronRight size={13} aria-hidden="true" />
            {c.to && i < items.length - 1 ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * Inner-page hero, after MotionSites' "Creative Matter" with the staggered
 * project cards of "Obsidian": a full-bleed looping video of a sculptural
 * sphere on navy, a light sans headline whose second line is a serif italic
 * set in a step, pill CTAs, the intro along the bottom, and two staggered
 * cards on the right. Cards show work (`cards`, or `media` as one card) or the
 * page's `facts` as glass cards.
 *
 * Everything is in the HTML on first paint (the poster stands in for the
 * video); the video only loads when motion is welcome and data is not saved,
 * and pauses while the hero is off screen.
 */
const HERO_VIDEO = { lg: '/hero/brand-v1.mp4', sm: '/hero/brand-sm-v1.mp4' };
const HERO_POSTER = { lg: '/hero/brand-poster-v1.webp', sm: '/hero/brand-poster-sm-v1.webp' };

function HeroLink({ to, className, children, ...rest }) {
  if ((to.startsWith('/') && !to.startsWith('//')) || to.startsWith('#')) {
    return <Link to={to} className={className} {...rest}>{children}</Link>;
  }
  return <a href={to} className={className} {...rest}>{children}</a>;
}

export function InnerHero({ crumbs, label, lead, emphasis, intro, actions = [], media, cards, facts, jumps }) {
  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const [video, setVideo] = useState(null);

  // The video is an enhancement: skip it for reduced motion and Save-Data.
  useEffect(() => {
    if (prefersReducedMotion()) return;
    if (navigator.connection?.saveData) return;
    setVideo(window.innerWidth <= 820 ? HERO_VIDEO.sm : HERO_VIDEO.lg);
  }, []);

  // Play only while the hero is on screen.
  useEffect(() => {
    const v = videoRef.current;
    const root = rootRef.current;
    if (!video || !v || !root || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    });
    io.observe(root);
    return () => io.disconnect();
  }, [video]);

  const work = cards?.length
    ? cards.slice(0, 2)
    : media
      ? [{ src: media.src, alt: media.alt, label: media.caption?.split(' · ')[0], title: media.caption?.split(' · ').slice(1).join(' · ') }]
      : null;

  return (
    <>
      <section ref={rootRef} className="ih">
        <div className="ih__bg" aria-hidden="true">
          <img
            className="ih__poster"
            src={HERO_POSTER.sm}
            srcSet={`${HERO_POSTER.sm} 960w, ${HERO_POSTER.lg} 1280w`}
            sizes="100vw"
            alt=""
          />
          {video && (
            <video
              ref={videoRef}
              className="ih__video"
              src={video}
              poster={HERO_POSTER.lg}
              muted
              loop
              playsInline
              autoPlay
              preload="auto"
              onPlaying={(e) => e.currentTarget.classList.add('is-playing')}
            />
          )}
        </div>
        <div className="ih__shade" aria-hidden="true" />

        <div className="evo-container ih__inner">
          <div className="ih__copy">
            <div className="ih__rise ih__d0">
              <Crumbs items={crumbs} />
            </div>
            {label && <p className="ih__label ih__rise ih__d1">{label}</p>}
            <h1 className="ih__title">
              <span className="ih__lead ih__rise ih__d2">{lead}</span>
              {emphasis && (
                <>
                  {' '}
                  <em className="ih__em ih__rise ih__d3">{emphasis}</em>
                </>
              )}
            </h1>
            {/* The explanation comes before the buttons so visitors know what they are choosing. */}
            {intro && <p className="ih__intro ih__rise ih__d4">{intro}</p>}
            {actions.length > 0 && (
              <div className="ih__actions">
                {actions.map((a, i) => (
                  <HeroLink
                    key={a.to}
                    to={a.to}
                    data-cta={a.cta}
                    className={`ih__pill ${i === 0 ? 'ih__pill--solid' : 'ih__pill--glass'} ih__rise ${i === 0 ? 'ih__d5' : 'ih__d6'}`}
                  >
                    {a.label}
                    <span className="ih__well" aria-hidden="true">
                      {i === 0 ? <ArrowRight size={14} /> : <ArrowUpRight size={14} />}
                    </span>
                  </HeroLink>
                ))}
              </div>
            )}
          </div>

          {work && (
            <ul className="ih__cards ih__rise ih__d6" aria-label="Featured work">
              {work.map((c) => {
                const body = (
                  <>
                    <span className="ih__card-shot"><img src={c.src} alt={c.alt} loading="eager" decoding="async" /></span>
                    <span className="ih__card-text">
                      {c.label && <span className="ih__card-label">{c.label}</span>}
                      {c.title && <span className="ih__card-title">{c.title}</span>}
                    </span>
                    {c.to && <ArrowUpRight className="ih__card-icon" size={18} aria-hidden="true" />}
                  </>
                );
                return (
                  <li key={c.src} className="ih__card">
                    {c.to ? <HeroLink to={c.to} className="ih__card-in">{body}</HeroLink> : <div className="ih__card-in">{body}</div>}
                  </li>
                );
              })}
            </ul>
          )}

          {!work && facts?.length > 0 && (
            <dl className={`ih__facts ih__rise ih__d6${facts.length > 2 ? ' ih__facts--four' : ''}`}>
              {facts.slice(0, 4).map((f) => (
                <div key={f.label} className="ih__fact">
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>
      {jumps?.length > 0 && (
        <div className="ih-jumps">
          <nav className="evo-container inner-jumps" aria-label="On this page">
            {jumps.map((j) => (
              <Link key={j.href} to={j.href}>{j.label}</Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}

/** A grid of cards in the mega-menu style: icon tile, title, one line, arrow. */
export function LinkCards({ items, columns = 3 }) {
  const ref = useRef(null);
  useStaggerReveal(ref);
  return (
    <ul ref={ref} className={`link-cards link-cards--${columns}`}>
      {items.map((item) => {
        const Icon = item.icon;
        const external = /^https?:/.test(item.to);
        const inner = (
          <>
            <span className="link-card__top">
              {Icon && <span className="mega-link__icon" aria-hidden="true"><Icon size={20} strokeWidth={1.6} /></span>}
              {item.meta && <span className="link-card__meta">{item.meta}</span>}
            </span>
            <span className="link-card__title">{item.title}</span>
            {item.body && <span className="link-card__body">{item.body}</span>}
            <span className="link-card__cta">
              {item.cta || 'Learn more'} <ArrowUpRight size={16} aria-hidden="true" />
            </span>
          </>
        );
        return (
          <li key={item.to + item.title} data-reveal-item>
            {external ? (
              <a className="link-card" href={item.to} target="_blank" rel="noopener noreferrer">{inner}</a>
            ) : (
              <Link className="link-card" to={item.to}>{inner}</Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Numbered steps, set like the homepage process list. */
export function StepList({ steps }) {
  const ref = useRef(null);
  useStaggerReveal(ref, 'li');
  return (
    <ol ref={ref} className="studio-process__list">
      {steps.map((s, i) => (
        <li key={s.title}>
          <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
          <div>
            {s.meta && <p className="inner-step__meta">{s.meta}</p>}
            <h3>{s.title}</h3>
            <p>{s.body}</p>
            {s.list && (
              <ul className="inner-ticks">
                {s.list.map((li) => <li key={li}>{li}</li>)}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Editorial section: heading on the left, content on the right. */
export function SplitSection({ id, tone = 'ink', label, lead, emphasis, intro, aside, children }) {
  return (
    <section id={id} className={`evo-block evo-block--${tone} inner-split`} aria-labelledby={id ? `${id}-heading` : undefined}>
      <div className="evo-container inner-split__grid">
        <div className="inner-split__head">
          <SectionHeading id={id ? `${id}-heading` : undefined} label={label} lead={lead} emphasis={emphasis} intro={intro}>
            {aside}
          </SectionHeading>
        </div>
        <div className="inner-split__body">{children}</div>
      </div>
    </section>
  );
}

/**
 * The closing call to action every inner page ends on. One primary action,
 * one secondary, and a direct line for people who would rather call.
 */
export function CtaBand({
  label = 'Start a conversation',
  lead = 'Tell us what',
  emphasis = 'needs to work.',
  intro = 'Bring the idea, the bottleneck, or the next big project. We will map it with you and give you a clear scope and timeline.',
  primary = { to: '/book-consultation', label: 'Book a strategy call', cta: 'band-strategy' },
  secondary = { to: '/contact', label: 'Send a message', cta: 'band-contact' },
}) {
  return (
    <SectionWipe>
      <section className="evo-block evo-block--navy cta-band">
        <div className="cta-band__grid" aria-hidden="true" />
        <div className="evo-container studio-closing__grid">
          <SectionHeading display label={label} lead={lead} emphasis={emphasis} intro={intro} />
          <div className="studio-closing__action">
            <ButtonLink to={primary.to} data-cta={primary.cta}>
              {primary.label} <ArrowRight size={16} aria-hidden="true" />
            </ButtonLink>
            {secondary && (
              <ButtonLink to={secondary.to} variant="secondary" data-cta={secondary.cta}>
                {secondary.label}
              </ButtonLink>
            )}
            <p>
              <a href="tel:+12145314427">+1 214-531-4427</a><br />
              <a href="mailto:info@evobrand.net">info@evobrand.net</a>
            </p>
          </div>
        </div>
      </section>
    </SectionWipe>
  );
}

/** Question list. One answer open at a time; buttons carry aria-expanded. */
export function Faq({ items }) {
  const [open, setOpen] = useState(0);
  const reduce = useReducedMotion();
  const base = useId();
  const ref = useRef(null);
  useStaggerReveal(ref);
  return (
    <div ref={ref} className="faq">
      {items.map((item, i) => {
        const expanded = open === i;
        return (
          <div key={item.q} className={`faq__item ${expanded ? 'is-open' : ''}`} data-reveal-item>
            <h3>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`${base}-${i}`}
                onClick={() => setOpen(expanded ? null : i)}
              >
                <span>{item.q}</span>
                <Plus className="faq__icon" size={20} aria-hidden="true" />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {expanded && (
                <fm.div
                  id={`${base}-${i}`}
                  className="faq__answer"
                  initial={reduce ? false : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p>{item.a}</p>
                </fm.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

export { Eyebrow };
