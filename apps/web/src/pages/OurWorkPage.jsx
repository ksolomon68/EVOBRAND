import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Play } from 'lucide-react';
import SEO from '@/components/SEO.jsx';
import FlipReel from '@/components/blueprint/FlipReel.jsx';
import { CtaBand, InnerHero } from '@/components/inner/InnerKit.jsx';
import { ButtonLink, SectionHeading } from '@/components/system/Section.jsx';
import AllianceSpotlight from '@/components/work/AllianceSpotlight.jsx';
import DemoVortex from '@/components/work/DemoVortex.jsx';
import PrintGallery from '@/components/work/PrintGallery.jsx';
import { DASHBOARD_DEMOS, FLAGSHIP, RECENT_LAUNCHES, TESTIMONIALS } from '@/data/work.js';

const pad = (n) => String(n).padStart(2, '0');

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
  const flagshipProjects = useMemo(
    () =>
      FLAGSHIP.map((item) => ({
        title: item.title,
        series: item.subtitle || item.category,
        type: item.industry,
        description: item.description,
        url: item.link,
        image: item.image,
        width: 1024,
        height: 550,
        alt: `${item.title} platform home page`,
      })),
    []
  );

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
          label="Platforms · Portals · Websites"
          lead="Built for real people."
          emphasis="Put to work every day."
          intro="Platforms for business networking, government contracting, operations, and civic participation—plus live portals and websites you can open right now."
          actions={[
            { to: '/book-consultation', label: 'Start a project', cta: 'work-hero-start' },
            { to: '#dashboard-demos', label: 'Try a live demo', cta: 'work-hero-demo' },
          ]}
          cards={[
            { src: '/projects/optimized/evoalliance-1024.webp', alt: 'EVOALLIANCE business network platform', label: 'EVOALLIANCE', title: 'Business networking platform', to: '#alliance' },
            { src: '/projects/optimized/evogovcon-1024.webp', alt: 'EVOGOVCON government contracting platform', label: 'EVOGOVCON', title: 'Government contracting ecosystem', to: '#flagship' },
          ]}
          jumps={[
            { href: '#alliance', label: 'EVOALLIANCE' },
            { href: '#flagship', label: 'Flagship platforms' },
            { href: '#dashboard-demos', label: 'Live demos' },
            { href: '#recent-launches', label: 'Recent launches' },
            { href: '#videos', label: 'Videos' },
          ]}
        />

        <AllianceSpotlight />

        <FlipReel
          id="flagship"
          label="02 · Flagship platforms"
          lead="Products we built"
          emphasis="and still run."
          intro="Platforms for government contracting, field operations, membership, applied AI, and real estate."
          projects={flagshipProjects}
        />

        <section id="dashboard-demos" className="evo-block evo-block--slate" aria-labelledby="demos-heading">
          <div className="evo-container">
            <div className="work-section-head">
              <SectionHeading
                id="demos-heading"
                label="03 · Live demos"
                lead="Interactive portals"
                emphasis="you can click through."
                intro="Scroll to travel through working portals built for real industries. Click one to open it, then launch the live demo."
              />
              <ButtonLink to="/free-demo-portal" variant="secondary">Request a custom demo</ButtonLink>
            </div>
          </div>
          <DemoVortex demos={DASHBOARD_DEMOS} />
        </section>

        <section id="recent-launches" className="evo-block evo-block--ink" aria-labelledby="launches-heading">
          <div className="evo-container">
            <div className="work-section-head">
              <SectionHeading
                id="launches-heading"
                label="04 · Recent launches"
                lead="Websites for businesses,"
                emphasis="nonprofits and campaigns."
                intro="Drag through the 3D gallery or switch to List to browse by sector."
              />
            </div>
          </div>
          <PrintGallery items={RECENT_LAUNCHES} />
        </section>

        <section id="videos" className="evo-block evo-block--slate" aria-labelledby="videos-heading">
          <div className="evo-container video-teaser">
            <SectionHeading
              id="videos-heading"
              label="05 · Video library"
              lead="Watch the work,"
              emphasis="explained on screen."
              intro="Short walkthroughs, AI tutorials, and client stories."
            />
            <Link to="/our-work/videos" className="video-teaser__card">
              <span className="video-teaser__play" aria-hidden="true"><Play size={28} fill="currentColor" /></span>
              <span className="video-teaser__text">
                <span className="work-card__meta">Walkthroughs · Tutorials · Stories</span>
                <span className="video-teaser__title">Open the video library</span>
              </span>
              <ArrowUpRight className="video-teaser__arrow" size={22} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section id="testimonials" className="evo-block evo-block--deep" aria-labelledby="testimonials-heading">
          <div className="evo-container quote-layout">
            <SectionHeading id="testimonials-heading" label="06 · Clients" lead="In their" emphasis="own words." />
            <QuoteRotator />
          </div>
        </section>

        <CtaBand
          label="Start your project"
          lead="Your platform"
          emphasis="could be next."
          intro="Tell us what needs to work. We will map it with you and show you what it could look like—often with a live demo before you commit."
          secondary={{ to: '/free-demo-portal', label: 'Get a free demo portal', cta: 'work-band-demo' }}
        />
      </MotionConfig>
    </>
  );
}
