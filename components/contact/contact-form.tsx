'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { hullPlan } from '@/lib/fleet';

const SERVICES = ['paint', 'carbon', 'repair', 'refit', 'osmosis', 'polish', 'other'] as const;
const BOATS = ['motor', 'sail', 'mega', 'classic', 'work'] as const;
const TIMINGS = ['urgent', 'months', 'season', 'flexible'] as const;
const MAX = 125;

type Fields = { service: string[]; boat: string; length: number | null; location: string; timing: string; message: string; name: string; phone: string; email: string };
type Errors = Partial<Record<'name' | 'phone' | 'message', boolean>>;

const EMPTY: Fields = { service: [], boat: '', length: null, location: '', timing: '', message: '', name: '', phone: '', email: '' };

/** Hands the request to WhatsApp or email as plain text, so no lead depends on a backend. The text is on screen as it grows. */
export function ContactForm() {
  const t = useTranslations('contact');
  const f = useTranslations('contact.form');
  const [v, setV] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const set = <K extends keyof Fields>(k: K, value: Fields[K]) => {
    setV((p) => ({ ...p, [k]: value }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: false }));
  };

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('s');
    if (s && (SERVICES as readonly string[]).includes(s)) setV((p) => ({ ...p, service: [s] }));
  }, []);

  const lines = useMemo(() => {
    const row = (label: string, value: string) => (value ? `${label}: ${value}` : '');
    return [
      row(f('service'), v.service.map((s) => f(`services.${s}`)).join(', ')),
      row(f('boat'), [v.boat && f(`boats.${v.boat}`), v.length && `${v.length} m`].filter(Boolean).join(', ')),
      row(f('location'), v.location.trim()),
      row(f('timing'), v.timing && f(`timings.${v.timing}`)),
      v.message.trim(),
      row(f('name'), v.name.trim()),
      row(f('phone'), v.phone.trim()),
      row(f('email'), v.email.trim()),
    ].filter(Boolean);
  }, [v, f]);

  const text = [f('waIntro'), ...lines].join('\n');

  const check = () => {
    const e: Errors = { name: !v.name.trim(), phone: v.phone.replace(/\D/g, '').length < 9, message: !v.message.trim() && v.service.length === 0 };
    setErrors(e);
    const first = (['message', 'name', 'phone'] as const).find((k) => e[k]);
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return !first;
  };

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!check()) return;
    window.open(`https://wa.me/34609874869?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    setSent(true);
  };
  const mail = () => {
    if (check()) window.location.href = `mailto:info@fibramartarraco.com?subject=${encodeURIComponent(f('subject'))}&body=${encodeURIComponent(text)}`;
  };

  const len = v.length ?? 24;
  const plan = hullPlan(MAX, 17);

  const field = (k: 'location' | 'name' | 'phone' | 'email', p: React.InputHTMLAttributes<HTMLInputElement> & { optional?: boolean }) => {
    const { optional, ...rest } = p;
    const bad = (errors as Record<string, boolean>)[k];
    return (
      <div className="field">
        <label htmlFor={`f-${k}`}>{f(k)}{optional && <small> ({f('optional')})</small>}</label>
        <input id={`f-${k}`} name={k} value={v[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={bad || undefined} aria-describedby={bad ? `e-${k}` : undefined} {...rest} />
        {bad && <p className="err" id={`e-${k}`}>{f(k === 'name' ? 'errName' : 'errPhone')}</p>}
      </div>
    );
  };

  return (
    <div className="contact" data-head="light">
      <form ref={form} className="form" onSubmit={send} noValidate>
        <fieldset>
          <legend>{f('service')}</legend>
          <div className="chips">
            {SERVICES.map((s) => (
              <label key={s} className="chip">
                <input type="checkbox" checked={v.service.includes(s)} onChange={(e) => {
                  set('service', e.target.checked ? [...v.service, s] : v.service.filter((x) => x !== s));
                  setErrors((x) => ({ ...x, message: false }));
                }} />
                <span>{f(`services.${s}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{f('boat')}</legend>
          <div className="chips">
            {BOATS.map((s) => (
              <label key={s} className="chip">
                <input type="radio" name="boat" checked={v.boat === s} onChange={() => set('boat', s)} />
                <span>{f(`boats.${s}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field length">
          <label htmlFor="f-length">{f('length')}</label>
          <output htmlFor="f-length" data-set={v.length !== null}>{v.length !== null ? `${v.length} m` : ''}</output>
          <div className="length-draw" dir="ltr" data-set={v.length !== null} style={{ ['--s' as string]: len / MAX }} aria-hidden="true">
            <svg viewBox={`0 0 ${MAX} 17`}>
              <path d={plan.hull} />
              <path className="boat-line" d={plan.house} />
            </svg>
          </div>
          <input id="f-length" dir="ltr" type="range" min={5} max={MAX} value={len} onChange={(e) => set('length', +e.target.value)} />
        </div>

        <div className="pair">
          {field('location', { placeholder: f('phLocation'), optional: true })}
          <div className="field">
            <label htmlFor="f-timing">{f('timing')}<small> ({f('optional')})</small></label>
            <select id="f-timing" value={v.timing} onChange={(e) => set('timing', e.target.value)}>
              <option value=""></option>
              {TIMINGS.map((s) => (
                <option key={s} value={s}>{f(`timings.${s}`)}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="f-message">{f('message')}</label>
          <textarea id="f-message" name="message" rows={4} placeholder={f('phMessage')} value={v.message} onChange={(e) => set('message', e.target.value)} aria-invalid={errors.message || undefined} aria-describedby={errors.message ? 'e-message' : undefined} />
          {errors.message && <p className="err" id="e-message">{f('errMessage')}</p>}
        </div>

        <div className="pair">
          {field('name', { autoComplete: 'name' })}
          {field('phone', { type: 'tel', dir: 'ltr', autoComplete: 'tel', inputMode: 'tel' })}
        </div>
        {field('email', { type: 'email', dir: 'ltr', autoComplete: 'email', optional: true })}

        <div className="actions">
          <button type="submit" className="btn btn--ink">{f('submit')}</button>
          <button type="button" className="btn btn--line" onClick={mail}>{f('submitAlt')}</button>
        </div>
        <p className="hint" role="status">{sent ? f('sent') : f('photos')}</p>
      </form>

      <aside className="preview">
        <div className="preview-card">
          <h2>{t('preview')}</h2>
          <div className="bubble" data-empty={lines.length === 0}>
            <p>{f('waIntro')}</p>
            {lines.map((l) => (
              <p key={l.split(':')[0]}>{l}</p>
            ))}
          </div>
          {lines.length === 0 && <p className="preview-empty">{t('empty')}</p>}
        </div>
        <div className="direct">
          <h2>{t('direct')}</h2>
          <a className="direct-tel" dir="ltr" href="tel:+34609874869">+34 609 874 869</a>
          <a href="mailto:info@fibramartarraco.com">info@fibramartarraco.com</a>
          <p dir="ltr">{t('address')}</p>
          <p>{t('hours')}</p>
          <a className="tlink" href="https://www.google.com/maps/search/?api=1&query=Fibramar+Tarraco+Muelle+de+L%C3%A9rida+Tarragona" target="_blank" rel="noopener noreferrer">{t('map')}</a>
        </div>
      </aside>
    </div>
  );
}
