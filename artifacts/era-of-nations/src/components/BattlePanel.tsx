import { useMemo } from "react";
import { CountryFlag } from "@/components/CountryFlag";
import { countryDisplayName } from "@/lib/countryNamesTr";
import type { ArmyState, CountryOverride } from "@workspace/game-engine";

interface BattlePanelProps {
  armies?: Record<string, ArmyState>;
  playerCountryIso3: string;
  warsByCountry?: Record<string, string[]>;
  atWarWith?: string[];
  countryOverrides?: Record<string, CountryOverride>;
}

function headcount(armies: ArmyState[]): number {
  return armies.reduce(
    (sum, a) =>
      sum +
      Object.values(a.composition ?? {}).reduce((s, n) => s + (n ?? 0), 0),
    0,
  );
}

/**
 * BattlePanel — fixed screen-space HUD shown whenever the player's army
 * is actively engaged in combat.  Position is `fixed` so it never slides
 * when the user pans/zooms the map.
 *
 * Layout (top → bottom):
 *   1. Player soldiers + flag
 *   2. Animated sword clash icon
 *   3. Enemy soldiers + flag
 */
export function BattlePanel({
  armies,
  playerCountryIso3,
  warsByCountry,
  atWarWith,
  countryOverrides,
}: BattlePanelProps) {
  const battles = useMemo(() => {
    if (!armies || !playerCountryIso3) return [];

    // Group armies by province
    const byProvince = new Map<
      string,
      { player: ArmyState[]; enemies: Map<string, ArmyState[]> }
    >();

    for (const army of Object.values(armies)) {
      if (!byProvince.has(army.provinceId)) {
        byProvince.set(army.provinceId, { player: [], enemies: new Map() });
      }
      const prov = byProvince.get(army.provinceId)!;
      if (army.countryIso3 === playerCountryIso3) {
        prov.player.push(army);
      } else {
        const wars = warsByCountry ?? {};
        const atWar =
          (wars[playerCountryIso3] ?? []).includes(army.countryIso3) ||
          (wars[army.countryIso3] ?? []).includes(playerCountryIso3) ||
          (atWarWith ?? []).includes(army.countryIso3);
        if (atWar) {
          const list = prov.enemies.get(army.countryIso3) ?? [];
          list.push(army);
          prov.enemies.set(army.countryIso3, list);
        }
      }
    }

    const result: Array<{
      provinceId: string;
      playerCount: number;
      enemies: Array<{ iso3: string; count: number }>;
    }> = [];

    for (const [provinceId, data] of byProvince) {
      if (data.player.length === 0 || data.enemies.size === 0) continue;
      const playerCount = headcount(data.player);
      const enemies = Array.from(data.enemies.entries()).map(
        ([iso3, list]) => ({ iso3, count: headcount(list) }),
      );
      result.push({ provinceId, playerCount, enemies });
    }

    return result;
  }, [armies, playerCountryIso3, warsByCountry, atWarWith]);

  if (battles.length === 0) return null;

  // Show the biggest battle (most total combatants)
  const battle = battles.reduce((best, b) => {
    const totalA =
      b.playerCount + b.enemies.reduce((s, e) => s + e.count, 0);
    const totalB =
      best.playerCount + best.enemies.reduce((s, e) => s + e.count, 0);
    return totalA > totalB ? b : best;
  }, battles[0]!);

  const totalEnemyCount = battle.enemies.reduce((s, e) => s + e.count, 0);
  const mainEnemy = battle.enemies[0]!;

  const playerName =
    countryOverrides?.[playerCountryIso3]?.name ??
    countryDisplayName(playerCountryIso3, playerCountryIso3);
  const enemyName =
    countryOverrides?.[mainEnemy.iso3]?.name ??
    countryDisplayName(mainEnemy.iso3, mainEnemy.iso3);

  // Soldier dot count (1–8) proportional to troop ratio
  const total = Math.max(1, battle.playerCount + totalEnemyCount);
  const playerDots = Math.max(
    1,
    Math.round((battle.playerCount / total) * 8),
  );
  const enemyDots = Math.max(
    1,
    Math.round((totalEnemyCount / total) * 8),
  );

  return (
    <div className="battle-panel" aria-label="Aktif Savaş">
      {/* ── Player side (top) ─────────────────────────────────── */}
      <div className="battle-panel__side battle-panel__side--player">
        <div className="battle-panel__soldiers">
          {Array.from({ length: playerDots }).map((_, i) => (
            <span
              key={i}
              className="battle-panel__dot battle-panel__dot--blue"
              style={{ animationDelay: `${i * 0.12}s` }}
            />
          ))}
        </div>
        <div className="battle-panel__country">
          <CountryFlag
            iso3={playerCountryIso3}
            flagId={countryOverrides?.[playerCountryIso3]?.flagId}
            width={28}
            height={19}
          />
          <div className="battle-panel__texts">
            <span className="battle-panel__country-name">{playerName}</span>
            <span className="battle-panel__troop-count">
              {battle.playerCount.toLocaleString("tr-TR")} birlik
            </span>
          </div>
        </div>
      </div>

      {/* ── Sword clash (middle) ───────────────────────────────── */}
      <div className="battle-panel__clash">
        <span className="battle-panel__sword battle-panel__sword--l">⚔</span>
        <div className="battle-panel__clash-center">
          <span className="battle-panel__clash-spark" />
          <span className="battle-panel__clash-label">SAVAŞ</span>
        </div>
        <span className="battle-panel__sword battle-panel__sword--r">⚔</span>
      </div>

      {/* ── Enemy side (bottom) ───────────────────────────────── */}
      <div className="battle-panel__side battle-panel__side--enemy">
        <div className="battle-panel__country">
          <CountryFlag
            iso3={mainEnemy.iso3}
            flagId={countryOverrides?.[mainEnemy.iso3]?.flagId}
            width={28}
            height={19}
          />
          <div className="battle-panel__texts">
            <span className="battle-panel__country-name">{enemyName}</span>
            <span className="battle-panel__troop-count">
              {totalEnemyCount.toLocaleString("tr-TR")} birlik
            </span>
          </div>
        </div>
        <div className="battle-panel__soldiers">
          {Array.from({ length: enemyDots }).map((_, i) => (
            <span
              key={i}
              className="battle-panel__dot battle-panel__dot--red"
              style={{ animationDelay: `${i * 0.12}s` }}
            />
          ))}
        </div>
      </div>

      {/* Extra battle count badge */}
      {battles.length > 1 && (
        <div className="battle-panel__badge">+{battles.length - 1} savaş</div>
      )}
    </div>
  );
}
