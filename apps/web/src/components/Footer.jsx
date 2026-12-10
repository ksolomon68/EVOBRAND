import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Facebook, Instagram, Linkedin, Youtube } from 'lucide-react';

/** A small Christmas tree, for the copyright line during the holidays. */
function HollySprig() {
  return (
    <svg className="site-footer__sprig" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.5 15 8.5 12.8 8.5 16.2 13.5 13.6 13.5 17.5 19.5 6.5 19.5 10.4 13.5 7.8 13.5 11.2 8.5 9 8.5Z"
        fill="currentColor"
      />
      <rect x="10.9" y="19.5" width="2.2" height="2" fill="currentColor" />
      <circle cx="12" cy="2.5" r="1.1" fill="#f2b33d" />
    </svg>
  );
}

const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:5000'
  : window.location.origin;

const SOCIALS = [
  ['Facebook', 'http://facebook.com/evobrandconcepts', Facebook],
  ['LinkedIn', 'https://www.linkedin.com/company/evobrand-concepts/', Linkedin],
  ['Instagram', 'https://www.instagram.com/evobrandconcepts', Instagram],
  ['YouTube', 'https://www.youtube.com/channel/UC8z66n8_seQVY5PjBEDMM7w', Youtube],
];

export default function Footer() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');

  const resetStatus = (delay) => setTimeout(() => {
    setStatus('idle');
    setMessage('');
  }, delay);

  const handleNewsletterSubmit = async (event) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus('error');
      setMessage('Enter a valid email address.');
      resetStatus(5000);
      return;
    }

    setStatus('loading');
    try {
      const response = await fetch(`${API_BASE}/api/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Unable to subscribe.');
      }
      setStatus('success');
      setMessage('You’re on the list.');
      setName('');
      setEmail('');
      resetStatus(4000);
    } catch (error) {
      setStatus('error');
      setMessage(error.message || 'Network error. Try again later.');
      resetStatus(5000);
    }
  };

  // The entrance plays once, when the footer first scrolls into view.
  const footerRef = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = footerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setSeen(true);
        io.disconnect();
      }
    }, { rootMargin: '0px 0px -12% 0px' });
    io.observe(node);
    return () => io.disconnect();
  }, []);

  return (
    <footer ref={footerRef} className={`site-footer sf${seen ? ' is-in' : ''}`}>
      <section className="site-footer__statement sf-cta" aria-labelledby="sf-cta-title">
        <div className="evo-container sf-cta__grid">
          <div className="sf-cta__copy">
            <span className="sf-pill sf-in sf-in--0">
              <span className="sf-pill__dot" aria-hidden="true">
                <svg viewBox="0 0 20 20" fill="none">
                  <g transform="rotate(28 10 10)" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round">
                    <path d="M10 2.6 C10.7 7 13 9.3 17.4 10 C13 10.7 10.7 13 10 17.4 C9.3 13 7 10.7 2.6 10 C7 9.3 9.3 7 10 2.6Z" fill="currentColor" fillOpacity=".22" />
                  </g>
                </svg>
              </span>
              EVOBRAND Concepts
            </span>
            <h2 id="sf-cta-title" className="sf-cta__title">
              <span className="sf-line"><span className="sf-in sf-in--1">Make the next thing</span></span>
              <span className="sf-line"><em className="sf-in sf-in--2">work beautifully.</em></span>
            </h2>
            <p className="sf-cta__sub sf-in sf-in--3">
              Websites, applications and practical AI, designed around how your organization really works.
              Start with a free strategy call.
            </p>
            <Link to="/book-consultation" className="sf-btn sf-in sf-in--4">
              Book a strategy call <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="sf-cta__panel sf-in sf-in--panel" aria-hidden="true">
            <div className="sf-cta__tilt">
              <img src="/projects/optimized/evocore-1024.webp?v=2" alt="" width="1024" height="640" loading="lazy" decoding="async" />
            </div>
          </div>
        </div>
      </section>

      <div className="evo-container sf-main">
        <div className="sf-brand sf-in sf-in--5">
          <Link to="/" className="sf-brand__logo"><img src="/logo-holiday.png" alt="EVOBRAND home" /></Link>
          <p>Every surface of your business, designed to work together.</p>
          <div className="sf-socials">
            {SOCIALS.map(([label, href, Icon]) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (opens in a new tab)`}>
                <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>

        <div className="sf-cols sf-in sf-in--6">
          <nav className="sf-col" aria-label="Explore">
            <p className="sf-col__title">Explore</p>
            <ul>
              <li><Link to="/services">Services</Link></li>
              <li><Link to="/our-work">Our work</Link></li>
              <li><Link to="/how-it-works">Process</Link></li>
              <li><Link to="/about">About</Link></li>
            </ul>
          </nav>
          <nav className="sf-col" aria-label="Resources">
            <p className="sf-col__title">Resources</p>
            <ul>
              <li><Link to="/auditors">Free tools</Link></li>
              <li><Link to="/maintenance-plans">Maintenance plans</Link></li>
              <li><Link to="/resources">Resources</Link></li>
              <li><Link to="/client-portal">Client portal</Link></li>
            </ul>
          </nav>
          <div className="sf-col">
            <p className="sf-col__title">Start here</p>
            <ul>
              <li><a href="mailto:info@evobrand.net">info@evobrand.net<span className="sr-only"> (opens your email application)</span></a></li>
              <li><a href="tel:+12145314427">+1 214-531-4427</a></li>
              <li className="sf-col__note">Dallas–Fort Worth, Texas<br />Serving clients nationwide</li>
            </ul>
          </div>
        </div>

        <form className="sf-news sf-in sf-in--7" onSubmit={handleNewsletterSubmit}>
          <p className="sf-news__title" id="sf-news-title">Useful ideas, occasionally</p>
          <p className="sf-news__sub">Notes on design, AI, and building better systems.</p>
          <label htmlFor="footer-newsletter-name" className="sr-only">Name</label>
          <div className="sf-field">
            <input id="footer-newsletter-name" type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" autoComplete="name" required />
          </div>
          <label htmlFor="footer-newsletter-email" className="sr-only">Email address</label>
          <div className="sf-field">
            <input id="footer-newsletter-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" autoComplete="email" required />
            <button type="submit" className="sf-field__go" aria-label="Subscribe to newsletter" disabled={status === 'loading'}>
              <ArrowUpRight size={17} aria-hidden="true" />
            </button>
          </div>
          <p className={`site-footer__status is-${status}`} aria-live="polite">{message || 'Unsubscribe anytime.'}</p>
        </form>
      </div>

      <div className="sf-art">
        <img className="sf-hand sf-hand--l" src="/footer/hand-l-v1.webp" alt="" width="582" height="290" loading="lazy" decoding="async" />
        <img className="sf-hand sf-hand--r" src="/footer/hand-r-v1.webp" alt="" width="558" height="328" loading="lazy" decoding="async" />
        <div className="sf-legal">
          <span className="site-footer__copyright"><HollySprig /> © {new Date().getFullYear()} EVOBRAND Concepts</span>
          <span>SBE · WBE · MBE certified</span>
          <Link to="/accessibility-statement">Accessibility</Link>
        </div>
        <p className="sf-word" aria-hidden="true">EVOBRAND</p>
      </div>
    </footer>
  );
}
