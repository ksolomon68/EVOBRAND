import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLoadedMotion } from '@/lib/motion.js';
import { createUniverse } from './universe.js';
import './universe.css';

// The interactive 3D home page. The site header and footer stay as they are;
// this component only fills the page between them.

const LINKS = {
  book: '/book-consultation',
  work: '/our-work',
  govcon: 'https://evogovcon.com/',
  alliance: 'https://alliance.evobrand.net/',
  core: 'https://evobrand.net/evocore/',
  ai: 'https://evobrandai.com/',
  pivotal: 'http://pivotalvoice.org/',
};

// Hotspots per scene. x and y are positions inside each image, 0 to 1.
// An item with `goto` flies to that scene; an item with `internal` stays in the app.
const ITEMS = [
  [{ x: 0.664, y: 0.383, label: 'Enter EVOBRAND', sub: 'Step inside', goto: 1 }],
  [],
  [
    { x: 0.478, y: 0.52, label: 'Government contracting', sub: 'EVOGOVCON', href: LINKS.govcon },
    { x: 0.386, y: 0.675, label: 'Business networking', sub: 'EVOALLIANCE', href: LINKS.alliance },
    { x: 0.855, y: 0.52, label: 'Intelligent automation', sub: 'EVOBRAND AI', href: LINKS.ai },
    { x: 0.903, y: 0.68, label: 'Field and office operations', sub: 'EVOCORE', href: LINKS.core },
  ],
  [
    { x: 0.22, y: 0.627, label: 'EVOGOVCON', sub: 'Government contracting', href: LINKS.govcon },
    { x: 0.38, y: 0.54, label: 'EVOALLIANCE', sub: 'Business networking', href: LINKS.alliance },
    { x: 0.52, y: 0.47, label: 'Pivotal Voice', sub: 'Civic engagement', href: LINKS.pivotal },
    { x: 0.56, y: 0.75, label: 'EVOBRAND AI', sub: 'Intelligent automation', href: LINKS.ai },
    { x: 0.82, y: 0.53, label: 'EVOCORE', sub: 'Field and office operations', href: LINKS.core },
    { x: 0.885, y: 0.64, label: 'Your platform next', sub: 'Book a strategy call', href: LINKS.book, internal: true },
  ],
  [{ x: 0.66, y: 0.7, label: 'Your seat at the table', sub: 'Book a strategy call', href: LINKS.book, internal: true }],
];

export default function UniverseHome() {
  const rootRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    return createUniverse(root, {
      items: ITEMS,
      navigate: (href) => navigate(href),
      scrollTo: (y) => {
        const lenis = getLoadedMotion()?.lenis;
        if (lenis) lenis.scrollTo(y, { duration: 1.4 });
        else window.scrollTo({ top: y, behavior: 'smooth' });
      },
    });
  }, [navigate]);

  return (
    <div className="uni" ref={rootRef}>
      <div className="uni-track">
        <div className="uni-stage">
          <div className="uni-vignette" aria-hidden="true" />
          <div className="uni-grain" aria-hidden="true" />

          <section className="uni-panel p-universe" aria-label="Welcome">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">Digital agency &middot; Dallas&ndash;Fort Worth</p>
              <h1>
                Custom software.<br />
                Intelligent automation.<br />
                <em>Limitless innovation.</em>
              </h1>
              <p className="uni-lead">
                Websites, portals, applications and automation for government agencies, corporations and nonprofits.
              </p>
              <div className="uni-btns">
                <a className="uni-btn uni-btn-solid" href={LINKS.book} data-internal="1">Book a strategy call</a>
                <button className="uni-btn uni-btn-ghost" type="button" data-goto="1">Step inside</button>
              </div>
            </div>
          </section>

          <section className="uni-panel p-approach" aria-label="Welcome from Keisha">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">Welcome</p>
              <h2>Let me show you around.</h2>
              <p className="uni-lead">
                I&rsquo;m Keisha Solomon, founder of EVOBRAND. For 25+ years we have built websites, portals and
                automation for agencies, corporations and nonprofits. Come on in.
              </p>
              <div className="uni-btns">
                <button className="uni-btn uni-btn-solid" type="button" data-goto="2">Step inside</button>
                <a className="uni-btn uni-btn-ghost" href={LINKS.book} data-internal="1">Book a strategy call</a>
              </div>
            </div>
          </section>

          <section className="uni-panel p-intel" aria-label="What we build">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">What we build</p>
              <h2>
                Start with the problem.<br />
                <em>Build the right system.</em>
              </h2>
              <p className="uni-lead">
                Websites and portals. Applications and automation. Brand and creative. Tap a station to see where each
                one is already at work.
              </p>
            </div>
          </section>

          <section className="uni-panel p-gallery" aria-label="Our work">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The record</p>
              <h2>
                Experience you can verify.<br />
                <em>Work you can open.</em>
              </h2>
              <p className="uni-lead">Live platforms, built for real people and put to work every day.</p>
            </div>
          </section>

          <section className="uni-panel p-lounge" aria-label="Executive lounge">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The lounge</p>
              <h2>
                Your seat is ready.<br />
                <em>Let&rsquo;s plan what is next.</em>
              </h2>
              <p className="uni-lead">Bring the problem. We will map the system, the timeline and the team to build it.</p>
              <div className="uni-btns">
                <a className="uni-btn uni-btn-solid" href={LINKS.book} data-internal="1">Book a strategy call</a>
              </div>
            </div>
          </section>

          <div className="uni-cta">
            <div className="uni-cta-inner">
              <p className="uni-eyebrow">Start a conversation</p>
              <h2>
                Make the next thing<br />
                <em>work beautifully.</em>
              </h2>
              <p className="uni-lead">
                What is getting in your team&rsquo;s way? Tell us, and we will show you the system that fixes it.
              </p>
              <div className="uni-btns center">
                <a className="uni-btn uni-btn-solid" href={LINKS.book} data-internal="1">Book a strategy call</a>
                <a className="uni-btn uni-btn-ghost" href={LINKS.work} data-internal="1">See our work</a>
              </div>
            </div>
          </div>

          <img
            className="uni-keisha"
            src="/universe/keisha.webp"
            alt="Keisha Solomon, founder of EVOBRAND, gesturing a welcome"
            width="768"
            height="1152"
            decoding="async"
          />

          <div className="uni-pins" />
          <nav className="uni-dots" aria-label="Scenes" />
          <div className="uni-chips" aria-label="Explore" />
          <div className="uni-hint" aria-hidden="true"><span>Scroll to enter</span><i /></div>

          <div className="uni-loader" role="status" aria-live="polite">
            <p className="uni-loader-word">EVOBRAND</p>
            <div className="uni-loader-bar"><i className="uni-loader-fill" /></div>
            <div className="uni-loader-pct">0%</div>
          </div>
        </div>
      </div>
    </div>
  );
}
