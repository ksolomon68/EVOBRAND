import React from 'react';
import SEO from '@/components/SEO.jsx';
import HQHero from '@/components/hq/HQHero.jsx';
import UniverseHome from '@/components/universe/UniverseHome.jsx';

// Home page: the HQ tour hero, then the interactive 3D universe. The site header and footer are
// rendered by App.jsx around this page and are not part of it.

export default function HomePage() {
  return (
    <>
      <SEO
        title="Websites, AI & Automation for Your Business"
        description="EVOBRAND builds websites, custom applications, and practical AI workflows for businesses and organizations. Based in the Dallas–Fort Worth area. Serving clients nationwide."
        canonical="https://evobrand.net/"
      />
      <HQHero />
      <UniverseHome />
    </>
  );
}
