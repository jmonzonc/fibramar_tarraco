import { setRequestLocale } from 'next-intl/server';
import { StudioStory } from '@/components/studio/story';
import { ServicesList } from '@/components/home/services-list';
import { BrandsMarquee, Works, Testimonials, Zone, ContactCta } from '@/components/home/sections';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="xp">
      <StudioStory />
      <div className="after">
        <ServicesList />
        <BrandsMarquee />
        <Works />
        <Testimonials />
        <Zone />
        <ContactCta />
      </div>
    </div>
  );
}
