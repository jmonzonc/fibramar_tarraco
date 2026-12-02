'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

/** Thumb-reach contact bar on phones, shown once the visitor has left the opening screen. */
export function MobileCta() {
  const t = useTranslations('home.trust');
  const locale = useLocale();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => {
      // the story has its own calls to action; the bar takes over once it has scrolled past
      const story = document.getElementById('experiencia');
      setShow(story ? story.getBoundingClientRect().bottom < window.innerHeight * 0.6 : window.scrollY > window.innerHeight * 0.9);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <nav className="mcta" data-show={show} aria-label={t('quote')}>
      <a href="tel:+34609874869">{t('call')}</a>
      <a href="https://wa.me/34609874869" target="_blank" rel="noopener noreferrer">{t('whatsapp')}</a>
      <Link href={`/${locale}/contacto`} className="mcta-primary">{t('quote')}</Link>
    </nav>
  );
}
