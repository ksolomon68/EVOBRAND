import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import './bolt.css';

// Bolt, the EVOBRAND AI Concierge. Replaces the earlier FAQ chat widget.
//
// Bolt slides in and waves on arrival, shows the greeting, and opens into a
// conversational panel when clicked. Replies come from a guided knowledge set
// (the same facts the old assistant used, plus the platforms and certifications).
// To connect a live AI later, set VITE_BOLT_ENDPOINT to a URL that accepts
// POST {message} and returns {reply}. Without it, Bolt answers from the guide.

const GREETING =
  "Hi! I'm Bolt, your EVOBRAND AI Concierge. Ready to unbox your digital future? Let me show you around.";
const ENDPOINT = import.meta.env.VITE_BOLT_ENDPOINT || '';
const WHATSAPP_NUMBER = '12145314427';
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hi, I'm on the EVOBRAND site and need help beyond what Bolt could answer.",
)}`;

const LINKS = {
  book: { label: 'Book a strategy call', href: '/book-consultation', internal: true },
  services: { label: 'Services', href: '/services', internal: true },
  work: { label: 'Our work', href: '/our-work', internal: true },
  portal: { label: 'Client portal', href: '/client-portal', internal: true },
  govcon: { label: 'EVOGOVCON', href: 'https://evogovcon.com/' },
  alliance: { label: 'EVOALLIANCE', href: 'https://alliance.evobrand.net/' },
  core: { label: 'EVOCORE', href: 'https://evobrand.net/evocore/' },
  ai: { label: 'EVOBRAND AI', href: 'https://evobrandai.com/' },
  pivotal: { label: 'Pivotal Voice', href: 'http://pivotalvoice.org/' },
  whatsapp: { label: 'Chat on WhatsApp', href: WHATSAPP_URL },
};

const ANSWERS = {
  build: {
    t: 'EVOBRAND builds websites, custom applications, client portals, and AI-powered workflows for government agencies, corporations and nonprofits. Everything is designed to make your business easier to run, and easier for customers to choose.',
    l: ['services', 'book'],
  },
  platforms: {
    t: 'Here are the platforms already at work. Tap one to open it.',
    l: ['alliance', 'govcon', 'core', 'ai', 'pivotal'],
  },
  cert: {
    t: 'EVOBRAND Concepts LLC is SBE, WBE and MBE certified, with 25+ years of experience.',
    l: ['govcon', 'book'],
  },
  who: {
    t: 'EVOBRAND was founded by Keisha Solomon, a digital strategist with 25+ years of building websites, portals and automation. The team is based in the Dallas to Fort Worth area and serves clients nationwide.',
    l: ['work'],
  },
  cost: {
    t: "Every project is scoped individually based on your goals, timeline, and complexity. There is no one-size-fits-all pricing. Book a free strategy call and you will get a clear picture within 24 hours.",
    l: ['book'],
  },
  portals: {
    t: "A custom dashboard or portal is a core strength. EVOBRAND has built workforce portals, membership platforms, operations dashboards, and AI-assisted client portals. You can see live work on the Our work page.",
    l: ['work', 'book'],
  },
  gov: {
    t: 'Yes. EVOBRAND has deep experience with nonprofits, chambers of commerce, workforce development programs, and government contracting platforms like EVOGOVCON.',
    l: ['govcon', 'book'],
  },
  start: {
    t: "Book a strategy call. You will talk through your goals, walk through the options, and leave with a no-pressure roadmap. It is free and there is no commitment.",
    l: ['book'],
  },
  ai: {
    t: 'Yes. EVOBRAND builds custom AI workflows, document automation, AI-powered chatbots, and intelligent portals. If your team repeats manual tasks, there is probably a system that can take them over.',
    l: ['ai', 'book'],
  },
  timeline: {
    t: 'Simple websites typically launch in 2 to 4 weeks. Custom applications and portals range from 6 to 16 weeks depending on scope. You get a clear timeline during scoping.',
    l: ['book'],
  },
  clientportal: {
    t: 'Every client gets a private portal to track project progress, review deliverables, sign agreements, and message the project team, all in one place.',
    l: ['portal'],
  },
  contact: {
    t: 'You can reach the team at ks@evobrand.net or 214-531-4427. Or book a strategy call and tell us what is getting in your way.',
    l: ['book', 'whatsapp'],
  },
  fallback: {
    t: 'I can point you to the right place. Ask about what we build, our platforms, certifications, pricing, timelines, or how to reach us. Or book a strategy call and a person will follow up.',
    l: ['book', 'services', 'whatsapp'],
  },
};

const CHIPS = [
  ['Show me around', 'tour'],
  ['What do you build?', 'build'],
  ['See the platforms', 'platforms'],
  ['Are you certified?', 'cert'],
  ['Talk to the team', 'contact'],
];

// Ordered: the first pattern that matches wins.
const RULES = [
  [/(show|tour|around)/, 'tour'],
  [/(certif|sbe|wbe|mbe|minority|women|small business|eligible)/, 'cert'],
  [/(cost|price|pricing|quote|budget|how much|afford)/, 'cost'],
  [/(how long|timeline|turnaround|weeks|launch|deadline)/, 'timeline'],
  [/(client portal|login|sign in|deliverable|agreement)/, 'clientportal'],
  [/(dashboard|portal|membership|custom app)/, 'portals'],
  [/(nonprofit|non-profit|government|agency|chamber|contract|workforce|caltrans)/, 'gov'],
  [/(\bai\b|artificial|chatbot|automat|workflow)/, 'ai'],
  [/(platform|evogov|alliance|evocore|pivotal|tool|product)/, 'platforms'],
  [/(who|keisha|founder|about|experience|years|team)/, 'who'],
  [/(contact|call|email|phone|whatsapp|reach|talk|hire|meeting|human|person)/, 'contact'],
  [/(start|begin|get started|next step|book)/, 'start'],
  [/(build|service|website|web site|app|software|design|brand|what do)/, 'build'],
];

function match(text) {
  const q = text.toLowerCase();
  const hit = RULES.find(([re]) => re.test(q));
  return hit ? hit[1] : 'fallback';
}

export default function ChatWidget() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduce = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const [here, setHere] = useState(false); // slid in
  const [hello, setHello] = useState(false); // waving
  const [bubble, setBubble] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [tuck, setTuck] = useState(false); // ducked out of the footer's way
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const launchRef = useRef(null);
  const openedOnce = useRef(false);

  // Arrival: slide in, wave, greet, then settle.
  useEffect(() => {
    const t = [];
    t.push(setTimeout(() => setHere(true), reduce ? 200 : 1400));
    t.push(setTimeout(() => !openedOnce.current && setHello(true), reduce ? 200 : 2200));
    t.push(setTimeout(() => !openedOnce.current && setBubble(true), reduce ? 400 : 2800));
    t.push(setTimeout(() => { setBubble(false); setHello(false); }, 8500));
    return () => t.forEach(clearTimeout);
  }, [reduce]);

  // Bolt sits in the bottom-right corner, over the footer's newsletter
  // button. While the footer's links and signup are on screen, he ducks
  // out of sight, and comes back when the visitor scrolls up.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    let io;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector('.site-footer .sf-main');
      if (!target) return;
      io = new IntersectionObserver(([entry]) => setTuck(entry.isIntersecting), { rootMargin: '0px 0px -40px 0px' });
      io.observe(target);
    });
    return () => {
      cancelAnimationFrame(frame);
      io?.disconnect();
    };
  }, [pathname]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, typing, open]);

  const add = useCallback((from, body, links) => {
    setMessages((m) => [...m, { id: m.length + 1, from, body, links }]);
  }, []);

  const openPanel = useCallback(() => {
    openedOnce.current = true;
    setBubble(false);
    setHello(false);
    setOpen(true);
    setMessages((m) => (m.length ? m : [{ id: 1, from: 'bot', body: GREETING }]));
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 140);
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    launchRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && closePanel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, closePanel]);

  const reply = useCallback(
    (key) => {
      if (key === 'tour') {
        add('bot', "Right this way. I'll take you inside.");
        setTimeout(() => {
          setOpen(false);
          if (pathname === '/') window.dispatchEvent(new CustomEvent('uni:goto', { detail: 1 }));
          else navigate('/');
        }, 650);
        return;
      }
      const a = ANSWERS[key] || ANSWERS.fallback;
      setTyping(true);
      setTimeout(() => {
        setTyping(false);
        add('bot', a.t, a.l);
      }, reduce ? 0 : 480);
    },
    [add, navigate, pathname, reduce],
  );

  const send = useCallback(
    (value, key) => {
      add('me', value);
      if (key) { reply(key); return; }
      if (!ENDPOINT) { reply(match(value)); return; }
      setTyping(true);
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: value }),
      })
        .then((r) => r.json())
        .then((d) => { setTyping(false); add('bot', d.reply || ANSWERS.fallback.t); })
        .catch(() => { setTyping(false); reply(match(value)); });
    },
    [add, reply],
  );

  const onSubmit = (e) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setText('');
    send(v, null);
  };

  const onLink = (e, l) => {
    if (l.internal && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      navigate(l.href);
      if (window.matchMedia('(max-width: 760px)').matches) setOpen(false);
    }
  };

  const cls = ['bolt', here ? 'here' : '', hello ? 'hello' : '', open ? 'open' : '', tuck && !open ? 'tuck' : '', pathname === '/' ? 'on-home' : ''].filter(Boolean).join(' ');

  return (
    <aside className={cls} aria-label="EVOBRAND AI Concierge">
      <div
        className={`bolt-bubble${bubble ? ' show' : ''}`}
        role="status"
        onClick={() => !open && openPanel()}
      >
        <b>Hi! I&rsquo;m Bolt.</b> Your EVOBRAND AI Concierge. Ready to unbox your digital future? Let me show you around.
      </div>

      {open && (
        <section className="bolt-panel" role="dialog" aria-label="Chat with Bolt">
          <header className="bolt-head">
            <div>
              <b>Bolt</b>
              <span>EVOBRAND AI Concierge</span>
            </div>
            <button type="button" onClick={closePanel} aria-label="Close chat">&times;</button>
          </header>
          <div className="bolt-log" ref={logRef} aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`bolt-msg ${m.from}`}>
                <p>{m.body}</p>
                {m.links && (
                  <div className="bolt-links">
                    {m.links.map((k) => {
                      const l = LINKS[k];
                      return (
                        <a
                          key={k}
                          href={l.href}
                          onClick={(e) => onLink(e, l)}
                          {...(l.internal ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                        >
                          {l.label}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {typing && (
              <div className="bolt-msg bot typing" aria-label="Bolt is typing">
                <span /><span /><span />
              </div>
            )}
          </div>
          <div className="bolt-chips">
            {CHIPS.map(([label, key]) => (
              <button key={key} type="button" onClick={() => send(label, key)}>{label}</button>
            ))}
          </div>
          <form className="bolt-form" onSubmit={onSubmit} autoComplete="off">
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ask Bolt anything"
              aria-label="Message Bolt"
              maxLength={200}
            />
            <button type="submit" aria-label="Send">Send</button>
          </form>
        </section>
      )}

      <button
        ref={launchRef}
        className="bolt-launch"
        type="button"
        aria-expanded={open}
        aria-label="Chat with Bolt, your EVOBRAND AI Concierge"
        onClick={() => (open ? closePanel() : openPanel())}
      >
        <img src="/universe/bolt.webp" alt="" width="354" height="739" decoding="async" />
      </button>
    </aside>
  );
}
