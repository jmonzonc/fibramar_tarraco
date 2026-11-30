'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { locales, type Locale } from '@/i18n/config';

export function Header() {
  const t = useTranslations('nav');
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const story = document.getElementById('experiencia');
      const overStory = !!story && story.getBoundingClientRect().bottom > window.innerHeight * 0.4;
      setSolid(!overStory && window.scrollY > 10);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  const nav = [
    { name: t('services'), href: `/${locale}/servicios` },
    { name: t('projects'), href: `/${locale}/proyectos` },
    { name: t('about'), href: `/${locale}/nosotros` },
    { name: t('contact'), href: `/${locale}/contacto` },
  ];
  const isActive = (href: string) => pathname.startsWith(href);

  const switchLocale = (l: Locale) => {
    const seg = pathname.split('/');
    seg[1] = l;
    router.push(seg.join('/'));
  };

  const Lang = (
    <div className="lang" role="group" aria-label={t('language')}>
      {locales.map((l) => (
        <button key={l} type="button" aria-pressed={l === locale} onClick={() => switchLocale(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );

  return (
    <header className="site-header" data-solid={solid}>
      <Link href={`/${locale}`} className="brand" aria-label="Fibramar">
        <Image src="/brand-emblem.png" alt="" width={36} height={27} priority />
        <Image src="/brand-wordmark.png" alt="Fibramar" width={128} height={13} priority />
      </Link>
      <nav className="site-nav" aria-label={t('main')}>
        {nav.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? 'page' : undefined}>
            {n.name}
          </Link>
        ))}
      </nav>
      <div className="site-actions">
        {Lang}
        <Link className="btn btn--solid btn--sm quote" href={`/${locale}/contacto`}>
          {t('requestQuote')}
        </Link>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <button type="button" className="btn btn--sm menu-btn" aria-label={t('openMenu')}>
              {t('menu')}
            </button>
          </SheetTrigger>
          <SheetContent side="right" className="drawer">
            <SheetTitle className="sr-only">Fibramar</SheetTitle>
            <nav className="drawer-nav" aria-label={t('main')}>
              <Link href={`/${locale}`} onClick={() => setOpen(false)}>{t('home')}</Link>
              {nav.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setOpen(false)}>
                  {n.name}
                </Link>
              ))}
            </nav>
            <a className="btn btn--solid" href="https://wa.me/34609874869" target="_blank" rel="noopener noreferrer">
              WhatsApp 609 874 869
            </a>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
