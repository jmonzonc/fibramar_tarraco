import { setRequestLocale } from 'next-intl/server';
import { Story } from '@/components/experience/story';
import { Fleet } from '@/components/home/fleet';
import { ServicesPanels } from '@/components/home/services-panels';
import { Compare } from '@/components/home/compare';
import { Zone } from '@/components/home/zone';
import { ContactCta } from '@/components/home/contact-cta';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="xp">
      <Story />
      <div className="after">
        <Fleet />
        <ServicesPanels />
        <Compare />
        <Zone />
        <ContactCta />
      </div>
    </div>
  );
}
