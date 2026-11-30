'use client';

import { useSyncExternalStore } from 'react';

export const PAINTS = [
  { id: 'navy', hex: '#043046' },
  { id: 'white', hex: '#eceeec' },
  { id: 'graphite', hex: '#2b3136' },
  { id: 'flag', hex: '#1d4b9c' },
  { id: 'racing', hex: '#a8231b' },
  { id: 'green', hex: '#15372b' },
] as const;

export const LAYERS = [
  { id: 'paint', swatch: '#043046' },
  { id: 'gelcoat', swatch: '#eef0ee' },
  { id: 'glass', swatch: '#bfd8cf' },
  { id: 'kevlar', swatch: '#d4a62a' },
  { id: 'carbon', swatch: '#16181a' },
] as const;

/** Scroll keyframes. p = normalised progress through the story section. */
export const CHAPTERS = [
  { id: 'intro', center: 0.0 },
  { id: 'dry', center: 0.16 },
  { id: 'repair', center: 0.38 },
  { id: 'layers', center: 0.62 },
  { id: 'paint', center: 0.8 },
  { id: 'launch', center: 1.0 },
] as const;

export const REPAIR_RANGE = [0.3, 0.46] as const;
export const REPAIR_STEPS = ['diagnosis', 'grind', 'laminate', 'fair', 'finish'] as const;

type State = {
  paint: number;
  paintNonce: number;
  paintFromWhite: boolean;
  ready: boolean;
  chapter: number;
  repairStep: number;
};

let state: State = { paint: 0, paintNonce: 0, paintFromWhite: false, ready: false, chapter: 0, repairStep: 0 };
const listeners = new Set<() => void>();

/** Mutable, per-frame values. Read in useFrame; never trigger renders. */
export const live = { progress: 0, smooth: 0 };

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
