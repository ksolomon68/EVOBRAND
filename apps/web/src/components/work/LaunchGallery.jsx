import React, { useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Eye, LayoutGrid, List, Search, X } from 'lucide-react';

// Industries in the data, folded into sectors people filter by.
const SECTORS = {
  'Non-profit': 'Nonprofit & community',
  Community: 'Nonprofit & community',
  Healthcare: 'Nonprofit & community',
  Government: 'Public sector',
  Insurance: 'Business',
  Retail: 'Business',
  'Fashion & Apparel': 'Business',
  Hospitality: 'Business',
  Entertainment: 'Arts & entertainment',
};
const sectorOf = (item) => SECTORS[item.industry] || 'Business';
const pad = (n) => String(n).padStart(2, '0');

const hostOf = (url) => {
  if (!url) return '';
  return url.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
};

/**
 * Interactive Launch Gallery (synthesized from Refero's Slash Display Cases,
 * Peerlist search/filter toolbar, and PORTO ROCHA living editorial index):
 * - Featured 2x-wide bento display cases for the top 2 launches (RBCA CDC & Pivotal Voice)
 * - Instant keyword search across title, sector, description, and capability chips
 * - Toggle between Visual Bento Grid and ruled Editorial Index with live hover preview
 * - One-click Quick Look theater preview to keep visitors exploring on-site
 */
