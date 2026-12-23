import type { Metadata } from 'next';
import Image from 'next/image';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContactCta } from '@/components/home/contact-cta';
import { Zone } from '@/components/home/zone';
import { PageHero } from '@/components/page-hero';
import top from '@/public/img/desde-el-aire.webp';
import topTall from '@/public/img/desde-el-aire-vertical.webp';
import bow from '@/public/img/proa.webp';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata.about' });
  return { title: t('title'), description: t('description'), keywords: t('keywords') };
}

export default async function NosotrosPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('about');
  const blocks = t.raw('blocks') as { t: string; d: string }[];
  const steps = t.raw('steps') as { t: string; d: string }[];

  return (
    <div className="xp">
      <PageHero title={t('title')} lead={t('lead')} img={top} tall={topTall} alt={t('alt')} />
      <section className="sec sec--light" data-head="light">
        <div className="facts">
          {blocks.map((b) => (
            <div key={b.t}>
              <h2 className="h-block">{b.t}</h2>
              <p>{b.d}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="method" data-head="dark" aria-labelledby="method-title">
        <div className="method-img">
          <Image src={bow} alt={t('altWork')} fill sizes="100vw" placeholder="blur" />
        </div>
        <div className="method-copy">
          <h2 id="method-title" className="h-section">{t('method')}</h2>
          <ol>
            {steps.map((s) => (
              <li key={s.t}>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Zone />
      <ContactCta />
    </div>
  );
}
