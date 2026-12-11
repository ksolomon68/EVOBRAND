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
    name: 'EVOBRAND CONCEPTS',
    description: 'Architect intelligent operational cores with websites, custom software and automation built around real business needs.',
    features: ['Custom software and web development', 'AI-powered automation', 'Digital transformation and accessibility'],
    link: LINKS.services,
    internal: true,
  },
];

const PROJECTS = [
  ['EVOALLIANCE', 'Member engagement', 'An intelligent business network connecting entrepreneurs, executives and partners through capability matching.', LINKS.alliance],
  ['EVOGOVCON', 'Contracting intelligence', 'Connecting primes, subcontractors and workers through a government contracting platform.', LINKS.govcon],
  ['EVOCORE', 'Intelligent operations', 'An operational core concept for integrating business workflows and digital tools.', LINKS.core],
  ['EVOBRAND AI', 'AI implementation', 'Practical AI education, implementation labs and intelligent workflow transformation.', LINKS.ai],
  ['Vibe Hyr', 'Connected experiences', 'A platform designed for personal, educator and business experiences.', LINKS.vibehyr],
  ['Pivotal Voice', 'Civic media', 'A civic media platform focused on community conversations.', LINKS.pivotal],
];

// Hotspots per scene. x and y are positions inside each image, 0 to 1.
// `district` selects a pillar card, `exhibit` opens a project, `goto` flies to a scene.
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
  [
    { x: 0.22, y: 0.63, label: PROJECTS[0][0], sub: 'Explore exhibit', exhibit: 0 },
    { x: 0.38, y: 0.54, label: PROJECTS[1][0], sub: 'Explore exhibit', exhibit: 1 },
    { x: 0.52, y: 0.46, label: PROJECTS[2][0], sub: 'Explore exhibit', exhibit: 2 },
    { x: 0.82, y: 0.54, label: PROJECTS[3][0], sub: 'Explore exhibit', exhibit: 3 },
    { x: 0.9, y: 0.57, label: PROJECTS[4][0], sub: 'Explore exhibit', exhibit: 4 },
    { x: 0.56, y: 0.76, label: PROJECTS[5][0], sub: 'Explore exhibit', exhibit: 5 },
  ],
];

export default function UniverseHome() {
  const rootRef = useRef(null);
  const dialogRef = useRef(null);
  const navigate = useNavigate();
  const [district, setDistrict] = useState(0);
  const [exhibit, setExhibit] = useState(null);
  const cb = useRef({});
  cb.current = { setDistrict, setExhibit };

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    return createUniverse(root, {
      items: ITEMS,
      navigate: (href) => navigate(href),
      onDistrict: (n) => cb.current.setDistrict(n),
      onExhibit: (n) => cb.current.setExhibit(n),
      scrollTo: (y) => {
        const lenis = getLoadedMotion()?.lenis;
        if (lenis) lenis.scrollTo(y, { duration: 1.4 });
        else window.scrollTo({ top: y, behavior: 'smooth' });
      },
    });
  }, [navigate]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (exhibit != null && !d.open && typeof d.showModal === 'function') d.showModal();
    if (exhibit == null && d.open) d.close();
  }, [exhibit]);

  const dist = DISTRICTS[district];
  const proj = exhibit != null ? PROJECTS[exhibit] : null;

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
                Welcome to EVOBRAND. I&rsquo;m Keisha AI, your digital guide. Explore how we connect technology, people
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
              <div className="uni-btns">
                <a className="uni-btn uni-btn-solid" href={LINKS.book} data-internal="1">Book a consultation</a>
              </div>
              <p className="uni-creds">EVOBRAND CONCEPTS, LLC &middot; MBE / SBE / WBE &middot; SAM.gov registered</p>
            </div>
            <button className="uni-next" type="button" data-goto="4">Explore the innovation gallery <span aria-hidden="true">&darr;</span></button>
          </section>

          <section className="uni-panel p-gallery" aria-label="The Innovation Gallery">
            <div className="uni-panel-inner">
              <p className="uni-eyebrow">The innovation gallery</p>
              <h2>
                Real problems.<br />
                <em>Intelligent solutions.</em>
              </h2>
              <p className="uni-lead">Select an exhibit to discover the platforms we are building.</p>
              <div className="uni-btns">
                <a className="uni-btn uni-btn-solid" href={LINKS.book} data-internal="1">Book a consultation</a>
              </div>
            </div>
            <button className="uni-next" type="button" data-goto="0">Return to the universe <span aria-hidden="true">&uarr;</span></button>
          </section>

          <figure className="uni-keisha">
            <img
              src="/universe/keisha-ai.webp"
              alt="Keisha AI, digital twin of EVOBRAND founder Keisha Solomon, welcoming visitors"
              width="760"
              height="1140"
              decoding="async"
            />
            <figcaption>
              <strong>KEISHA <em>AI</em></strong>
              <span>Your digital welcome host</span>
            </figcaption>
          </figure>

          <div className="uni-pins" />
          <nav className="uni-dots" aria-label="Chapters" />
          <div className="uni-chips" aria-label="Explore" />
          <button className="uni-motion" type="button" aria-pressed="false">Pause motion</button>

          <div className="uni-loader" role="status" aria-live="polite">
            <span className="route-curtain__mark">
              <span className="route-curtain__ring" />
              <img src="/favicon.png" width="256" height="256" alt="EVOBRAND" />
            </span>
            <div className="uni-loader-bar"><i className="uni-loader-fill" /></div>
            <div className="uni-loader-pct">0%</div>
          </div>
        </div>
      </div>

      <dialog ref={dialogRef} className="uni-dialog" onClose={() => setExhibit(null)} aria-labelledby="uni-dlg-title">
        <button className="uni-dialog-x" type="button" aria-label="Close project" onClick={() => setExhibit(null)}>&times;</button>
        <p className="uni-eyebrow">Project showcase</p>
        <h2 id="uni-dlg-title">{proj ? proj[0] : ''}</h2>
        <p className="uni-lead">{proj ? proj[2] : ''}</p>
        {proj && (
          <a className="uni-btn uni-btn-solid" href={proj[3]} target="_blank" rel="noopener noreferrer">Visit project</a>
        )}
      </dialog>
    </div>
  );
}
