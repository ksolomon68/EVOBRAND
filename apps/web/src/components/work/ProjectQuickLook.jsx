import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Monitor,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop', icon: Monitor, width: '100%' },
  { id: 'tablet', label: 'Tablet', icon: Tablet, width: '768px' },
  { id: 'mobile', label: 'Mobile', icon: Smartphone, width: '390px' },
];

/**
 * Interactive Project Quick-Look Theater (inspired by Contra & Slash display cases):
 * - Keeps visitors on evobrand.net while exploring case details, highlights, and previews.
 * - Switches between high-res Screenshot mode and an interactive Live Sandbox iframe
 *   with Desktop / Tablet / Mobile viewport controls.
 * - Supports keyboard navigation (Esc to close, ← / → to cycle projects).
 */
export default function ProjectQuickLook({ project, projects = [], onSelect, onClose }) {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState('preview'); // 'preview' | 'live'
  const [viewport, setViewport] = useState('desktop');
  const [copied, setCopied] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const currentIndex = project ? projects.findIndex((p) => p.id === project.id && p.title === project.title) : -1;
  const hasSiblings = projects.length > 1 && currentIndex !== -1;

  useEffect(() => {
    setMode('preview');
    setViewport('desktop');
    setIframeLoaded(false);
    setCopied(false);
  }, [project?.id, project?.title]);

  useEffect(() => {
    if (!project) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (hasSiblings && e.key === 'ArrowRight') {
        e.preventDefault();
        onSelect(projects[(currentIndex + 1) % projects.length]);
      } else if (hasSiblings && e.key === 'ArrowLeft') {
        e.preventDefault();
        onSelect(projects[(currentIndex - 1 + projects.length) % projects.length]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [project, hasSiblings, currentIndex, projects, onSelect, onClose]);

  if (typeof document === 'undefined') return null;

  const handleCopy = async () => {
    if (!project?.link) return;
    try {
      await navigator.clipboard.writeText(project.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const cleanHost = project?.link
    ? project.link.replace(/^https?:\/\//, '').replace(/\/$/, '')
    : 'evobrand.net';

  return createPortal(
    <AnimatePresence>
      {project && (
        <motion.div
          className="work-theater"
          role="dialog"
          aria-modal="true"
          aria-labelledby="work-theater-title"
          initial={reduce ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
        >
          <div className="work-theater__backdrop" onClick={onClose} aria-hidden="true" />

          <motion.div
            className="work-theater__dialog"
            initial={reduce ? false : { opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Top browser / control bar */}
            <header className="work-theater__topbar">
              <div className="work-theater__chrome">
                <span className="work-theater__dots" aria-hidden="true">
                  <i /><i /><i />
                </span>
                <span className="work-theater__url" title={project.link || ''}>
                  <span className="work-theater__live-dot" aria-hidden="true" />
                  {cleanHost}
                </span>
                {project.link && (
                  <button
                    type="button"
                    className="work-theater__icon-btn"
                    onClick={handleCopy}
                    aria-label="Copy live URL"
                    title="Copy live URL"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copied ? 'Copied' : 'Copy URL'}</span>
                  </button>
                )}
              </div>

              {project.link && (
                <div className="work-theater__modes" role="group" aria-label="Preview mode">
                  <button
                    type="button"
                    className={mode === 'preview' ? 'is-active' : ''}
                    onClick={() => setMode('preview')}
                  >
                    <ImageIcon size={14} aria-hidden="true" />
                    <span>Showcase</span>
                  </button>
                  <button
                    type="button"
                    className={mode === 'live' ? 'is-active' : ''}
                    onClick={() => setMode('live')}
                  >
                    <Eye size={14} aria-hidden="true" />
                    <span>Interactive Live View</span>
                  </button>
                </div>
              )}

              <div className="work-theater__nav">
                {mode === 'live' && (
                  <div className="work-theater__viewports" role="group" aria-label="Viewport size">
                    {VIEWPORTS.map((vp) => {
                      const Icon = vp.icon;
                      return (
                        <button
                          key={vp.id}
                          type="button"
                          className={viewport === vp.id ? 'is-active' : ''}
                          onClick={() => setViewport(vp.id)}
                          aria-label={`${vp.label} viewport`}
                          title={vp.label}
                        >
                          <Icon size={15} />
                        </button>
                      );
                    })}
                  </div>
                )}

                {hasSiblings && (
                  <div className="work-theater__pager">
                    <button
                      type="button"
                      onClick={() => onSelect(projects[(currentIndex - 1 + projects.length) % projects.length])}
                      aria-label="Previous project"
                      title="Previous (←)"
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <span>
                      {String(currentIndex + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelect(projects[(currentIndex + 1) % projects.length])}
                      aria-label="Next project"
                      title="Next (→)"
                    >
                      <ArrowRight size={16} />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="work-theater__close"
                  onClick={onClose}
                  aria-label="Close project preview"
                >
                  <X size={18} />
                </button>
              </div>
            </header>

            {/* Main split: visual stage + editorial case dossier */}
            <div className="work-theater__body">
              <div className="work-theater__stage">
                {mode === 'preview' || !project.link ? (
                  <div className="work-theater__still">
                    <img src={project.image} alt={`${project.title} preview`} />
                    {project.link && (
                      <button
                        type="button"
                        className="work-theater__try-live"
                        onClick={() => setMode('live')}
                      >
                        <Sparkles size={15} aria-hidden="true" />
                        Try interactive live preview inside page
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="work-theater__sandbox">
                    <div
                      className={`work-theater__frame-wrap is-${viewport}`}
                      style={{ maxWidth: VIEWPORTS.find((v) => v.id === viewport)?.width || '100%' }}
                    >
                      {!iframeLoaded && (
                        <div className="work-theater__loading" aria-live="polite">
                          Loading live interactive preview of <strong>{cleanHost}</strong>…
                        </div>
                      )}
                      <iframe
                        src={project.link}
                        title={`${project.title} live preview`}
                        className="work-theater__iframe"
                        onLoad={() => setIframeLoaded(true)}
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                      />
                    </div>
                    <p className="work-theater__sandbox-note">
                      Interacting live with <strong>{cleanHost}</strong>. If the host restricts embedded frames,{' '}
                      <a href={project.link} target="_blank" rel="noopener noreferrer">
                        open full screen in a new tab <ExternalLink size={12} aria-hidden="true" />
                      </a>.
                    </p>
                  </div>
                )}
              </div>

              <aside className="work-theater__dossier">
                <div className="work-theater__dossier-main">
                  <p className="work-card__meta">
                    {project.category || 'Platform'} · {project.industry || 'Digital System'}
                  </p>
                  <h2 id="work-theater-title" className="work-theater__title">
                    {project.title}
                  </h2>
                  {project.subtitle && (
                    <p className="work-theater__subtitle">{project.subtitle}</p>
                  )}
                  <p className="work-theater__desc">{project.description}</p>

                  {project.highlights?.length > 0 && (
                    <div className="work-theater__highlights">
                      <p className="work-theater__section-label">Key capabilities & outcomes</p>
                      <ul className="work-card__chips">
                        {project.highlights.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="work-theater__actions">
                  {project.link && (
                    <a
                      href={project.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="evo-btn evo-btn--primary work-theater__cta"
                    >
                      Visit live platform <ArrowUpRight size={16} aria-hidden="true" />
                      <span className="sr-only"> (opens in new tab)</span>
                    </a>
                  )}
                  <Link
                    to="/free-demo-portal"
                    onClick={onClose}
                    className="evo-btn evo-btn--secondary work-theater__cta"
                  >
                    Request a similar demo
                  </Link>
                </div>
              </aside>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
