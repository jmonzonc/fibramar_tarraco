import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Compare } from '@/components/home/compare';
import { ContactCta } from '@/components/home/contact-cta';
import { Fleet } from '@/components/home/fleet';
import { PageHero } from '@/components/page-hero';
import sea from '@/public/img/fondeado.webp';
import seaTall from '@/public/img/fondeado-vertical.webp';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata.projects' });
  return { title: t('title'), description: t('description'), keywords: t('keywords') };
}

export default async function ProyectosPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('projects');
  const jobs = t.raw('job') as { t: string; d: string }[];

  return (
    <div className="xp">
      <PageHero title={t('title')} lead={t('lead')} img={sea} tall={seaTall} alt={t('alt')} />
      <Fleet full />
      <Compare />
      <section className="sec sec--light" data-head="light" aria-labelledby="jobs-title">
        <div className="sechead">
          <h2 id="jobs-title" className="h-section">{t('jobs')}</h2>
          <p className="lead">{t('jobsLead')}</p>
        </div>
        <ul className="jobs">
          {jobs.map((j) => (
            <li key={j.t}>
              <h3>{j.t}</h3>
              <p>{j.d}</p>
            </li>
          ))}
        </ul>
      </section>
      <ContactCta />
    </div>
  );
}
