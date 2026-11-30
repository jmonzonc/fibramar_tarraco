import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { WorksGallery } from './works-gallery';

const BRANDS = ['Awlgrip', 'Alexseal', 'Hempel', 'International', 'Jotun', 'Epifanes', 'Sikkens', 'Stoppani'];

/** Real testimonials only. Add entries verbatim with the client's permission; the section stays hidden while empty. */
const TESTIMONIALS: { quote: string; author: string; boat?: string }[] = [];

export async function BrandsMarquee() {
  const t = await getTranslations('home.brands');
  const row = BRANDS.map((b) => (
    <span key={b} className="marquee-item">
      {b}
    </span>
  ));
  return (
    <section className="band band--tight" aria-labelledby="brands-title">
      <div className="wrap">
        <p id="brands-title" className="muted">{t('title')}</p>
      </div>
      <div className="marquee" role="list" aria-label={BRANDS.join(', ')}>
        <div className="marquee-track" aria-hidden="true">
          {row}
          {row}
        </div>
      </div>
    </section>
  );
}

export async function Works() {
  const t = await getTranslations('home.works');
  const items = t.raw('items') as { boat: string; job: string }[];
  return (
    <section className="band band--deep" id="trabajos" aria-labelledby="works-title">
      <div className="wrap">
        <div className="sechead">
          <h2 id="works-title" className="h-section">{t('title')}</h2>
          <p className="muted">{t('intro')}</p>
        </div>
        <WorksGallery items={items} pending={t('pending')} prev={t('prev')} next={t('next')} />
      </div>
    </section>
  );
}

export async function Testimonials() {
  if (TESTIMONIALS.length === 0) return null;
  const t = await getTranslations('home.testimonials');
  return (
    <section className="band" aria-labelledby="testi-title">
      <div className="wrap">
        <h2 id="testi-title" className="h-section">{t('title')}</h2>
        {TESTIMONIALS.map((q) => (
          <figure key={q.author} className="testi">
            <blockquote>{q.quote}</blockquote>
            <figcaption>
              {q.author}
              {q.boat ? ` · ${q.boat}` : ''}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

const PLACES = [
  { name: 'Vilanova i la Geltrú', lon: 1.725, lat: 41.224 },
  { name: 'Roda de Berà', lon: 1.462, lat: 41.186 },
  { name: 'Torredembarra', lon: 1.398, lat: 41.145 },
  { name: 'Tarragona', lon: 1.235, lat: 41.105, base: true },
];

export async function Zone() {
  const t = await getTranslations('home.zone');
  const X = (l: number) => 60 + ((l - 1.18) / (1.8 - 1.18)) * 680;
  const Y = (l: number) => 440 - ((l - 41.06) / (41.26 - 41.06)) * 360;
  const P = PLACES.map((p) => [X(p.lon), Y(p.lat) + 14] as const).reverse();
  let coast = `M0,${P[0][1] + 40} C40,${P[0][1] + 30} ${P[0][0] - 40},${P[0][1] + 6} ${P[0][0]},${P[0][1]}`;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1];
    const b = P[i];
    const dx = (b[0] - a[0]) / 2;
    coast += ` C${a[0] + dx},${a[1] - (b[1] - a[1]) * 0.05} ${b[0] - dx},${b[1] + (a[1] - b[1]) * 0.1} ${b[0]},${b[1]}`;
  }
  coast += ` C${P[3][0] + 60},${P[3][1] - 30} 760,90 800,70`;
  return (
    <section className="band" id="zona" aria-labelledby="zone-title">
      <div className="wrap zone">
        <div>
          <h2 id="zone-title" className="h-section">{t('title')}</h2>
          <p className="muted" style={{ marginTop: 18, maxWidth: '46ch' }}>{t('lead')}</p>
          <ul className="zone-list">
            {PLACES.slice().reverse().map((p) => (
              <li key={p.name}>
                {p.name}
                <small>{p.base ? t('base') : t('travel')}</small>
              </li>
            ))}
          </ul>
        </div>
        <div className="map">
          <svg viewBox="0 0 800 500" role="img" aria-label={t('mapAria')}>
            <path d={`${coast} L800,500 L0,500Z`} fill="#0b2534" />
            {[0, 1, 2, 3, 4].map((k) => (
              <path key={k} d={coast} fill="none" stroke="#5f7d8f" strokeWidth={k ? 1 : 1.5} strokeOpacity={k ? 0.22 - k * 0.04 : 1} transform={`translate(${k * 5},${k * 14})`} />
            ))}
            {PLACES.map((p) => {
              const x = X(p.lon);
              const y = Y(p.lat);
              return (
                <g key={p.name}>
                  {p.base && <circle cx={x} cy={y} r={20} fill="none" stroke="#fff" strokeOpacity={0.35} className="map-pulse" />}
                  <circle cx={x} cy={y} r={p.base ? 8 : 5} fill={p.base ? '#fff' : '#a2b4c0'} />
                  <text x={x - 12} y={y - 18} fill="#eef2f4" fontSize={p.base ? 20 : 16} textAnchor="end">
                    {p.name}
                  </text>
                </g>
              );
            })}
            <text x={560} y={420} fill="#5f7d8f" fontSize={15}>
              {t('sea')}
            </text>
          </svg>
        </div>
      </div>
    </section>
  );
}

export async function ContactCta() {
  const t = await getTranslations('home.contact');
  const locale = await getLocale();
  return (
    <section className="band band--deep" aria-labelledby="cta-title">
      <div className="wrap cta">
        <h2 id="cta-title" className="h-display">{t('title')}</h2>
        <div className="cta-side">
          <p className="muted">{t('lead')}</p>
          <div className="ch-actions">
            <Link className="btn btn--solid" href={`/${locale}/contacto`}>{t('form')}</Link>
            <a className="btn" href="https://wa.me/34609874869" target="_blank" rel="noopener noreferrer">{t('whatsapp')}</a>
          </div>
          <dl className="cta-facts">
            <div><dt>{t('phone')}</dt><dd><a href="tel:+34609874869">+34 609 874 869</a></dd></div>
            <div><dt>{t('email')}</dt><dd><a href="mailto:info@fibramartarraco.com">info@fibramartarraco.com</a></dd></div>
            <div><dt>{t('workshop')}</dt><dd>Muelle de Lérida B1, local 15 · 43004 Tarragona</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}