export default function LaunchGallery({ items, onInspect }) {
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [view, setView] = useState('bento'); // 'bento' | 'index'
  const [hoveredItem, setHoveredItem] = useState(null);
  const reduce = useReducedMotion();

  const filters = useMemo(() => {
    const counts = items.reduce((acc, item) => {
      const s = sectorOf(item);
      acc[s] = (acc[s] || 0) + 1;
      return acc;
    }, {});
    return [['All', items.length], ...Object.entries(counts).sort((a, b) => b[1] - a[1])];
  }, [items]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSector = filter === 'All' || sectorOf(item) === filter;
      if (!matchesSector) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.industry,
        item.category,
        item.description,
        ...(item.highlights || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, filter, query]);

  const isDefaultBento = view === 'bento' && filter === 'All' && !query.trim();

  const onCardPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <div className="launches">
      {/* Interactive utility bar: sector filters + search + view switcher */}
      <div className="launches__toolbar">
        <div className="resource-chips launches__filters" role="group" aria-label="Filter launches by sector">
          {filters.map(([name, count]) => (
            <button
              key={name}
              type="button"
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
            >
              {name} <span className="launches__count">{count}</span>
            </button>
          ))}
        </div>

        <div className="launches__controls">
          <div className="launches__search">
            <Search size={15} className="launches__search-icon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search launches, sectors, features…"
              aria-label="Search recent launches"
            />
            {query && (
              <button
                type="button"
                className="launches__search-clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="launches__view-toggle" role="group" aria-label="Gallery layout view">
            <button
              type="button"
              aria-pressed={view === 'bento'}
              onClick={() => setView('bento')}
              title="Visual Bento view"
            >
              <LayoutGrid size={15} aria-hidden="true" />
              <span>Gallery</span>
            </button>
            <button
              type="button"
              aria-pressed={view === 'index'}
              onClick={() => setView('index')}
              title="Editorial Index view"
            >
              <List size={15} aria-hidden="true" />
              <span>Index</span>
            </button>
          </div>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{shown.length} projects shown</p>

      {shown.length === 0 ? (
        <div className="launches__empty">
          <p>No launches match <strong>“{query}”</strong> in {filter}.</p>
          <button
            type="button"
            className="evo-btn evo-btn--secondary"
            onClick={() => { setQuery(''); setFilter('All'); }}
          >
            Reset filters
          </button>
        </div>
      ) : view === 'bento' ? (
        <LayoutGroup>
          <motion.ul className="launches__grid launches__grid--bento" layout={!reduce}>
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((item, idx) => {
                const featured = isDefaultBento && idx < 2;
                return (
                  <motion.li
                    key={item.id}
                    layout={!reduce}
                    className={featured ? 'launches__cell launches__cell--featured' : 'launches__cell'}
                    initial={reduce ? false : { opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <article
                      className={`launch launch--case ${featured ? 'launch--featured' : ''}`}
                      onPointerMove={onCardPointerMove}
                    >
                      <span className="launch__rim" aria-hidden="true" />
                      <div className="launch__media">
                        <img
                          src={item.image}
                          alt={`${item.title} website`}
                          loading="lazy"
                          decoding="async"
                        />
                        <span className="launch__badge-row">
                          <span className="launch__index">{pad(idx + 1)}</span>
                          {featured && <span className="launch__spotlight-pill">Featured launch</span>}
                        </span>

                        {!featured && (
                          <div className="launch__overlay">
                            <p>{item.description}</p>
                            {item.highlights?.length > 0 && (
                              <ul className="launch__mini-chips">
                                {item.highlights.slice(0, 3).map((h) => (
                                  <li key={h}>{h}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="launch__body">
                        <div className="launch__head-row">
                          <span className="launch__meta">{item.industry}</span>
                          {item.link && <span className="launch__domain">{hostOf(item.link)}</span>}
                        </div>

                        <h3 className="launch__title">{item.title}</h3>

                        {featured && (
                          <>
                            <p className="launch__featured-desc">{item.description}</p>
                            {item.highlights?.length > 0 && (
                              <ul className="work-card__chips launch__featured-chips">
                                {item.highlights.map((h) => (
                                  <li key={h}>{h}</li>
                                ))}
                              </ul>
                            )}
                          </>
                        )}

                        <div className="launch__actions">
                          {onInspect && (
                            <button
                              type="button"
                              className="launch__btn launch__btn--inspect"
                              onClick={() => onInspect(item, shown)}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>Quick look</span>
                            </button>
                          )}
                          {item.link && (
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="launch__btn launch__btn--visit"
                            >
                              <span>Live site</span>
                              <ArrowUpRight size={14} aria-hidden="true" />
                              <span className="sr-only"> (opens in new tab)</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </motion.ul>
        </LayoutGroup>
      ) : (
        /* PORTO ROCHA / Lightdash-inspired interactive Editorial Index with live sticky preview */
        <div className="launches-index" onPointerLeave={() => setHoveredItem(null)}>
          <ul className="launches-index__list">
            {shown.map((item, idx) => {
              const activeItem = (hoveredItem || shown[0])?.id === item.id;
              return (
                <li
                  key={item.id}
                  className={`launches-index__row ${activeItem ? 'is-active' : ''}`}
                  onPointerEnter={() => setHoveredItem(item)}
                  onFocus={() => setHoveredItem(item)}
                >
                  <span className="launches-index__num">{pad(idx + 1)}</span>
                  <div className="launches-index__main">
                    <span className="launches-index__title">{item.title}</span>
                    <span className="launches-index__sector">{item.industry}</span>
                  </div>
                  <ul className="launches-index__tags" aria-hidden="true">
                    {(item.highlights || []).slice(0, 3).map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                  <div className="launches-index__actions">
                    {onInspect && (
                      <button
                        type="button"
                        className="launch__btn launch__btn--inspect"
                        onClick={() => onInspect(item, shown)}
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>Inspect</span>
                      </button>
                    )}
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="launch__btn launch__btn--visit"
                        aria-label={`Visit ${item.title} (opens in new tab)`}
                      >
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Sticky live preview card beside the index */}
          {shown.length > 0 && (
            <aside className="launches-index__preview" aria-hidden="true">
              {(() => {
                const preview = hoveredItem && shown.some((s) => s.id === hoveredItem.id)
                  ? hoveredItem
                  : shown[0];
                return (
                  <div className="launches-index__card">
                    <div className="launches-index__thumb">
                      <img src={preview.image} alt="" />
                    </div>
                    <div className="launches-index__caption">
                      <p className="launch__meta">{preview.industry} · {hostOf(preview.link)}</p>
                      <h4>{preview.title}</h4>
                      <p>{preview.description}</p>
                    </div>
                  </div>
                );
              })()}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
