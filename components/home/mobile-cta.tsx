'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

/** Thumb-reach contact bar on phones. Waits for the story to end, and stays off the contact page, which already is the form. */
export function MobileCta() {
  const t = useTranslations('home.trust');
  const locale = useLocale();
  const pathname = usePathname();
  const [show, setShow] = useState(false);
  const off = pathname.endsWith('/contacto');
  useEffect(() => {
    const on = () => {
      const story = document.getElementById('experiencia');
      setShow(story ? story.getBoundingClientRect().bottom < window.innerHeight * 0.6 : window.scrollY > window.innerHeight * 0.7);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [pathname]);
  if (off) return null;
  return (
    <nav className="mcta" data-show={show} aria-label={t('quote')} inert={!show}>
      <a href="tel:+34609874869">{t('call')}</a>
      <a href="https://wa.me/34609874869" target="_blank" rel="noopener noreferrer">{t('whatsapp')}</a>
      <Link href={`/${locale}/contacto`} className="mcta-primary">{t('quote')}</Link>
    </nav>
  );
}
