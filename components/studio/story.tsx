'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useProgress } from '@react-three/drei';
import { GROUPS, PAINTS, STEPS, clamp, getState, setState, useStudio } from './store';

const Scene = dynamic(() => import('./scene'), { ssr: false });
const WHATSAPP = 'https://wa.me/34609874869';

function Words({ text, as: Tag = 'h2', className }: { text: string; as?: 'h1' | 'h2'; className?: string }) {
  const words = text.split(' ');
  return (
    <Tag className={className} aria-label={text}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="rw" aria-hidden="true">
            <span style={{ ['--d' as string]: `${Math.round(60 * Math.pow(i, 0.8))}ms` }}>{w}</span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </Tag>
  );
}

function useWebGL() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setOk(!!(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setOk(false);
    }
  }, []);
  return ok;
}

function Loader() {
  const t = useTranslations('studio');
  const { progress } = useProgress();
  const ready = useStudio((s) => s.ready);
  return (
    <div className="st-loader" data-done={ready} role="status" aria-live="polite">
      <span className="st-loader-bar">
        <span style={{ transform: `scaleX(${ready ? 1 : Math.max(0.06, progress / 100)})` }} />
      </span>
      {ready ? t('loaded') : t('loading')}
    </div>
  );
}

export function StudioStory() {
  const t = useTranslations('studio');
  const locale = useLocale();
  const section = useRef<HTMLElement>(null);
  const hasGL = useWebGL();
  const step = useStudio((s) => s.step);
  const paint = useStudio((s) => s.paint);
  const ready = useStudio((s) => s.ready);
  const [inView, setInView] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [mount, setMount] = useState(false);
  const N = STEPS.length;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // mount WebGL after first paint so the headline paints first
  useEffect(() => {
    if (!hasGL) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(() => setMount(true), { timeout: 900 }) : window.setTimeout(() => setMount(true), 200);
    const guard = window.setTimeout(() => setState({ ready: true }), 10000);
    return () => {
      clearTimeout(id);
      clearTimeout(guard);
    };
  }, [hasGL]);

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '120px' });
    io.observe(el);
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
      const next = Math.min(N - 1, Math.floor(p * N));
      const prev = getState().step;
      if (next !== prev) {
        setState({ step: next });
        // entering the paint step re-sprays the current colour so the change is visible
        if (STEPS[next].id === 'paint') setState({ paintNonce: getState().paintNonce + 1 });
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [N]);

  const goTo = useCallback(
    (i: number) => {
      const el = section.current;
      if (!el) return;
      const k = clamp(i, 0, N - 1);
      const top = el.offsetTop + ((k + 0.5) / N) * (el.offsetHeight - window.innerHeight);
      window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
    },
    [N, reduced],
  );

  // arrow keys move between steps while the story is on screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!inView) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(getState().step + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(getState().step - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo, inView]);

  const pick = (i: number) => setState({ paint: i, paintNonce: getState().paintNonce + 1 });
  const id = STEPS[step].id;
  const group = STEPS[step].group;

  return (
    <section ref={section} id="experiencia" className="st" style={{ height: `${(N + 1) * 100}vh` }} aria-label={t('aria')}>
      <div className="st-stage">
        <div className="st-gl" data-ready={ready}>
          {hasGL && mount && <Scene reduced={reduced} active={inView} />}
        </div>
        {hasGL !== false && <Loader />}
        <div className="st-shade" aria-hidden="true" />

        <div className="st-copy" key={id} aria-live="polite">
          {id === 'intro' ? (
            <>
              <Words as="h1" text={t('steps.intro.title')} className="st-title st-title--xl" />
              <p className="st-lead">{t('steps.intro.lead')}</p>
              <div className="ch-actions">
                <Link className="btn btn--solid" href={`/${locale}/contacto`}>{t('cta')}</Link>
                <a className="btn" href={WHATSAPP} target="_blank" rel="noopener noreferrer">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20z" /></svg>
                  WhatsApp 609 874 869
                </a>
              </div>
            </>
          ) : (
            <>
              {group === 'repair' && (
                <p className="st-count">
                  {t('repairCount', { n: STEPS.filter((s) => s.group === 'repair').findIndex((s) => s.id === id) + 1, total: 5 })}
                </p>
              )}
              <Words text={t(`steps.${id}.title`)} className="st-title" />
              <p className="st-lead">{t(`steps.${id}.lead`)}</p>
              {id === 'paint' && (
                <>
                  <div className="swatches" role="group" aria-label={t('steps.paint.pick')}>
                    {PAINTS.map((p, i) => (
                      <button key={p.id} type="button" className="swatch" style={{ background: p.hex }} aria-pressed={paint === i} aria-label={t(`paints.${p.id}`)} onClick={() => pick(i)} />
                    ))}
                  </div>
                  <p className="st-small" aria-live="polite">{t(`paints.${PAINTS[paint].id}`)}</p>
                </>
              )}
              {id === 'launch' && (
                <div className="ch-actions">
                  <Link className="btn btn--solid" href={`/${locale}/contacto`}>{t('cta')}</Link>
                  <a className="btn" href="#servicios">{t('steps.launch.cta2')}</a>
                </div>
              )}
            </>
          )}
        </div>

        <nav className="st-timeline" aria-label={t('timelineAria')}>
          <div className="st-groups">
            {GROUPS.map((g) => {
              const items = STEPS.map((s, i) => ({ ...s, i })).filter((s) => s.group === g);
              const active = group === g;
              return (
                <div key={g} className="st-group" data-active={active} style={{ flexGrow: items.length }}>
                  <button type="button" className="st-group-name" onClick={() => goTo(items[0].i)} aria-current={active ? 'step' : undefined}>
                    {t(`groups.${g}`)}
                  </button>
                  <div className="st-ticks">
                    {items.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="st-tick"
                        data-state={s.i < step ? 'done' : s.i === step ? 'now' : 'next'}
                        onClick={() => goTo(s.i)}
                        aria-label={t(`steps.${s.id}.short`)}
                        title={t(`steps.${s.id}.short`)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="st-arrows">
            <button type="button" className="btn btn--icon" onClick={() => goTo(step - 1)} disabled={step === 0} aria-label={t('prev')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <span className="st-counter" aria-hidden="true">
              {step + 1}/{N}
            </span>
            <button type="button" className="btn btn--icon" onClick={() => goTo(step + 1)} disabled={step === N - 1} aria-label={t('next')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </nav>
      </div>
    </section>
  );
}
