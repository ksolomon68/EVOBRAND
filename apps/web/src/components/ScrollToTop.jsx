import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getLoadedMotion } from '@/lib/motion.js';

const HEADER_OFFSET = 96;

/**
 * New page: start at the top. Link with a hash (from the menu, e.g.
 * /#live-demos): scroll to that section once it has rendered.
 * Lazy routes may take a moment, so it retries for about a second.
 */
const ScrollToTop = () => {
  const { pathname, hash, key } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return undefined;
    }
    let tries = 0;
    let frame;
    let settle;
    const go = (el, duration) => {
      const lenis = getLoadedMotion()?.lenis;
      if (lenis) {
        lenis.resize();
        lenis.scrollTo(el, { offset: -HEADER_OFFSET, duration, force: true });
      }
      else window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET);
    };
    const seek = () => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (!el) {
        if (tries++ < 60) frame = requestAnimationFrame(seek);
        return;
      }
      go(el, 1.1);
      // Content above can still grow while it loads (the home universe does),
      // which leaves the target short; once things settle, correct the landing.
      let fixes = 0;
      const check = () => {
        const off = el.getBoundingClientRect().top - HEADER_OFFSET;
        if (Math.abs(off) > 4 && fixes++ < 3) {
          const y = window.scrollY + off;
          const lenis = getLoadedMotion()?.lenis;
          if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); }
          window.scrollTo({ top: y, behavior: 'instant' });
          settle = setTimeout(check, 900);
        }
      };
      settle = setTimeout(check, 1400);
    };
    frame = requestAnimationFrame(seek);
    return () => { cancelAnimationFrame(frame); clearTimeout(settle); };
  }, [pathname, hash, key]);

  return null;
};

export default ScrollToTop;
