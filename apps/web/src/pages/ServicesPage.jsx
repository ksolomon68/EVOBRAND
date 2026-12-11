import React from 'react';
import { Wrench, MonitorSmartphone } from 'lucide-react';
import SEO from '@/components/SEO.jsx';
import { SERVICES, SERVICE_GROUPS } from '@/data/services.js';
import { CtaBand, InnerHero, LinkCards, SplitSection, StepList } from '@/components/inner/InnerKit.jsx';
import { ButtonLink } from '@/components/system/Section.jsx';

const IMG = '/projects/optimized';

const cardFor = (s) => ({
  to: `/services/${s.slug}`,
  icon: s.icon,
  meta: `From ${s.pricing[0].price} · ${s.timeline}`,
  title: s.title,
  body: s.description,
  cta: 'Explore the service',
});

// Extra cards shown under a group, beyond the priced services.
const EXTRAS = {
  websites: [
    { to: '/maintenance-plans', icon: Wrench, meta: 'From $129/mo', title: 'Maintenance plans', body: 'Updates, security scans, uptime monitoring and support hours, every month.', cta: 'Compare plans' },
  ],
  applications: [
    { to: '/free-demo-portal', icon: MonitorSmartphone, meta: 'Free', title: 'Free demo portal', body: 'Share your logo and what you need. We build a live, customized demo portal for you to review.', cta: 'Request a demo' },
  ],
};

const PROCESS = [
  { title: 'Understand the work', body: 'We map the goal, the people involved, and the friction getting in their way.' },
  { title: 'Set the direction', body: 'We turn the problem into a clear scope, visual direction, milestones, and measures of success.' },
  { title: 'Build in the open', body: 'You see the work as it develops, respond at the right moments, and launch with shared confidence.' },
];

export default function ServicesPage() {
  return (
    <>
      <SEO
        title="Services | Websites, Custom AI Applications, Video & Accessibility"
        description="EVOBRAND builds websites and portals, custom AI applications, document automation, AI visual content and video, and WCAG accessibility. In business since 1999, with transparent pricing."
        keywords="AI services, custom AI development, AI video production, intelligent document generation, WCAG accessibility, AI visual content, web development Ellis County"
        canonical="https://evobrand.net/services"
        structuredData={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          itemListElement: SERVICES.map((s, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `https://evobrand.net/services/${s.slug}`,
            name: s.title,
          })),
        }}
      />

      <InnerHero
        crumbs={[{ label: 'Services' }]}
        label="Services"
        lead="Start with the problem."
        emphasis="Build the right system."
        intro="Websites, custom applications, AI workflows and creative work, planned and built by an experienced team. Strategy, design and technology stay connected, so the finished work is useful, not merely impressive."
        actions={[
          { to: '/book-consultation', label: 'Book a strategy call', cta: 'services-hero-call' },
          { to: '/free-demo-portal', label: 'Get a free demo portal', cta: 'services-hero-demo' },
        ]}
        cards={[
          { src: `${IMG}/chambercore-1024.webp`, alt: 'ChamberCore platform home page', label: 'ChamberCore', title: 'Membership and operations platform', to: '/our-work' },
          { src: `${IMG}/evogovcon-1024.webp`, alt: 'EVOGOVCON government contracting platform', label: 'EVOGOVCON', title: 'Government contracting ecosystem', to: '/our-work' },
        ]}
        jumps={[
          ...SERVICE_GROUPS.map((g) => ({ href: `#${g.id}`, label: g.label })),
          { href: '#nonprofits', label: 'Nonprofits' },
          { href: '#process', label: 'How we engage' },
        ]}
      />

      {SERVICE_GROUPS.map((group, i) => (
        <SplitSection
          key={group.id}
          id={group.id}
          tone={i % 2 ? 'slate' : 'ink'}
          label={`${group.index} · ${group.label}`}
          lead={group.lead}
          emphasis={group.emphasis}
          intro={group.body}
        >
          <LinkCards
            columns={2}
            items={[
              ...SERVICES.filter((s) => s.group === group.label).map(cardFor),
              ...(EXTRAS[group.id] || []),
            ]}
          />
        </SplitSection>
      ))}

      <SplitSection
        id="nonprofits"
        tone="slate"
        label="Nonprofit mission growth"
        lead="Connect search"
        emphasis="to mission impact."
        intro="Support for eligible nonprofits, from Google Ad Grant readiness through launch and ongoing growth."
      >
        <LinkCards columns={2} items={[{ to: '/google-ad-grants', icon: MonitorSmartphone, title: 'Google Ad Grants for Nonprofits', body: 'Connect up to $10,000 per month in Google Search advertising to donors, volunteers and program participants.', cta: 'Explore the service' }, { to: '/google-ad-grants#assessment', icon: Wrench, title: 'Free readiness assessment', body: 'Get a preliminary eligibility screen, website and tracking readiness, and practical next steps.', cta: 'Check your nonprofit’s eligibility' }]} />
      </SplitSection>

      <SplitSection
        id="process"
        tone="deep"
        label="Working together"
        lead="Clear steps."
        emphasis="Shared visibility."
        intro="Every engagement follows the same rhythm, whatever we are building."
        aside={<ButtonLink to="/how-it-works" variant="secondary">See the full process</ButtonLink>}
      >
        <StepList steps={PROCESS} />
      </SplitSection>

      <CtaBand
        label="Not sure where to start?"
        lead="Bring the problem."
        emphasis="We will find the service."
        intro="Most projects touch more than one of these. A thirty-minute call is usually enough to map where to begin and what it will take."
        secondary={{ to: '/auditor', label: 'Run the free brand audit', cta: 'services-band-audit' }}
      />
    </>
  );
}
