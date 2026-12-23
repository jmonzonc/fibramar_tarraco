'use client';

import { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import Lenis from 'lenis';
import { getLenis, setLenis } from '@/lib/scroll';

/** Wheel and trackpad smoothing. Phones and tablets keep the browser's own scroll, untouched; reduced motion turns it off. */
export function SmoothScroll() {
  const pathname = usePathname();
  // a language change rebuilds <html>: put the frozen viewport units back
  useLayoutEffect(() => (window as Window & { fitViewport?: () => void }).fitViewport?.(), [pathname]);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce), (hover: none) and (pointer: coarse)').matches) return;
    const l = new Lenis({ lerp: 0.12, wheelMultiplier: 0.95, anchors: { offset: -72 } });
    setLenis(l);
    let id = requestAnimationFrame(function loop(t) {
      l.raf(t);
      id = requestAnimationFrame(loop);
    });
    return () => {
      cancelAnimationFrame(id);
      l.destroy();
      setLenis(null);
    };
  }, []);
  useEffect(() => {
    // the router places the page (top on a new one, where it was on the way back): drop any glide still running
    getLenis()?.scrollTo(window.scrollY, { immediate: true, force: true });
  }, [pathname]);
  return null;
}
