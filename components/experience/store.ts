'use client';

import { useSyncExternalStore } from 'react';

/** Topcoat colours offered in the paint chapter. `ink` is the text colour that reads on top of each one. */
export const PAINTS = [
  { id: 'navy', hex: '#06405f', ink: '#eef2f4' },
  { id: 'white', hex: '#f1f3f2', ink: '#07131c' },
  { id: 'silver', hex: '#a9b1b6', ink: '#07131c' },
  { id: 'graphite', hex: '#2b3238', ink: '#eef2f4' },
  { id: 'green', hex: '#123d33', ink: '#eef2f4' },
  { id: 'burgundy', hex: '#5a1420', ink: '#eef2f4' },
  { id: 'champagne', hex: '#c2ae8a', ink: '#07131c' },
] as const;

/** Paint system on a steel hull, outside in. */
export const LAYERS = [
  { id: 'paint', swatch: '#f1f3f2' },
  { id: 'primer', swatch: '#8c989f' },
  { id: 'fairing', swatch: '#dcb98a' },
  { id: 'epoxy', swatch: '#2f6f66' },
  { id: 'steel', swatch: 'linear-gradient(135deg,#6d757b,#c3cacf 48%,#7b848a)' },
] as const;

/** `at` is where the rail jumps to; `from` is where the copy of each chapter takes over. */
export const CHAPTERS = [
  { id: 'intro', at: 0, from: 0 },
  { id: 'dry', at: 0.17, from: 0.085 },
  { id: 'repair', at: 0.29, from: 0.24 },
  { id: 'layers', at: 0.53, from: 0.49 },
  { id: 'paint', at: 0.8, from: 0.735 },
  { id: 'launch', at: 1, from: 0.9 },
] as const;

/** Where the hull turns from delivered white to the chosen colour. The lights dip here, so the change is never seen. */
export const PAINT_FROM = CHAPTERS[4].from;

export const REPAIR_RANGE = [0.29, 0.455] as const;
export const LAYER_RANGE = [0.53, 0.68] as const;
export const REPAIR_STEPS = ['diagnosis', 'grind', 'laminate', 'fair', 'finish'] as const;

type State = {
  paint: number;
  paintNonce: number;
  ready: boolean;
  chapter: number;
  repairStep: number;
  layerStep: number;
};

let state: State = { paint: 0, paintNonce: 0, ready: false, chapter: 0, repairStep: 0, layerStep: 0 };
const listeners = new Set<() => void>();

/** Mutable, per-frame values. Read in useFrame; never trigger renders. */
export const live = {
  progress: 0,
  smooth: 0,
  awakeUntil: 0,
  /** pointer position over the stage, −1…1; drives the inspection lamp */
  px: 0.15,
  py: 0,
  pointer: false,
  /** user drag around the boat, radians */
  orbit: 0,
  orbitTarget: 0,
  dragging: false,
  invalidate: () => {},
};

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
  let i = 0;
  while (i < CHAPTERS.length - 1 && p >= CHAPTERS[i + 1].from) i++;
  return i;
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
