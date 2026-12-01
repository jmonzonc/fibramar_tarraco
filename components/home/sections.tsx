import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { WorksGallery } from './works-gallery';
import { MAP } from './map-data';

/** Names as listed on Fibramar's own clients page (fibramartarraco.com/clientes). */
const CLIENTS = ['Lady Tatiana', 'Katara II', 'Fortuny', 'Sundara', 'Hetairos', 'Callisto', 'Forever One', 'Fancy One', 'Menura', 'Psyrax', 'Tiziana', 'Emotion', 'Sinera', 'Syl', 'Zig Zag', 'Tres Llops', 'Hellix', 'Marseille'];

export async function Trust() {
  const t = await getTranslations('home.trust');
  const facts = t.raw('facts') as { k: string; v: string }[];
  return (
    <section className="band band--deep" aria-labelledby="trust-title">
      <div className="wrap">
        <div className="sechead">
          <h2 id="trust-title" className="h-section">{t('title')}</h2>
          <p className="muted">{t('lead')}</p>
        </div>
        <dl className="trust-facts">
          {facts.map((f) => (
            <div key={f.k}>
              <dt>{f.k}</dt>
              <dd>{f.v}</dd>
            </div>
          ))}
        </dl>
        <div className="trust-clients">
          <p className="muted">{t('clients')}</p>
          <ul>
            {CLIENTS.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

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

export async function Zone() {
  const t = await getTranslations('home.zone');
  const { local, spain } = MAP;
  const base = local.places.find((p) => p.name === 'Tarragona')!;
  return (
    <section className="band" id="zona" aria-labelledby="zone-title">
      <div className="wrap zone">
        <div className="zone-copy">
          <h2 id="zone-title" className="h-section">{t('title')}</h2>
          <p className="muted" style={{ marginTop: 18, maxWidth: '46ch' }}>{t('lead')}</p>
          <ul className="zone-list">
            {local.places.map((p) => (
              <li key={p.name}>
                {p.name}
                <small>{p.name === 'Tarragona' ? t('base') : t('travel')}</small>
              </li>
            ))}
            <li className="zone-national">
              {t('national')}
              <small>{t('onRequest')}</small>
            </li>
          </ul>
        </div>
        <div className="zone-maps">
          <figure className="map map--local">
            <svg viewBox={`0 0 ${local.w} ${local.h}`} role="img" aria-label={t('mapAria')}>
              <defs>
                <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#0c2737" />
                  <stop offset="1" stopColor="#07131c" />
                </linearGradient>
                <pattern id="contour" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
                  <path d="M0 7h14" stroke="#ffffff" strokeOpacity="0.035" />
                </pattern>
              </defs>
              <rect width={local.w} height={local.h} fill="url(#sea)" />
              {[1, 2, 3, 4, 5].map((k) => (
                <path key={k} d={local.land} fill="none" stroke="#7fa2b6" strokeOpacity={0.16 - k * 0.025} transform={`translate(${k * 4},${k * 13})`} />
              ))}
              <path d={local.land} fill="#15374b" />
              <path d={local.land} fill="url(#contour)" />
              <path d={local.land} fill="none" stroke="#8fb0c2" strokeWidth={1.4} />
              <path
                className="map-route"
                d={`M${local.places[0].xy[0]},${local.places[0].xy[1] + 22} ${local.places.map((p) => `L${p.xy[0]},${p.xy[1] + 22}`).join(' ')}`}
                fill="none"
                stroke="#eef2f4"
                strokeOpacity={0.4}
                strokeDasharray="2 7"
                strokeLinecap="round"
              />
              <circle cx={base.xy[0]} cy={base.xy[1]} r={26} fill="none" stroke="#fff" strokeOpacity={0.35} className="map-pulse" />
              {local.places.map((p) => {
                const isBase = p.name === 'Tarragona';
                const below = p.name === 'Salou' || p.name === 'Torredembarra';
                return (
                  <g key={p.name}>
                    <circle cx={p.xy[0]} cy={p.xy[1]} r={isBase ? 8 : 5} fill={isBase ? '#fff' : '#a2b4c0'} />
                    <text x={p.xy[0]} y={below ? p.xy[1] + 34 : p.xy[1] - 18} fill="#eef2f4" fontSize={isBase ? 24 : 19} fontWeight={isBase ? 600 : 400} textAnchor="middle">
                      {p.name}
                    </text>
                  </g>
                );
              })}
              <text x={local.w * 0.62} y={local.h - 40} fill="#5f7d8f" fontSize={18} letterSpacing="2">
                {t('sea')}
              </text>
            </svg>
          </figure>
          <figure className="map map--spain">
            <svg viewBox={`0 0 ${spain.w} ${spain.h}`} role="img" aria-label={t('spainAria')}>
              <path d={spain.land} fill="#102a39" stroke="#8fb0c2" strokeWidth={1} />
              {[40, 90, 150, 220].map((r) => (
                <circle key={r} cx={spain.base[0]} cy={spain.base[1]} r={r} fill="none" stroke="#eef2f4" strokeOpacity={0.18} strokeDasharray="2 6" />
              ))}
              <circle cx={spain.base[0]} cy={spain.base[1]} r={7} fill="#fff" />
            </svg>
            <figcaption>{t('spainCaption')}</figcaption>
          </figure>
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
