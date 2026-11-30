'use client';

import { useRef } from 'react';

const TONES = ['#16181a', '#1d3a34', '#4a3a10', '#0b2534', '#1b2228', '#24302b'];

export function WorksGallery({ items, pending, prev, next }: { items: { boat: string; job: string }[]; pending: string; prev: string; next: string }) {
  const track = useRef<HTMLDivElement>(null);
  const step = (d: number) => {
    const el = track.current;
    const fig = el?.querySelector('figure');
    if (!el || !fig) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: d * (fig.clientWidth + 20), behavior: reduce ? 'auto' : 'smooth' });
  };
  return (
    <>
      <div
        ref={track}
        className="gal"
        tabIndex={0}
        role="region"
        aria-label={items.map((i) => i.boat).join(', ')}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            step(1);
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            step(-1);
          }
        }}
      >
        {items.map((it, i) => (
          <figure key={i}>
            <div className="gal-ph" style={{ background: `radial-gradient(120% 90% at 30% 20%, ${TONES[i % TONES.length]}, #061019)` }}>
              <span>{pending}</span>
            </div>
            <figcaption>
              <b>{it.boat}</b>
              <small>{it.job}</small>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="gal-nav">
        <button type="button" className="btn btn--icon" onClick={() => step(-1)} aria-label={prev}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button type="button" className="btn btn--icon" onClick={() => step(1)} aria-label={next}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
    </>
  );
}
