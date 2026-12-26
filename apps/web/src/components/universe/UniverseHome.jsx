import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLoadedMotion } from '@/lib/motion.js';
import { createUniverse } from './universe.js';
import './universe.css';

// The interactive 3D home page. The site header and footer stay as they are;
// this component only fills the page between them.

const LINKS = {
  book: '/book-consultation',
  services: '/services',
  govcon: 'https://evogovcon.com/',
  alliance: 'https://alliance.evobrand.net/',
  core: 'https://evobrand.net/evocore/',
  ai: 'https://evobrandai.com/',
  pivotal: 'https://pivotalvoice.org/',
  vibehyr: 'https://vibehyr.com/',
};

// The four pillars of EVOBRAND ONE, in the order of the workstation pins.
const DISTRICTS = [
  {
    pillar: 'CONNECT',
    name: 'EVOALLIANCE',
    description: 'Connect businesses, strengthen member relationships and build more active professional communities.',
    features: ['Member and relationship management', 'Business networking', 'Community engagement'],
    link: LINKS.alliance,
  },
  {
    pillar: 'COMPETE',
    name: 'EVOGOVCON',
    description: 'Bring contractors, subcontractors and opportunities together in a government contracting ecosystem.',
    features: ['Opportunity discovery', 'Contractor connections', 'Teaming and collaboration'],
    link: LINKS.govcon,
  },
  {
    pillar: 'EVOLVE',
    name: 'EVOBRAND AI',
    description: 'Move beyond AI awareness toward practical implementation, executive education and intelligent workflows.',
    features: ['AI implementation labs', 'Executive education', 'Automation strategy'],
    link: LINKS.ai,
  },
  {
    pillar: 'EXECUTE',
    name: 'EVOCORE',
    description: 'Architect intelligent operational cores with websites, custom software and automation built around real business needs.',
    features: ['Custom software and web development', 'AI-powered automation', 'Digital transformation and accessibility'],
    link: LINKS.core,
  },
];

// Hotspots per scene. x and y are positions inside each image, 0 to 1.
// `district` selects a pillar card, `goto` flies to a scene.
const ITEMS = [
  [],
  [],
  [
    { x: 0.38, y: 0.69, label: 'CONNECT', district: 0 },
    { x: 0.48, y: 0.52, label: 'COMPETE', district: 1 },
    { x: 0.88, y: 0.52, label: 'EVOLVE', district: 2 },
    { x: 0.2, y: 0.65, label: 'EXECUTE', district: 3 },
  ],
  [],
];

