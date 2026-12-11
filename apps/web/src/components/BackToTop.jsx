import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { getLoadedMotion } from '@/lib/motion.js';

// Phones only (hidden by CSS on wider screens): appears once a visitor is three screens down.
export default function BackToTop() {
  const [on, setOn] = useState(false);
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
  return (
    <button type="button" className={`back-to-top${on ? ' is-on' : ''}`} onClick={top} aria-label="Back to top" tabIndex={on ? 0 : -1}>
      <ArrowUp size={20} aria-hidden="true" />
    </button>
  );
}
