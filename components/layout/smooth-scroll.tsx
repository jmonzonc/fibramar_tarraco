'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Lenis from 'lenis';
import { getLenis, setLenis } from '@/lib/scroll';

/** Wheel and trackpad smoothing. Touch keeps the native scroll; reduced motion turns it off. */
export function SmoothScroll() {
  const pathname = usePathname();
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
    if (!window.location.hash) getLenis()?.scrollTo(0, { immediate: true, force: true });
  }, [pathname]);
  return null;
}
