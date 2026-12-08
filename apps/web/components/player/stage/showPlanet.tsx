'use client';

import { createContext, useContext, type ReactNode } from 'react';

/**
 * Client 2026-12-08 (クオリティの提案「カットインの帯の色を星ごとに」): which planet the open show belongs to, so the shared
 * stage parts (the cut-in band, the mode title) take that planet's colours without every show passing it down. The home
 * wraps its shows in <ShowPlanetProvider>; outside one (a preview page) the parts keep their old gold-and-violet look.
 */
export type ShowPlanetId = 'saturn' | 'jupiter' | 'mercury' | 'mars' | 'venus' | 'neptune' | 'pluto' | 'uranus';

export interface PlanetLook {
  /** the band's two dark ends (left, right) */
  b0: string;
  b1: string;
  /** the band's edge lines and the title's glow */
  edge: string;
  /** a light accent (sparkles, the title's stroke highlight) */
  accent: string;
}

export const PLANET_LOOK: Record<ShowPlanetId, PlanetLook> = {
  saturn: { b0: '#2b1140', b1: '#3d1552', edge: '#ffe1f4', accent: '#ffb3e1' },
  jupiter: { b0: '#06180c', b1: '#2a2306', edge: '#fff0c2', accent: '#ffd36b' },
  mercury: { b0: '#021c26', b1: '#062a40', edge: '#d6fbff', accent: '#6ff0ff' },
  mars: { b0: '#1c0312', b1: '#2c0626', edge: '#ffd3ec', accent: '#ff4fa8' },
  venus: { b0: '#2c0f16', b1: '#3a1c10', edge: '#ffe7d6', accent: '#ffb48a' },
  neptune: { b0: '#021828', b1: '#0b0d40', edge: '#cffcff', accent: '#5cf3ff' },
  pluto: { b0: '#0a1126', b1: '#16193c', edge: '#e8f1ff', accent: '#bcd8ff' },
  uranus: { b0: '#2c1444', b1: '#3e1234', edge: '#fff0fb', accent: '#ffc2ea' },
};

const Ctx = createContext<ShowPlanetId | null>(null);

export function ShowPlanetProvider({ planet, children }: { planet: string; children: ReactNode }) {
  const id = (planet in PLANET_LOOK ? planet : null) as ShowPlanetId | null;
  return <Ctx.Provider value={id}>{children}</Ctx.Provider>;
}

export const useShowPlanet = (): ShowPlanetId | null => useContext(Ctx);

/** the look of a planet (null: the shared default — no planet known) */
export const lookOf = (p: string | null | undefined): PlanetLook | null => (p && p in PLANET_LOOK ? PLANET_LOOK[p as ShowPlanetId] : null);
