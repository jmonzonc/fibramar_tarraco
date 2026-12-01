'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useReducedMotion } from 'motion/react';
import { useLocale, useTranslations } from 'next-intl';
import { weaveCanvas } from '@/components/experience/hull';

/** Real material photos for composite services; paint keeps a lacquer swatch until workshop photos arrive. */
const SERVICES = [
  { id: 'carbon', tex: 'carbon' as const, img: '/img/services/fibra-carbono.webp' },
  { id: 'paint', tex: null, img: null },
  { id: 'repair', tex: 'glass' as const, img: '/img/services/fibra-vidrio.webp' },
];

export function ServicesList() {
  const t = useTranslations('home.services');
  const locale = useLocale();
  const reduce = useReducedMotion();
  const [textures, setTextures] = useState<Record<string, string>>({});
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 260, damping: 30, mass: 0.6 });
  const sy = useSpring(y, { stiffness: 260, damping: 30, mass: 0.6 });

  useEffect(() => {
    setTextures({
      carbon: weaveCanvas('carbon', 384).toDataURL('image/jpeg', 0.85),
      glass: weaveCanvas('glass', 384).toDataURL('image/jpeg', 0.85),
    });
  }, []);

  const bg = (tex: string | null, img?: string | null) =>
    img
      ? { backgroundImage: `url(${img})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : tex
        ? { backgroundImage: `url(${textures[tex] ?? ''})`, backgroundSize: '140px' }
        : { backgroundImage: 'linear-gradient(150deg,#0b4a6b,#043046 45%,#021a27)' };

  return (
    <section className="band" id="servicios" aria-labelledby="services-title">
      <div className="wrap">
        <div className="sechead">
          <h2 id="services-title" className="h-section">{t('title')}</h2>
          <p className="muted">{t('intro')}</p>
        </div>
        <div
          ref={box}
          className="svc"
          onPointerMove={(e) => {
            const r = box.current!.getBoundingClientRect();
            x.set(e.clientX - r.left);
            y.set(e.clientY - r.top);
          }}
          onPointerLeave={() => setHover(null)}
        >
          {!reduce && (
            <motion.div
              className="svc-preview"
              aria-hidden="true"
              style={{ x: sx, y: sy, ...bg(hover === null ? null : SERVICES[hover].tex, hover === null ? null : SERVICES[hover].img) }}
              animate={{ opacity: hover === null ? 0 : 1, scale: hover === null ? 0.92 : 1 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            />
          )}
          {SERVICES.map((s, i) => (
            <article key={s.id} className="svc-row" onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}>
              <div className="svc-swatch" style={bg(s.tex, s.img)} role="img" aria-label={t(`${s.id}.material`)} />
              <div className="svc-body">
                <h3 className="h-item">{t(`${s.id}.title`)}</h3>
                <p>{t(`${s.id}.desc`)}</p>
                <Link className="link-arrow" href={`/${locale}/servicios`}>
                  {t(`${s.id}.more`)}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </Link>
              </div>
              <ul className="svc-list">
                {(t.raw(`${s.id}.items`) as string[]).map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
