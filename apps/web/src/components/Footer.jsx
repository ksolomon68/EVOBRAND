import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Facebook, Instagram, Linkedin, Youtube } from 'lucide-react';

/** A small holly sprig, for the copyright line during the holidays. */
function HollySprig() {
  return (
    <svg className="site-footer__sprig" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 14c-2.5-4-6.5-5-9-3 1 3 4.5 5 9 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 14c2.5-4 6.5-5 9-3-1 3-4.5 5-9 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="10.5" cy="17" r="1.4" fill="#c0392b" />
      <circle cx="13.5" cy="17.6" r="1.4" fill="#c0392b" />
      <circle cx="12" cy="19.2" r="1.4" fill="#c0392b" />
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

  return (
    <footer className="site-footer">
      <div className="evo-container">
        <div className="site-footer__statement">
          <p className="evo-eyebrow">EVOBRAND Concepts</p>
          <h2>Make the next thing<br /><em>work beautifully.</em></h2>
          <Link to="/book-consultation" className="evo-btn evo-btn--primary">
            Book a strategy call <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>

        <div className="site-footer__grid">
          <div className="site-footer__brand">
            <Link to="/"><img src="/logo-holiday.png" alt="EVOBRAND home" /></Link>
            <p>Websites, applications, and practical AI workflows, designed around how your organization really works.</p>
            <div className="site-footer__socials">
              {SOCIALS.map(([label, href, Icon]) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (opens in a new tab)`}>
                  <Icon size={17} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          <nav className="site-footer__links" aria-label="Footer">
            <p className="site-footer__label">Explore</p>
            <Link to="/services">Services</Link>
            <Link to="/our-work">Our work</Link>
            <Link to="/how-it-works">Process</Link>
            <Link to="/about">About</Link>
            <Link to="/auditors">Free tools</Link>
            <Link to="/maintenance-plans">Maintenance plans</Link>
            <Link to="/resources">Resources</Link>
          </nav>

          <div className="site-footer__contact">
            <p className="site-footer__label">Start here</p>
            <a href="mailto:info@evobrand.net">
              info@evobrand.net<span className="sr-only"> (opens your email application)</span>
            </a>
            <a href="tel:+12145314427">+1 214-531-4427</a>
            <p>Dallas–Fort Worth, Texas<br />Serving clients nationwide</p>
            <Link to="/client-portal">Client portal <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>

          <div className="site-footer__newsletter">
            <p className="site-footer__label">Useful ideas, occasionally</p>
            <p>Notes on design, AI, and building better systems.</p>
            <form onSubmit={handleNewsletterSubmit}>
              <label htmlFor="footer-newsletter-name" className="sr-only">Name</label>
              <input id="footer-newsletter-name" type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" autoComplete="name" required />
              <label htmlFor="footer-newsletter-email" className="sr-only">Email address</label>
              <div className="site-footer__email-row">
                <input id="footer-newsletter-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" autoComplete="email" required />
                <button type="submit" aria-label="Subscribe to newsletter" disabled={status === 'loading'}>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
              </div>
              <p className={`site-footer__status is-${status}`} aria-live="polite">{message}</p>
            </form>
          </div>
        </div>

        <div className="site-footer__bottom">
          <span className="site-footer__copyright"><HollySprig /> © {new Date().getFullYear()} EVOBRAND Concepts</span>
          <span>SBE · WBE · MBE certified</span>
          <Link to="/accessibility-statement">Accessibility</Link>
        </div>
      </div>
    </footer>
  );
}
