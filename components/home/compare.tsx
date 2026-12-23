'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import before from '@/public/img/antes.webp';
import after from '@/public/img/despues.webp';

/** Before/after of the same hull. A native range input drives it, so mouse, touch and arrow keys all work. */
export function Compare() {
  const t = useTranslations('home.compare');
  const box = useRef<HTMLDivElement>(null);
  return (
    <section className="compare-sec" data-head="dark" aria-labelledby="cmp-title">
      <div className="compare" ref={box}>
        <Image src={after} alt={t('altAfter')} fill sizes="100vw" placeholder="blur" />
        <div className="compare-before">
          <Image src={before} alt={t('altBefore')} fill sizes="100vw" placeholder="blur" />
        </div>
        <div className="compare-copy">
          <h2 id="cmp-title" className="h-section">{t('title')}</h2>
          <p className="lead">{t('lead')}</p>
        </div>
        <input
          type="range"
          dir="ltr"
          min={0}
          max={100}
          step={0.1}
          defaultValue={50}
          aria-label={t('aria')}
          aria-valuetext={`${t('before')} / ${t('after')}`}
          onInput={(e) => box.current?.style.setProperty('--x', `${e.currentTarget.value}`)}
        />
        <span className="compare-line" aria-hidden="true">
          <svg viewBox="0 0 40 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5l-7 7 7 7M29 5l7 7-7 7" /></svg>
        </span>
        <span className="compare-tag compare-tag--a" aria-hidden="true">{t('before')}</span>
        <span className="compare-tag compare-tag--b" aria-hidden="true">{t('after')}</span>
        <span className="compare-note">{t('note')}</span>
      </div>
    </section>
  );
}
