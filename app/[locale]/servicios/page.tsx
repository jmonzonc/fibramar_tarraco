import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContactCta } from '@/components/home/contact-cta';
import { PageHero } from '@/components/page-hero';
import { ServiceIndex } from '@/components/services/service-index';
import carbon from '@/public/img/carbono.webp';
import weave from '@/public/img/services/fibra-carbono.webp';
import gloss from '@/public/img/pintura.webp';
import glass from '@/public/img/services/fibra-vidrio.webp';
import plates from '@/public/img/muestras.webp';
import osmosis from '@/public/img/osmosis.webp';
import polish from '@/public/img/pulido.webp';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata.services' });
  return { title: t('title'), description: t('description'), keywords: t('keywords') };
}

/** `ask` preselects the matching chip in the contact form. */
const SERVICES = [
  { id: 'composite', img: carbon, ask: 'carbon' },
  { id: 'painting', img: gloss, ask: 'paint' },
  { id: 'fiberglass', img: glass, ask: 'repair' },
  { id: 'gelcoat', img: plates, ask: 'repair' },
  { id: 'osmosis', img: osmosis, ask: 'osmosis' },
  { id: 'polishing', img: polish, ask: 'polish' },
] as const;

export default async function ServiciosPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('services');

  return (
    <div className="xp">
      <PageHero title={t('title')} lead={t('lead')} />
      <div className="svc-page" data-head="light">
        <ServiceIndex label={t('index')} items={SERVICES.map((s) => ({ id: s.id, name: t(`list.${s.id}.title`) }))} />
        <div className="svc-list">
          {SERVICES.map((s) => (
            <article key={s.id} id={s.id} className="svc-item">
              <div className="svc-img">
                <Image src={s.img} alt={t(`list.${s.id}.alt`)} fill sizes="(max-width: 1000px) 100vw, 44vw" placeholder="blur" />
                {s.id === 'composite' && <Image className="svc-inset" src={weave} alt={t('weaveAlt')} sizes="220px" />}
              </div>
              <div className="svc-copy">
                <h2 className="h-block">{t(`list.${s.id}.title`)}</h2>
                <p>{t(`list.${s.id}.desc`)}</p>
                <ul className="ticks">
                  {(t.raw(`list.${s.id}.items`) as string[]).map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <Link className="btn btn--ink" href={`/${locale}/contacto?s=${s.ask}`}>{t('ask')}</Link>
              </div>
            </article>
          ))}
        </div>
      </div>
      <ContactCta />
    </div>
  );
}
