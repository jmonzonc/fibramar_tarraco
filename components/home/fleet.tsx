import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { CLIENTS, FLEET, hullPlan } from '@/lib/fleet';

const LONGEST = FLEET[0].loa;
const SCALE = [0, 20, 40, 60, 80, 100, 120];

function Boat({ boat, painted }: { boat: (typeof FLEET)[number]; painted?: boolean }) {
  const p = hullPlan(boat.loa, boat.beam);
  return (
    <span className={`boat-layer${painted ? ' boat-layer--paint' : ''}`} aria-hidden={painted || undefined}>
      <svg viewBox={`0 0 ${boat.loa} ${boat.beam}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path className="boat-hull" d={p.hull} />
        <path className="boat-line" d={p.house} />
        <path className="boat-line" d={p.swim} />
        <circle className="boat-line" {...p.pad} />
      </svg>
      <span className="boat-name">{boat.name}</span>
    </span>
  );
}

/** Real megayacht clients in plan view, moored stern-to, lengths on one scale. On hover each hull takes a coat of the brand blue. */
export async function Fleet({ full = false }: { full?: boolean }) {
  const t = await getTranslations('home.fleet');
  const locale = await getLocale();
  return (
    <section className="sec sec--light fleet" data-head="light" aria-labelledby="fleet-title">
      <div className="fleet-head">
        <h2 id="fleet-title" className="h-section">{t('title')}</h2>
        <p className="lead">{t('lead')}</p>
      </div>
      {/* a drawing with Latin names and a metre scale: it reads left to right in every language */}
      <div className="quay" dir="ltr">
        <ul className="berths">
          {FLEET.map((b) => (
            <li key={b.name} className="berth" style={{ ['--len' as string]: b.loa / LONGEST }}>
              <span className="lines" aria-hidden="true" />
              <span className="boat" style={{ aspectRatio: `${b.loa} / ${b.beam}` }}>
                <Boat boat={b} />
                <Boat boat={b} painted />
              </span>
              <span className="berth-info">
                <b dir="auto">{b.loa} {t('m')}</b>
                <span>{b.yard}, {b.year}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="ruler" aria-hidden="true">
          {SCALE.map((m) => (
            <span key={m} style={{ ['--at' as string]: m / LONGEST }}>{m === 120 ? `120 ${t('m')}` : m}</span>
          ))}
        </div>
      </div>
      <div className="others">
        <div>
          <h3 className="h-item">{t('others')}</h3>
          <p className="lead">{t('note')}</p>
          {!full && <Link className="tlink" href={`/${locale}/proyectos`}>{t('more')}</Link>}
        </div>
        <ul className="names">
          {CLIENTS.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