export default function UniverseHome() {
  const rootRef = useRef(null);
  const navigate = useNavigate();
  const [district, setDistrict] = useState(0);
  const cb = useRef({});
  cb.current = { setDistrict };

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    return createUniverse(root, {
      items: ITEMS,
      navigate: (href) => navigate(href),
      onDistrict: (n) => cb.current.setDistrict(n),
      scrollTo: (y) => {
        const lenis = getLoadedMotion()?.lenis;
        if (lenis) lenis.scrollTo(y, { duration: 1.4 });
        else window.scrollTo({ top: y, behavior: 'smooth' });
      },
    });
  }, [navigate]);

  const dist = DISTRICTS[district];

  return (
    <div className="uni" ref={rootRef}>
      <div className="uni-track">
        <div className="uni-stage">
          <div className="uni-vignette" aria-hidden="true" />
          <div className="uni-grain" aria-hidden="true" />

          <section className="uni-panel p-universe" aria-label="Arrival">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The EVOBRAND universe</p>
              <h1>
                We build<br />
                what&rsquo;s <em>next.</em>
              </h1>
              <p className="uni-lead">
                Technology that connects people, powers operations and transforms the way business works.
              </p>
              <div className="uni-btns">
                <button className="uni-btn uni-btn-solid" type="button" data-goto="1">Enter the universe</button>
                <button className="uni-btn uni-btn-ghost" type="button" data-goto="3">Let&rsquo;s build together</button>
              </div>
            </div>
            <button className="uni-next" type="button" data-goto="1">Scroll to explore <span aria-hidden="true">&darr;</span></button>
          </section>

          <section className="uni-panel p-approach" aria-label="Approach">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The approach</p>
              <h2>
                Enter a more<br />
                <em>intelligent world.</em>
              </h2>
              <p className="uni-lead">
                Welcome to EVOBRAND. I&rsquo;m Keisha, founder and CEO of EVOBRAND. Explore how we connect technology, people
                and opportunity to build intelligent businesses.
              </p>
              <div className="uni-btns">
                <button className="uni-btn uni-btn-solid" type="button" data-goto="2">Enter the Intelligence Center</button>
              </div>
            </div>
            <button className="uni-next" type="button" data-goto="2">Continue inside <span aria-hidden="true">&darr;</span></button>
          </section>

          <section className="uni-panel p-intel" aria-label="The Intelligence Center">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The Intelligence Center</p>
              <h2>
                One ecosystem.<br />
                <em>Endless possibilities.</em>
              </h2>
              <p className="uni-lead">Select a workstation to explore the four pillars of EVOBRAND ONE.</p>
              <div className="uni-speaker" aria-hidden="true">
                <span className="uni-speaker-face" style={{ backgroundImage: 'url(/universe/team-javon.webp)', backgroundPosition: '67% 1%' }} />
                <p className="uni-speaker-says"><b>Javon, Content Strategist</b>Pick a workstation and I&rsquo;ll show you how we tell your story across every channel.</p>
              </div>
              <article className="uni-district" aria-live="polite">
                <p className="uni-eyebrow">{dist.pillar} / district</p>
                <h3>{dist.name}</h3>
                <p className="uni-district-desc">{dist.description}</p>
                <ul>
                  {dist.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                {dist.internal ? (
                  <a className="uni-btn uni-btn-solid" href={dist.link} data-internal="1">Visit {dist.name}</a>
                ) : (
                  <a className="uni-btn uni-btn-solid" href={dist.link} target="_blank" rel="noopener noreferrer">Visit {dist.name}</a>
                )}
              </article>
            </div>
            <button className="uni-next" type="button" data-goto="3">Continue to the lounge <span aria-hidden="true">&darr;</span></button>
          </section>

          <section className="uni-panel p-lounge" aria-label="The Executive Lounge">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The executive lounge</p>
              <h2>
                Your future<br />
                starts <em>here.</em>
              </h2>
              <p className="uni-lead">Bring your challenge. We&rsquo;ll help you architect an intelligent solution.</p>
              <div className="uni-speaker" aria-hidden="true">
                <span className="uni-speaker-face" style={{ backgroundImage: 'url(/universe/team-ethan.webp)', backgroundPosition: '30% 1%' }} />
                <p className="uni-speaker-says"><b>Ethan, Project Manager</b>Pull up a chair and tell us what you&rsquo;re building. I&rsquo;ll keep every step on track.</p>
              </div>
              <div className="uni-btns">
                <a className="uni-btn uni-btn-solid" href={LINKS.book} data-internal="1">Book a consultation</a>
              </div>
              <p className="uni-creds">EVOBRAND CONCEPTS, LLC &middot; MBE / SBE / WBE &middot; SAM.gov registered</p>
            </div>
            <button className="uni-next" type="button" data-goto="4">Continue to the live demos <span aria-hidden="true">&darr;</span></button>
          </section>

          <section className="uni-panel p-hall" aria-label="The demo hall">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The demo hall</p>
              <h2>
                See it working.<br />
                <em>Open a live portal.</em>
              </h2>
              <p className="uni-lead">Thirteen working portals built for real industries. Keep scrolling and they fly in.</p>
            </div>
            <a className="uni-next" href="#live-demos">Explore the live demos <span aria-hidden="true">&darr;</span></a>
          </section>

          <figure className="uni-keisha" data-scene="1">
            <img
              src="/universe/keisha-ai.webp"
              alt="Keisha Solomon, founder and CEO of EVOBRAND, welcoming visitors"
              width="760"
              height="1140"
              decoding="async"
            />
            <p className="uni-says">So glad you&rsquo;re here! Come see what we&rsquo;re building.</p>
            <figcaption>
              <strong>KEISHA</strong>
              <span>Founder / CEO</span>
            </figcaption>
          </figure>

          <figure className="uni-keisha uni-javon" data-scene="2">
            <img
              src="/universe/team-javon.webp"
              alt="Javon Solomon, EVOBRAND content strategist, gesturing toward the workstations"
              width="582"
              height="1140"
              decoding="async"
            />
            <p className="uni-says">I&rsquo;m Javon, content strategist here. Pick a workstation and I&rsquo;ll show you how we tell your story across every channel.</p>
            <figcaption>
              <strong>JAVON</strong>
              <span>Content Strategist</span>
            </figcaption>
          </figure>

          <figure className="uni-keisha uni-ethan" data-scene="3">
            <img
              src="/universe/team-ethan.webp"
              alt="Ethan, EVOBRAND project manager, welcoming visitors to the meeting table"
              width="626"
              height="1140"
              decoding="async"
            />
            <p className="uni-says">I&rsquo;m Ethan, project manager. Pull up a chair and tell us what you&rsquo;re building. I&rsquo;ll keep every step on track.</p>
            <figcaption>
              <strong>ETHAN</strong>
              <span>Project Manager</span>
            </figcaption>
          </figure>

          <div className="uni-pins" />
          <nav className="uni-dots" aria-label="Chapters" />
          <div className="uni-chips" aria-label="Explore" />
          <button className="uni-motion" type="button" aria-pressed="false">Pause motion</button>

          <div className="uni-loader" role="status" aria-live="polite">
            <span className="route-curtain__mark">
              <span className="route-curtain__ring" />
              <img src="/favicon.png?v=2027" width="256" height="256" alt="EVOBRAND" />
            </span>
            <div className="uni-loader-bar"><i className="uni-loader-fill" /></div>
            <div className="uni-loader-pct">0%</div>
          </div>
        </div>
      </div>

    </div>
  );
}
