'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useProgress } from '@react-three/drei';
import { CHAPTERS, LAYERS, LAYER_RANGE, PAINTS, REPAIR_RANGE, REPAIR_STEPS, chapterOf, clamp, getState, live, setState, useExperience, wake } from './store';

const Scene = dynamic(() => import('./scene'), { ssr: false });

const WHATSAPP = 'https://wa.me/34609874869';

function Words({ text, as: Tag = 'h2', className }: { text: string; as?: 'h1' | 'h2'; className?: string }) {
  const words = text.split(' ');
  return (
    <Tag className={className} aria-label={text}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="rw" aria-hidden="true">
            <span style={{ ['--d' as string]: `${Math.round(70 * Math.pow(i, 0.8))}ms` }}>{w}</span>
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

function StageLoader({ hasGL }: { hasGL: boolean | null }) {
  const t = useTranslations('experience');
  const { progress } = useProgress();
  const ready = useExperience((s) => s.ready);
  if (hasGL === false) return null;
  return (
    <div className="stage-loader" data-done={ready} role="status" aria-live="polite">
      <span className="stage-loader-bar">
        <span style={{ transform: `scaleX(${ready ? 1 : Math.max(0.04, progress / 100)})` }} />
      </span>
      <span className="stage-loader-text">{ready ? t('loaded') : t('loading')}</span>
    </div>
  );
}

/** Mount the WebGL scene after first paint and an idle slot, so text paints first. */
function useDeferredMount(enabled: boolean) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    let id = 0;
    const raf = requestAnimationFrame(() => {
      id = w.requestIdleCallback ? w.requestIdleCallback(() => setMounted(true), { timeout: 1200 }) : window.setTimeout(() => setMounted(true), 300);
    });
    // never leave the stage waiting on a slow or failed asset
    const guard = window.setTimeout(() => setState({ ready: true }), 12000);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(id);
      clearTimeout(guard);
    };
  }, [enabled]);
  return mounted;
}

