import { setRequestLocale } from 'next-intl/server';
import { Story } from '@/components/experience/story';
import { ServicesList } from '@/components/home/services-list';
import { BrandsMarquee, Works, Testimonials, Zone, ContactCta, Trust } from '@/components/home/sections';
import { MobileCta } from '@/components/home/mobile-cta';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="xp">
      <Story />
      <div className="after">
        <ServicesList />
        <Trust />
        <BrandsMarquee />
        <Works />
        <Testimonials />
        <Zone />
        <ContactCta />
      </div>
      <MobileCta />
    </div>
  );
}
