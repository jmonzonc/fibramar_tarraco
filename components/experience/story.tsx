'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useProgress } from '@react-three/drei';
import { scrollToY } from '@/lib/scroll';
import { CHAPTERS, LAYERS, LAYER_RANGE, PAINTS, REPAIR_RANGE, REPAIR_STEPS, chapterOf, clamp, getState, live, setState, useExperience, wake } from './store';

const Scene = dynamic(() => import('./scene'), { ssr: false });

const WHATSAPP = 'https://wa.me/34609874869';

/** Arabic keeps consecutive Latin words in one box, or the reading order would swap them. */
const split = (text: string, rtl: boolean) => (rtl ? (text.match(/[A-Za-z]\S*(?: [A-Za-z]\S*)*|\S+/g) ?? [text]) : text.split(' '));

function Words({ text, as: Tag = 'h2', className }: { text: string; as?: 'h1' | 'h2'; className?: string }) {
  const rtl = useLocale() === 'ar';
  const words = split(text, rtl);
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
  // right-to-left pages see the scene mirrored, so the copy keeps the empty side
  const flip = locale === 'ar' ? -1 : 1;
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const hasGL = useWebGL();
  const chapter = useExperience((s) => s.chapter);
  const ready = useExperience((s) => s.ready);
  const repairStep = useExperience((s) => s.repairStep);
  const paint = useExperience((s) => s.paint);
  const layerStep = useExperience((s) => s.layerStep);
  const [inView, setInView] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [turned, setTurned] = useState(false);
  const mountGL = useDeferredMount(!!hasGL);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '100px' });
    io.observe(el);
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      // measured against the stage, not the window: the phone's address bar resizes the window while scrolling
      const p = clamp(-r.top / Math.max(1, r.height - (stage.current?.offsetHeight ?? window.innerHeight)));
      live.progress = p;
      bar.current?.style.setProperty('--p', p.toFixed(4));
      const ch = chapterOf(p);
      const rp = clamp((p - REPAIR_RANGE[0]) / (REPAIR_RANGE[1] - REPAIR_RANGE[0]));
      const lp = clamp((p - LAYER_RANGE[0]) / (LAYER_RANGE[1] - LAYER_RANGE[0]));
      setState({
        chapter: ch,
        repairStep: rp < 0.18 ? 0 : rp < 0.4 ? 1 : rp < 0.66 ? 2 : rp < 0.8 ? 3 : 4,
        layerStep: lp < 0.02 ? 0 : Math.min(4, 1 + Math.floor((lp * 4.6) / 1.05)),
      });
      if (r.bottom > 0) wake(0.2);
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

  // the header sits over the scene, so it follows the scene's light
  useEffect(() => {
    const root = document.documentElement;
    if (inView && chapter >= 4 && hasGL) root.dataset.tone = 'light';
    else delete root.dataset.tone;
    return () => void delete root.dataset.tone;
  }, [chapter, inView, hasGL]);

  /* pointer: aims the inspection lamp; in the last chapters a drag walks around the boat */
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let sx = 0;
    let sy = 0;
    let start = 0;
    let held = false;
    const move = (e: PointerEvent) => {
      // a thumb scrolling the page drifts sideways: only a clearly horizontal move turns the boat
      if (held && !live.dragging) {
        const dx = Math.abs(e.clientX - sx);
        if (e.pointerType === 'mouse' || (dx > 10 && dx > Math.abs(e.clientY - sy) * 1.5)) {
          live.dragging = true;
          sx = e.clientX;
          el.dataset.drag = 'true';
        }
      }
      if (live.dragging) {
        live.orbitTarget = start - flip * ((e.clientX - sx) / window.innerWidth) * 3.4;
        setTurned(true);
      }
      if (e.pointerType === 'mouse') {
        live.pointer = true;
        live.px = flip * ((e.clientX / window.innerWidth) * 2 - 1);
        live.py = (e.clientY / window.innerHeight) * 2 - 1;
      }
      wake(0.4);
    };
    const down = (e: PointerEvent) => {
      if (getState().chapter !== 4 || (e.target as HTMLElement).closest('a,button')) return;
      held = true;
      sx = e.clientX;
      sy = e.clientY;
      start = live.orbitTarget;
    };
    const up = () => {
      held = false;
      live.dragging = false;
      delete el.dataset.drag;
      wake(1);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [flip]);

  const goTo = (i: number) => {
    const el = section.current;
    if (!el) return;
    const jump = Math.abs(chapter - i);
    scrollToY(el.offsetTop + CHAPTERS[i].at * (el.offsetHeight - (stage.current?.offsetHeight ?? window.innerHeight)) + 1, 1.2 + jump * 0.5);
  };

  const pick = (i: number) => {
    const s = getState();
    setState({ paint: i, paintNonce: s.paintNonce + 1 });
    // the colour travels with the visitor: the closing section of the page wears it
    document.documentElement.style.setProperty('--paint', PAINTS[i].hex);
    document.documentElement.style.setProperty('--paint-ink', PAINTS[i].ink);
    document.documentElement.dataset.paintInk = PAINTS[i].ink === '#07131c' ? 'dark' : 'light';
    wake(0.5);
  };

  const cls = (i: number, extra = '') => `ch ${extra}${chapter === i ? ' on' : ''}`;
  const hide = (i: number) => ({ inert: chapter !== i });

  return (
    <section ref={section} id="experiencia" className="story" aria-label={t('aria')}>
      <div ref={stage} className="stage" data-chapter={CHAPTERS[chapter].id} data-tone={chapter === 4 && hasGL !== false ? 'light' : 'dark'}>
        <div className="stage-gl" data-ready={ready} data-gl={hasGL === false ? 'off' : undefined}>{hasGL && mountGL && <Scene reduced={reduced} active={inView} />}</div>
        <div className="stage-shade" aria-hidden="true" />
        <StageLoader hasGL={hasGL} />

        <div className={cls(0, 'ch--intro')} {...hide(0)}>
          <Words as="h1" text={t('chapters.intro.title')} className="ch-title ch-title--xl" />
          <div className="ch-side">
            <p className="ch-lead">{t('chapters.intro.lead')}</p>
            <div className="ch-actions">
              <Link className="btn btn--solid" href={`/${locale}/contacto`}>{t('chapters.intro.cta')}</Link>
              <a className="btn" href={WHATSAPP} target="_blank" rel="noopener noreferrer">{t('chapters.intro.whatsapp')}</a>
            </div>
          </div>
        </div>

        <div className={cls(1)} {...hide(1)}>
          <Words text={t('chapters.dry.title')} className="ch-title" />
          <p className="ch-lead">{t('chapters.dry.lead')}</p>
        </div>

        <div className={cls(2)} {...hide(2)}>
          <Words text={t('chapters.repair.title')} className="ch-title" />
          <ol className="steps">
            {REPAIR_STEPS.map((s, i) => (
              <li key={s} data-state={i < repairStep ? 'done' : i === repairStep ? 'now' : 'next'}>
                <b>{t(`repair.${s}.name`)}</b>
                <span><i>{t(`repair.${s}.desc`)}</i></span>
              </li>
            ))}
          </ol>
        </div>

        <div className={cls(3)} {...hide(3)}>
          <Words text={t('chapters.layers.title')} className="ch-title" />
          <p className="ch-lead">{t('chapters.layers.lead')}</p>
          <ol className="steps steps--coats">
            {LAYERS.map((l, i) => (
              <li key={l.id} data-state={i < layerStep ? 'done' : i === layerStep ? 'now' : 'next'} style={{ ['--sw' as string]: l.swatch }}>
                <b>{t(`layers.${l.id}.name`)}</b>
                <span><i>{t(`layers.${l.id}.desc`)}</i></span>
              </li>
            ))}
          </ol>
        </div>

        <div className={cls(4)} {...hide(4)}>
          <Words text={t('chapters.paint.title')} className="ch-title" />
          <p className="ch-lead">{t('chapters.paint.lead')}</p>
          <div>
            <p className="paint-name" aria-live="polite">{t(`paints.${PAINTS[paint].id}`)}</p>
            <div className="swatches" role="group" aria-label={t('chapters.paint.pick')}>
              {PAINTS.map((p, i) => (
                <button key={p.id} type="button" className="swatch" style={{ ['--c' as string]: p.hex }} aria-pressed={paint === i} aria-label={t(`paints.${p.id}`)} onClick={() => pick(i)} />
              ))}
            </div>
          </div>
        </div>

        <div className={cls(5, 'ch--intro')} {...hide(5)}>
          <Words text={t('chapters.launch.title')} className="ch-title ch-title--xl" />
          <div className="ch-side">
            <p className="ch-lead">{t('chapters.launch.lead')}</p>
            <div className="ch-actions">
              <Link className="btn btn--solid" href={`/${locale}/contacto`}>{t('chapters.launch.cta')}</Link>
              <Link className="btn" href={`/${locale}/servicios`}>{t('chapters.launch.cta2')}</Link>
            </div>
          </div>
        </div>

        <p className="stage-tip" data-show={ready && hasGL !== false && ((chapter === 0 && !reduced) || (chapter === 4 && !turned))} aria-hidden="true">
          <span data-on={chapter !== 4}>{t('lampTip')}</span>
          <span data-on={chapter === 4}>{t('dragTip')}</span>
        </p>

        <nav ref={bar} className="reel" aria-label={t('railAria')}>
          {CHAPTERS.map((c, i) => {
            const end = CHAPTERS[i + 1]?.from ?? 1;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => goTo(i)}
                aria-current={chapter === i ? 'step' : undefined}
                style={{ flexGrow: Math.max(0.1, end - c.from), ['--a' as string]: c.from, ['--b' as string]: end }}
              >
                <i aria-hidden="true" />
                <span>{t(`chapters.${c.id}.short`)}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
