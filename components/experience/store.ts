'use client';

import { useSyncExternalStore } from 'react';

/** Megayacht topcoat palette (two-pack polyurethane). */
export const PAINTS = [
  { id: 'navy', hex: '#043046' },
  { id: 'white', hex: '#f1f2f0' },
  { id: 'silver', hex: '#a7adb1' },
  { id: 'graphite', hex: '#2b3136' },
  { id: 'midnight', hex: '#0d1a2e' },
  { id: 'champagne', hex: '#bcae93' },
] as const;

/** Paint system on a steel hull, outside in. */
export const LAYERS = [
  { id: 'paint', swatch: '#043046' },
  { id: 'primer', swatch: '#b4bcc1' },
  { id: 'fairing', swatch: '#d8c9ab' },
  { id: 'epoxy', swatch: '#6f8279' },
  { id: 'steel', swatch: '#8d949a' },
] as const;

/** Scroll keyframes. p = normalised progress through the story section. */
export const CHAPTERS = [
  { id: 'intro', center: 0.0 },
  { id: 'dry', center: 0.15 },
  { id: 'repair', center: 0.38 },
  { id: 'layers', center: 0.62 },
  { id: 'paint', center: 0.83 },
  { id: 'launch', center: 1.0 },
] as const;

export const REPAIR_RANGE = [0.3, 0.46] as const;
export const LAYER_RANGE = [0.54, 0.7] as const;
export const REPAIR_STEPS = ['diagnosis', 'grind', 'laminate', 'fair', 'finish'] as const;

type State = {
  paint: number;
  paintNonce: number;
  paintFromWhite: boolean;
  ready: boolean;
  chapter: number;
  repairStep: number;
  layerStep: number;
};

let state: State = { paint: 1, paintNonce: 0, paintFromWhite: false, ready: false, chapter: 0, repairStep: 0, layerStep: 0 };
const listeners = new Set<() => void>();

/** Mutable, per-frame values. Read in useFrame; never trigger renders. */
export const live = { progress: 0, smooth: 0, awakeUntil: 0, invalidate: () => {} };

/** The canvas renders on demand; anything that moves keeps it awake for `sec` more seconds. */
export function wake(sec = 0.3) {
  live.awakeUntil = Math.max(live.awakeUntil, performance.now() / 1000 + sec);
  live.invalidate();
}

export function setState(patch: Partial<State>) {
  let changed = false;
  for (const k in patch) {
    const key = k as keyof State;
    if (state[key] !== patch[key]) changed = true;
  }
  if (!changed) return;
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function getState() {
  return state;
}

export function useExperience<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => selector(state),
    () => selector(state),
  );
}

export function chapterOf(p: number) {
  let best = 0;
  let d = Infinity;
  CHAPTERS.forEach((c, i) => {
    const dd = Math.abs(p - c.center);
    if (dd < d) {
      d = dd;
      best = i;
    }
  });
  return best;
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
