'use client';

import { useSyncExternalStore } from 'react';

export const PAINTS = [
  { id: 'navy', hex: '#0b3a55' },
  { id: 'white', hex: '#eef0ee' },
  { id: 'graphite', hex: '#33393e' },
  { id: 'flag', hex: '#2152a8' },
  { id: 'racing', hex: '#b3301f' },
  { id: 'green', hex: '#1d4a39' },
] as const;

/** Hull layers, outside → inside. Colours are flat, chosen to read apart at a glance. */
export const LAYERS = [
  { id: 'paint', color: '#0b3a55' },
  { id: 'gelcoat', color: '#f2f3f1' },
  { id: 'glass', color: '#9fd0c0' },
  { id: 'kevlar', color: '#e2b23c' },
  { id: 'carbon', color: '#25292d' },
] as const;

/** One step per viewport of scroll. `group` drives the timeline headings. */
export const STEPS = [
  { id: 'intro', group: 'boat' },
  { id: 'dry', group: 'boat' },
  { id: 'diagnosis', group: 'repair' },
  { id: 'grind', group: 'repair' },
  { id: 'laminate', group: 'repair' },
  { id: 'fair', group: 'repair' },
  { id: 'finish', group: 'repair' },
  { id: 'layers', group: 'layers' },
  { id: 'paint', group: 'paint' },
  { id: 'launch', group: 'launch' },
] as const;

export const GROUPS = ['boat', 'repair', 'layers', 'paint', 'launch'] as const;
export type StepId = (typeof STEPS)[number]['id'];

type State = { step: number; paint: number; paintNonce: number; ready: boolean };

let state: State = { step: 0, paint: 0, paintNonce: 0, ready: false };
const listeners = new Set<() => void>();

export function setState(patch: Partial<State>) {
  let changed = false;
  for (const k in patch) if (state[k as keyof State] !== patch[k as keyof State]) changed = true;
  if (!changed) return;
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const getState = () => state;

export function useStudio<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => selector(state),
    () => selector(state),
  );
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const stepIndex = (id: StepId) => STEPS.findIndex((s) => s.id === id);
