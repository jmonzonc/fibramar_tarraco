'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { MAP } from './map-data';

const { local, spain } = MAP;
const BASE = local.places.findIndex((p) => p.name === 'Tarragona');
const NATIONAL = -1;
/** labels sit over land except where two ports are too close */
const BELOW = new Set(['Salou', 'Torredembarra']);

function route(i: number) {
  const [x0, y0] = local.places[BASE].xy;
  const [x1, y1] = local.places[i].xy;
  return `M${x0},${y0}Q${(x0 + x1) / 2},${Math.max(y0, y1) + 34 + Math.abs(x1 - x0) * 0.16} ${x1},${y1}`;
}

export function Zone() {
  const t = useTranslations('home.zone');
  const [sel, setSel] = useState(BASE);
  const pick = (i: number) => ({ onPointerEnter: () => setSel(i), onFocus: () => setSel(i), onClick: () => setSel(i) });
  return (
    <section className="sec sec--light zone" data-head="light" id="zona" aria-labelledby="zone-title">
      <div className="zone-copy">
        <h2 id="zone-title" className="h-section">{t('title')}</h2>
        <p className="lead">{t('lead')}</p>
        <ul className="ports">
          {local.places.map((p, i) => (
            <li key={p.name}>
              <button type="button" aria-pressed={sel === i} {...pick(i)}>
                <span>{t(`ports.${p.name}`)}</span>
                <small>{i === BASE ? t('base') : t('travel')}</small>
              </button>
            </li>
          ))}
          <li>
            <button type="button" aria-pressed={sel === NATIONAL} {...pick(NATIONAL)}>
              <span>{t('national')}</span>
              <small>{t('onRequest')}</small>
            </button>
          </li>
        </ul>
      </div>
      <div className="maps" data-national={sel === NATIONAL}>
        <svg className="map map--local" viewBox={`0 -200 ${local.w} 940`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={t('mapAria')}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((k) => (
            <path key={k} className="map-depth" d={local.land} transform={`translate(${k * 5},${k * k * 3.4 + k * 12})`} style={{ opacity: 0.66 - k * 0.07 }} />
          ))}
          <path className="map-land" d={local.land} />
          <rect className="map-land" x={-1000} y={-1000} width={3000} height={1004} />
          {sel >= 0 && sel !== BASE && <path key={sel} className="map-route" d={route(sel)} pathLength={1} />}
          <circle className="map-pulse" cx={local.places[BASE].xy[0]} cy={local.places[BASE].xy[1]} r={30} />
          {local.places.map((p, i) => (
            <g key={p.name} className="map-port" data-on={sel === i} data-base={i === BASE} onPointerEnter={() => setSel(i)} onClick={() => setSel(i)}>
              <circle className="hit" cx={p.xy[0]} cy={p.xy[1]} r={34} />
              <circle cx={p.xy[0]} cy={p.xy[1]} r={i === BASE ? 10 : 6} />
              <text x={i === local.places.length - 1 ? p.xy[0] + 90 : p.xy[0]} y={BELOW.has(p.name) ? p.xy[1] + 38 : p.xy[1] - 22} textAnchor={i === local.places.length - 1 ? 'end' : 'middle'}>{t(`ports.${p.name}`)}</text>
            </g>
          ))}
          <text className="map-sea" x={560} y={600}>{t('sea')}</text>
        </svg>
        <svg className="map map--spain" viewBox={`-60 -30 ${spain.w + 120} ${spain.h + 60}`} aria-hidden="true">
          <path className="map-land" d={spain.land} />
          {[60, 130, 210, 300, 400].map((r, i) => (
            <circle key={r} className="map-ring" cx={spain.base[0]} cy={spain.base[1]} r={r} style={{ transitionDelay: `${i * 60}ms` }} />
          ))}
          <circle className="map-base" cx={spain.base[0]} cy={spain.base[1]} r={8} />
        </svg>
      </div>
    </section>
  );
}
