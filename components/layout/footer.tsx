'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { scrollToY } from '@/lib/scroll';

export function Footer() {
  const t = useTranslations();
  const locale = useLocale();
  const links = [
    { name: t('nav.services'), href: `/${locale}/servicios` },
    { name: t('nav.projects'), href: `/${locale}/proyectos` },
    { name: t('nav.about'), href: `/${locale}/nosotros` },
    { name: t('nav.contact'), href: `/${locale}/contacto` },
  ];

  return (
    <footer className="site-footer" data-head="dark">
      <div className="footer-grid">
        <p className="footer-lead">{t('footer.description')}</p>
        <nav aria-label={t('footer.quickLinks')}>
          <ul>
            {links.map((l) => (
              <li key={l.href}><Link href={l.href}>{l.name}</Link></li>
            ))}
          </ul>
        </nav>
        <ul>
          <li><a dir="ltr" href="tel:+34609874869">+34 609 874 869</a></li>
          <li><a href="mailto:info@fibramartarraco.com">info@fibramartarraco.com</a></li>
          <li><a href="https://www.instagram.com/fibramar_tarraco_sl/" target="_blank" rel="noopener noreferrer">Instagram</a></li>
          <li><a dir="ltr" href="https://www.google.com/maps/search/?api=1&query=Fibramar+Tarraco+Muelle+de+L%C3%A9rida+Tarragona" target="_blank" rel="noopener noreferrer">Muelle de Lérida B1, local 15<br />43004 Tarragona</a></li>
        </ul>
      </div>
      <button type="button" className="footer-mark" dir="ltr" onClick={() => scrollToY(0, 2)} aria-label={t('footer.top')}>
        {'FIBRAMAR'.split('').map((c, i) => (
          <span key={i} aria-hidden="true" style={{ ['--i' as string]: i }} data-c={c}>{c}</span>
        ))}
      </button>
      <div className="footer-legal">
        <span dir="ltr">© Fibramar Tarraco</span>
        <span>Yacht services since 1995</span>
        <a className="footer-credit" href="https://www.undalab.es" target="_blank" rel="noopener">
          {t('footer.credit')}
          <img src="/img/undalab.svg" alt="undalab" width={88} height={20} loading="lazy" />
        </a>
      </div>
    </footer>
  );
}
