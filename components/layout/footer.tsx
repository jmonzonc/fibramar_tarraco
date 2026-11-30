'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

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
    <footer className="site-footer">
      <div className="footer-grid">
        <div>
          <p className="footer-lead">{t('footer.description')}</p>
          <a className="footer-ig" href="https://www.instagram.com/fibramar_tarraco_sl/" target="_blank" rel="noopener noreferrer">
            Instagram · @fibramar_tarraco_sl
          </a>
        </div>
        <nav aria-label={t('footer.quickLinks')}>
          <p className="footer-h">{t('footer.quickLinks')}</p>
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.name}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <p className="footer-h">{t('footer.contact')}</p>
          <ul>
            <li><a href="tel:+34609874869">+34 609 874 869</a></li>
            <li><a href="mailto:info@fibramartarraco.com">info@fibramartarraco.com</a></li>
            <li>Muelle de Lérida B1, local 15<br />43004 Tarragona</li>
          </ul>
        </div>
      </div>
      <p className="footer-mark" aria-hidden="true">FIBRAMAR</p>
      <div className="footer-legal">
        <span>© 2026 Fibramar Tarraco</span>
        <span>Yacht services since 1995</span>
        <nav aria-label={t('footer.legalAria')}>
          <Link href={`/${locale}/privacidad`}>{t('footer.legal.privacy')}</Link>
          <Link href={`/${locale}/aviso-legal`}>{t('footer.legal.terms')}</Link>
          <Link href={`/${locale}/cookies`}>{t('footer.legal.cookies')}</Link>
        </nav>
      </div>
    </footer>
  );
}
