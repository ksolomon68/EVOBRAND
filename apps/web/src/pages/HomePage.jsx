import React from 'react';
import SEO from '@/components/SEO.jsx';
import UniverseHome from '@/components/universe/UniverseHome.jsx';
import DemoVortex from '@/components/work/DemoVortex.jsx';
import { DASHBOARD_DEMOS } from '@/data/work.js';

// Home page: the interactive 3D experience, then the live demos spiral. The
// universe ends in the demo hall and the spiral fades in over that same frame. The site header and footer are
// rendered by App.jsx around this page and are not part of it.

export default function HomePage() {
  return (
    <>
      <SEO
        title="Websites, AI & Automation for Your Business"
        description="EVOBRAND builds websites, custom applications, and practical AI workflows for businesses and organizations. Based in the Dallas–Fort Worth area. Serving clients nationwide."
        canonical="https://evobrand.net/"
      />
      <UniverseHome />
      <section aria-label="Live demos">
        <DemoVortex
          demos={DASHBOARD_DEMOS}
          backdrop="/universe/demos-hall.webp"
          backdropSmall="/universe/demos-hall-m.webp"
          backdropZoom={1.1}
          minimal
          fadeIn
          anchorId="live-demos"
          className="vx--home"
        />
      </section>
    </>
  );
}