export function Story() {
  const t = useTranslations('experience');
  const locale = useLocale();
  const section = useRef<HTMLElement>(null);
  const picked = useRef(false);
  const hasGL = useWebGL();
  const chapter = useExperience((s) => s.chapter);
  const ready = useExperience((s) => s.ready);
  const repairStep = useExperience((s) => s.repairStep);
  const paint = useExperience((s) => s.paint);
  const layerStep = useExperience((s) => s.layerStep);
  const [inView, setInView] = useState(true);
  const [reduced, setReduced] = useState(false);
  const mountGL = useDeferredMount(!!hasGL);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '100px' });
    io.observe(el);
    let prevChapter = -1;
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
      live.progress = p;
      const ch = chapterOf(p);
      const rp = clamp((p - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));
      const lp = clamp((p - LAYER_RANGE[0]) / (LAYER_RANGE[1] - LAYER_RANGE[0]));
      setState({
        chapter: ch,
        repairStep: Math.min(4, Math.floor(rp * 5)),
        layerStep: lp < 0.02 ? 0 : Math.min(4, 1 + Math.floor((lp * 4.6) / 1.05)),
      });
      wake(0.2);
      if (ch === 4 && prevChapter !== 4) {
        const s = getState();
        // first visit shows the process on the delivered white hull: it is sprayed Fibramar blue
        setState({ paint: picked.current ? s.paint : 0, paintNonce: s.paintNonce + 1, paintFromWhite: !picked.current });
        wake(0.5);
      }
      prevChapter = ch;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const goTo = (i: number) => {
    const el = section.current;
    if (!el) return;
    const top = el.offsetTop + CHAPTERS[i].center * (el.offsetHeight - window.innerHeight);
    window.scrollTo({ top: i === 2 ? top - (CHAPTERS[2].center - REPAIR_RANGE[0]) * (el.offsetHeight - window.innerHeight) : top, behavior: reduced ? 'auto' : 'smooth' });
  };

  const pick = (i: number) => {
    picked.current = true;
    const s = getState();
    setState({ paint: i, paintNonce: s.paintNonce + 1, paintFromWhite: false });
    wake(0.5);
  };

  const on = (i: number) => chapter === i;

  return (
    <section ref={section} id="experiencia" className="story" aria-label={t('aria')}>
      <div className="stage">
        <div className="stage-gl" data-ready={ready}>{hasGL && mountGL && <Scene reduced={reduced} active={inView} />}</div>
        <StageLoader hasGL={hasGL} />
        <div className="stage-shade" aria-hidden="true" />

        <div className={`ch${on(0) ? ' on' : ''}`}>
          <Words as="h1" text={t('chapters.intro.title')} className="ch-title ch-title--xl" />
          <p className="ch-lead">{t('chapters.intro.lead')}</p>
          <div className="ch-actions">
            <Link className="btn btn--solid" href={`/${locale}/contacto`}>{t('chapters.intro.cta')}</Link>
            <a className="btn" href={WHATSAPP} target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20z" /></svg>
              {t('chapters.intro.whatsapp')}
            </a>
          </div>
          <p className="ch-fact"><span>{t('chapters.intro.fact1')}</span><span>{t('chapters.intro.fact2')}</span></p>
        </div>

        <div className={`ch${on(1) ? ' on' : ''}`}>
          <Words text={t('chapters.dry.title')} className="ch-title" />
          <p className="ch-lead">{t('chapters.dry.lead')}</p>
        </div>

        <div className={`ch${on(2) ? ' on' : ''}`}>
          <Words text={t('chapters.repair.title')} className="ch-title" />
          <ol className="steps">
            {REPAIR_STEPS.map((s, i) => (
              <li key={s} data-state={i < repairStep ? 'done' : i === repairStep ? 'now' : 'next'}>
                <b>{t(`repair.${s}.name`)}</b>
                <span>{t(`repair.${s}.desc`)}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className={`ch${on(3) ? ' on' : ''}`}>
          <Words text={t('chapters.layers.title')} className="ch-title" />
          <p className="ch-small">{t('chapters.layers.lead')}</p>
          <ol className="steps steps--coats">
            {LAYERS.map((l, i) => (
              <li key={l.id} data-state={i < layerStep ? 'done' : i === layerStep ? 'now' : 'next'} style={{ ['--sw' as string]: l.swatch }}>
                <b>{t(`layers.${l.id}.name`)}</b>
                <span>{t(`layers.${l.id}.desc`)}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className={`ch${on(4) ? ' on' : ''}`}>
          <Words text={t('chapters.paint.title')} className="ch-title" />
          <div className="swatches" role="group" aria-label={t('chapters.paint.pick')}>
            {PAINTS.map((p, i) => (
              <button key={p.id} type="button" className="swatch" style={{ background: p.hex }} aria-pressed={paint === i} aria-label={t(`paints.${p.id}`)} onClick={() => pick(i)} />
            ))}
          </div>
          <p className="ch-small" aria-live="polite">{t(`paints.${PAINTS[paint].id}`)}</p>
          <p className="ch-small">{t('chapters.paint.lead')}</p>
        </div>

        <div className={`ch${on(5) ? ' on' : ''}`}>
          <Words text={t('chapters.launch.title')} className="ch-title" />
          <p className="ch-lead">{t('chapters.launch.lead')}</p>
          <div className="ch-actions">
            <Link className="btn btn--solid" href={`/${locale}/contacto`}>{t('chapters.launch.cta')}</Link>
            <a className="btn" href="#servicios">{t('chapters.launch.cta2')}</a>
          </div>
        </div>

        <nav className="rail" aria-label={t('railAria')}>
          {CHAPTERS.map((c, i) => (
            <button key={c.id} type="button" onClick={() => goTo(i)} aria-current={chapter === i ? 'step' : undefined} aria-label={t(`chapters.${c.id}.short`)}>
              <span aria-hidden="true">{t(`chapters.${c.id}.short`)}</span>
              <i />
            </button>
          ))}
        </nav>
        <div className="scroll-hint" data-hide={chapter > 0} aria-hidden="true">
          <span>{t('scroll')}</span>
          <i />
        </div>
      </div>
    </section>
  );
}
