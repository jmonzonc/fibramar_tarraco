'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import carbon from '@/public/img/carbono.webp';
import gloss from '@/public/img/pintura.webp';
import glass from '@/public/img/services/fibra-vidrio.webp';

const PANELS = [
  { id: 'carbon', img: carbon, anchor: 'composite', pos: '50% 40%' },
  { id: 'paint', img: gloss, anchor: 'painting', pos: '50% 62%' },
  { id: 'repair', img: glass, anchor: 'fiberglass', pos: '50% 50%' },
] as const;

/** Three trades side by side. The one in focus opens; the picture keeps its size, so nothing rescales while it does. */
export function ServicesPanels() {
  const t = useTranslations('home.services');
  const locale = useLocale();
  const [open, setOpen] = useState(1);
  return (
    <section className="sec sec--night" data-head="dark" aria-labelledby="svc-title">
      <div className="sechead">
        <h2 id="svc-title" className="h-section">{t('title')}</h2>
        <p className="lead">{t('lead')}</p>
      </div>
      <div className="panels">
        {PANELS.map((p, i) => (
          <article key={p.id} className="panel" data-open={open === i} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(i)} onFocus={() => setOpen(i)} onClick={() => setOpen(i)}>
            <div className="panel-img">
              <Image src={p.img} alt={t(`${p.id}.alt`)} fill sizes="(max-width: 860px) 100vw, 62vw" placeholder="blur" style={{ objectPosition: p.pos }} />
            </div>
            <div className="panel-body">
              <h3 className="panel-title">{t(`${p.id}.title`)}</h3>
              <div className="panel-more">
                <p>{t(`${p.id}.desc`)}</p>
                <ul>
                  {(t.raw(`${p.id}.items`) as string[]).map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <Link className="btn btn--solid" href={`/${locale}/servicios#${p.anchor}`}>{t(`${p.id}.link`)}</Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
