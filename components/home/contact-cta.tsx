import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

/** Closing call, wearing the hull colour the visitor picked in the 3D scene. */
export async function ContactCta() {
  const t = await getTranslations('home.contact');
  const locale = await getLocale();
  return (
    <section className="cta" data-head="paint" aria-labelledby="cta-title">
      <div className="cta-gloss" aria-hidden="true" />
      <h2 id="cta-title" className="cta-title">{t('title')}</h2>
      <div className="cta-side">
        <p>{t('lead')}</p>
        <div className="actions">
          <Link className="btn btn--ink" href={`/${locale}/contacto`}>{t('form')}</Link>
          <a className="btn btn--line" href="https://wa.me/34609874869" target="_blank" rel="noopener noreferrer">{t('whatsapp')}</a>
        </div>
      </div>
      <dl className="cta-facts">
        <div><dt>{t('phone')}</dt><dd><a dir="ltr" href="tel:+34609874869">+34 609 874 869</a></dd></div>
        <div><dt>{t('email')}</dt><dd><a href="mailto:info@fibramartarraco.com">info@fibramartarraco.com</a></dd></div>
        <div><dt>{t('workshop')}</dt><dd>Muelle de Lérida B1, local 15, Tarragona</dd></div>
      </dl>
    </section>
  );
}
