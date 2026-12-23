'use client';

import * as Dialog from '@radix-ui/react-dialog';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { getLenis } from '@/lib/scroll';
import { localeCodes, localeNames, locales, type Locale } from '@/i18n/config';

const LINKS = [
  { id: 'services', path: 'servicios' },
  { id: 'projects', path: 'proyectos' },
  { id: 'about', path: 'nosotros' },
  { id: 'contact', path: 'contacto' },
] as const;

/** Transparent over the 3D scene (and follows its light), then takes the ground of the section under it.
    Slides away while reading down and comes back on the way up. */
export function Header() {
  const t = useTranslations('nav');
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const el = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const h = el.current;
    if (!h) return;
    let last = window.scrollY;
    const sync = () => {
      // the bounce past either end of the page is not a change of direction
      const y = Math.min(Math.max(0, window.scrollY), document.documentElement.scrollHeight - window.innerHeight);
      const story = document.getElementById('experiencia');
      const end = story ? story.getBoundingClientRect().bottom : 0;
      // once the stage lets go its copy slides under the header, which then needs a ground of its own
      const over = end >= (story?.firstElementChild?.clientHeight ?? 0) - 24 && !!story;
      let ground = 'story';
      if (!over && end > 40) ground = 'dark';
      else if (!over) {
        ground = 'dark';
        for (const s of document.querySelectorAll<HTMLElement>('[data-head]')) {
          const r = s.getBoundingClientRect();
          if (r.top <= 40 && r.bottom > 40) ground = s.dataset.head!;
        }
      }
      h.dataset.ground = ground;
      h.dataset.solid = String(!over && y > 24);
      if (Math.abs(y - last) > 6) {
        h.dataset.hidden = String(!over && y > last && y > 240 && !h.querySelector(':focus-visible'));
        last = y;
      }
    };
    sync();
    // the incoming page mounts after the route changes
    const id = requestAnimationFrame(sync);
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [pathname]);

  useEffect(() => {
    if (open) getLenis()?.stop();
    else getLenis()?.start();
  }, [open]);

  const href = (path: string) => `/${locale}/${path}`;
  const current = (path: string) => (pathname.startsWith(href(path)) ? 'page' : undefined);

  const switchLocale = (l: Locale) => {
    const seg = pathname.split('/');
    seg[1] = l;
    router.push(seg.join('/'), { scroll: false });
  };

  const lang = (
    <div className="lang" role="group" aria-label={t('language')}>
      {locales.map((l) => (
        <button key={l} type="button" lang={l} aria-label={localeNames[l]} aria-pressed={l === locale} onClick={() => switchLocale(l)}>
          {localeCodes[l]}
        </button>
      ))}
    </div>
  );

  return (
    <header ref={el} className="site-header" data-ground="story" data-solid="false" data-hidden="false">
      <Link href={`/${locale}`} className="brand" aria-label="Fibramar">
        <Image src="/brand-emblem.png" alt="" width={36} height={27} priority />
        <Image src="/brand-wordmark.png" alt="" width={128} height={13} priority />
      </Link>
      <nav className="site-nav" aria-label={t('main')}>
        {LINKS.map((n) => (
          <Link key={n.id} href={href(n.path)} aria-current={current(n.path)}>
            <span data-text={t(n.id)}>{t(n.id)}</span>
          </Link>
        ))}
      </nav>
      <div className="site-actions">
        {lang}
        <Link className="btn btn--ink btn--sm quote" href={href('contacto')}>{t('requestQuote')}</Link>
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild>
            <button type="button" className="menu-btn" aria-label={t('openMenu')}>
              <i aria-hidden="true" />
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Content className="menu" aria-describedby={undefined}>
              <Dialog.Title className="sr-only">{t('menu')}</Dialog.Title>
              <div className="menu-top">
                <Image src="/brand-emblem.png" alt="" width={36} height={27} />
                <Dialog.Close className="menu-btn" data-open="true" aria-label={t('closeMenu')}>
                  <i aria-hidden="true" />
                </Dialog.Close>
              </div>
              <nav className="menu-nav" aria-label={t('main')}>
                <Link href={`/${locale}`} aria-current={pathname === `/${locale}` ? 'page' : undefined} onClick={() => setOpen(false)}>{t('home')}</Link>
                {LINKS.map((n) => (
                  <Link key={n.id} href={href(n.path)} aria-current={current(n.path)} onClick={() => setOpen(false)}>{t(n.id)}</Link>
                ))}
              </nav>
              <div className="menu-foot">
                <a dir="ltr" href="tel:+34609874869">+34 609 874 869</a>
                <a href="mailto:info@fibramartarraco.com">info@fibramartarraco.com</a>
                {lang}
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </header>
  );
}
