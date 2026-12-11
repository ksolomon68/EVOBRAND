import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { getLoadedMotion } from '@/lib/motion.js';

// Phones only (hidden by CSS on wider screens): appears once a visitor is three screens down.
export default function BackToTop() {
  const [on, setOn] = useState(false);
  // The home page is one long scroll-driven scene with its own navigation, so skip it there.
  const home = useLocation().pathname === '/';
  useEffect(() => {
    const onScroll = () => setOn(window.scrollY > window.innerHeight * 3);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const top = () => {
    const lenis = getLoadedMotion()?.lenis;
    if (lenis) lenis.scrollTo(0, { duration: 1.2 });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  if (home) return null;
  return (
    <button type="button" className={`back-to-top${on ? ' is-on' : ''}`} onClick={top} aria-label="Back to top" tabIndex={on ? 0 : -1}>
      <ArrowUp size={20} aria-hidden="true" />
    </button>
  );
}
