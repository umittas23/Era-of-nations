import { countryEconomySnapshot, type GameState } from "@workspace/game-engine";

export interface CountryStats {
  totalPop: number;
  totalArmy: number;
  treasury: number;
  diplomacy: number;
  oil: number;
}

/**
 * Shared economy/army/diplomacy calculation used by both single- and multiplayer headers/panels.
 * Treasury is now a real, stateful balance (see GameState.treasury) rather than a projection —
 * `gameDayOffset` is accepted for backward-compatible call sites but no longer used to derive it.
 */
export function computeCountryStats(
  state: GameState | null,
  countryIso3: string | null,
  _gameDayOffset: number,
): CountryStats {
  if (!state || !countryIso3) return { totalPop: 0, totalArmy: 0, treasury: 0, diplomacy: 0, oil: 0 };
  let army = 0;
  let provinceCount = 0;
  for (const p of Object.values(state.provinces)) {
    if (p.ownerCountryIso3 === countryIso3) { army += p.army; provinceCount++; }
  }
  const eco = countryEconomySnapshot(state, countryIso3);
  const oil = Math.round(state.oil?.[countryIso3] ?? 0);
  return {
    totalPop: eco.population,
    totalArmy: army,
    treasury: eco.treasury,
    diplomacy: Math.min(999, provinceCount * 2),
    oil,
  };
}
