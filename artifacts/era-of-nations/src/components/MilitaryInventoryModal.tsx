/**
 * Silah Deposu — fabrika üretimi ve ticaretle gelen stok.
 * Silah · Zırhlı Araç · Tank + Füzeler
 */
import { useMemo } from "react";
import { X, Rocket } from "lucide-react";
import type { GameState } from "@workspace/game-engine";
import {
  MISSILE_DEFS,
  MISSILE_TYPE_IDS,
  countryMissileInventory,
} from "@workspace/game-engine";

// ── yardımcılar ───────────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return Math.round(n).toLocaleString();
}

/** Returns the weapon depot stockpile for the country (factory + trade output, not armies). */
function getStockpile(state: GameState, iso3: string): Partial<Record<string, number>> {
  return (state.weaponStockpile?.[iso3] as Partial<Record<string, number>> | undefined) ?? {};
}

// ── depo kalemleri ────────────────────────────────────────────────────────────

/** Keys that have their own dedicated row — excluded from the generic "Silah" bucket. */
const DEDICATED_IDS = new Set(["tank", "armored_vehicle"]);

const DEPOT_ITEMS: { id: string; emoji: string; label: string; color: string; accent: string }[] = [
  { id: "weapon",          emoji: "⚔️",  label: "Silah",       color: "text-amber-400",  accent: "bg-amber-400/10 border-amber-800/40" },
  { id: "armored_vehicle", emoji: "🚜",  label: "Zırhlı Araç", color: "text-green-400",  accent: "bg-green-400/10 border-green-800/40" },
  { id: "tank",            emoji: "🛡️", label: "Tank",         color: "text-orange-400", accent: "bg-orange-400/10 border-orange-800/40" },
];

const MISSILE_EMOJI: Record<string, string> = {
  short_range: "🚀",
  cruise:      "🛩️",
  icbm:        "☄️",
  nuclear:     "☢️",
};

// ── ana bileşen ───────────────────────────────────────────────────────────────

interface Props {
  state: GameState;
  countryIso3: string;
  onClose: () => void;
}

export function MilitaryInventoryModal({ state, countryIso3, onClose }: Props) {
  const rawStockpile = useMemo(() => getStockpile(state, countryIso3), [state, countryIso3]);
  const missileInv   = useMemo(() => countryMissileInventory(state, countryIso3), [state, countryIso3]);

  /**
   * Derive the display stockpile:
   * - "weapon" = sum of every non-dedicated key (everything except tank & armored_vehicle)
   * - "tank" and "armored_vehicle" keep their own values
   */
  const stockpile = useMemo<Partial<Record<string, number>>>(() => {
    let weaponTotal = 0;
    for (const [id, cnt] of Object.entries(rawStockpile)) {
      if (!DEDICATED_IDS.has(id)) weaponTotal += cnt ?? 0;
    }
    return {
      weapon:          weaponTotal,
      armored_vehicle: rawStockpile["armored_vehicle"] ?? 0,
      tank:            rawStockpile["tank"]            ?? 0,
    };
  }, [rawStockpile]);

  const grandTotal = useMemo(() => {
    let u = 0;
    for (const item of DEPOT_ITEMS) u += stockpile[item.id] ?? 0;
    let m = 0;
    for (const id of MISSILE_TYPE_IDS) m += missileInv[id] ?? 0;
    return u + m;
  }, [stockpile, missileInv]);

  const missileTotal = MISSILE_TYPE_IDS.reduce((s, id) => s + (missileInv[id] ?? 0), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-sm max-h-[80vh] flex flex-col rounded-2xl border border-zinc-700/60 bg-zinc-950/95 shadow-2xl overflow-hidden">

        {/* başlık */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800/60 bg-zinc-900/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">⚔️</span>
            <div>
              <p className="text-sm font-bold text-foreground">Silah Deposu</p>
              <p className="text-[10px] text-zinc-500">{fmt(grandTotal)} adet toplam stok</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800/70 text-zinc-400 hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* içerik */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">

          {/* silah · zırhlı araç · tank */}
          <div className="flex flex-col gap-2">
            {DEPOT_ITEMS.map(({ id, emoji, label, color, accent }) => {
              const count = stockpile[id] ?? 0;
              const has = count > 0;
              return (
                <div
                  key={id}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors
                    ${has ? accent : "bg-zinc-900/30 border-zinc-800/40 opacity-50"}`}
                >
                  <span className="text-2xl leading-none">{emoji}</span>
                  <span className={`flex-1 text-sm font-semibold ${has ? color : "text-zinc-500"}`}>{label}</span>
                  <span className={`text-lg font-bold font-mono tabular-nums ${has ? color : "text-zinc-600"}`}>
                    {has ? fmt(count) : "—"}
                  </span>
                </div>
              );
            })}
          </div>

          {/* füzeler */}
          <div className="rounded-xl border border-red-800/40 overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2 bg-red-950/30">
              <Rocket className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="flex-1 text-xs font-bold uppercase tracking-widest text-red-400">Füzeler</span>
              {missileTotal > 0 && (
                <span className="text-xs font-bold font-mono text-red-400">{fmt(missileTotal)}</span>
              )}
            </div>
            <div className="bg-zinc-950/60 p-2 flex flex-col gap-1">
              {MISSILE_TYPE_IDS.map((id) => {
                const count = missileInv[id] ?? 0;
                const has = count > 0;
                return (
                  <div
                    key={id}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 ${has ? "bg-zinc-900/70" : "bg-zinc-900/25 opacity-40"}`}
                  >
                    <span className="text-base w-6 text-center leading-none">{MISSILE_EMOJI[id] ?? "🚀"}</span>
                    <span className={`flex-1 text-[11px] ${has ? "text-foreground" : "text-zinc-500"}`}>
                      {MISSILE_DEFS[id].labelTr}
                    </span>
                    <span className={`text-sm font-bold font-mono tabular-nums ${has ? "text-red-400" : "text-zinc-600"}`}>
                      {has ? fmt(count) : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* alt */}
        <div className="shrink-0 border-t border-zinc-800/60 bg-zinc-900/50 px-5 py-2 flex justify-between items-center">
          <p className="text-[10px] text-zinc-600">Fabrika &amp; ticaret çıktısı · ordulara atanmamış stok</p>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-zinc-800/70 hover:bg-zinc-700/70 text-xs text-zinc-300 transition-colors"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
