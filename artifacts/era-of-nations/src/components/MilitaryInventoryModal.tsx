/**
 * Askeri Envanter — fabrika üretimi ve ticaretle gelen stok.
 * Kara · Hava · Deniz · Stratejik Silahlar
 */
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { X, Rocket } from "lucide-react";
import type { GameState } from "@workspace/game-engine";
import {
  MISSILE_DEFS,
  MISSILE_TYPE_IDS,
  countryMissileInventory,
} from "@workspace/game-engine";
import { ArmoredVehicleIcon } from "@/components/ArmoredVehicleIcon";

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

type InventoryCategory = "land" | "air" | "sea";
type CategoryTab = InventoryCategory | "missiles";

interface DepotItem {
  id: string;
  icon?: ReactNode;
  emoji?: string;
  label: string;
  color: string;
  accent: string;
}

const CATEGORY_META: Record<CategoryTab, {
  label: string;
  shortLabel: string;
  color: string;
  active: string;
}> = {
  land: {
    label: "Kara Kuvvetleri",
    shortLabel: "Kara",
    color: "text-amber-400",
    active: "border-amber-500/60 bg-amber-500/10 text-amber-300",
  },
  air: {
    label: "Hava Kuvvetleri",
    shortLabel: "Hava",
    color: "text-sky-400",
    active: "border-sky-500/60 bg-sky-500/10 text-sky-300",
  },
  sea: {
    label: "Deniz Kuvvetleri",
    shortLabel: "Deniz",
    color: "text-blue-400",
    active: "border-blue-500/60 bg-blue-500/10 text-blue-300",
  },
  missiles: {
    label: "Stratejik Silahlar",
    shortLabel: "Füzeler",
    color: "text-red-400",
    active: "border-red-500/60 bg-red-500/10 text-red-300",
  },
};

const DEPOT_ITEMS: Record<InventoryCategory, DepotItem[]> = {
  land: [
    { id: "weapon",          emoji: "⚔️",  label: "Silah ve Piyade",  color: "text-amber-400", accent: "bg-amber-400/10 border-amber-800/40" },
    { id: "armored_vehicle", icon: <ArmoredVehicleIcon className="w-7 h-7 text-green-400" />, label: "Zırhlı Araç", color: "text-green-400", accent: "bg-green-400/10 border-green-800/40" },
    { id: "tank",            emoji: "🛡️", label: "Tank",              color: "text-orange-400", accent: "bg-orange-400/10 border-orange-800/40" },
    { id: "artillery",       emoji: "💥",  label: "Topçu",             color: "text-yellow-400", accent: "bg-yellow-400/10 border-yellow-800/40" },
    { id: "air_defense",     emoji: "🎯",  label: "Hava Savunma",      color: "text-lime-400", accent: "bg-lime-400/10 border-lime-800/40" },
    { id: "logistics_unit",  emoji: "📦",  label: "Lojistik Birliği",  color: "text-stone-300", accent: "bg-stone-400/10 border-stone-700/40" },
  ],
  air: [
    { id: "fighter_jet",      emoji: "✈️", label: "Savaş Uçağı",        color: "text-sky-400", accent: "bg-sky-400/10 border-sky-800/40" },
    { id: "bomber",            emoji: "🛩️", label: "Bombardıman Uçağı",  color: "text-indigo-400", accent: "bg-indigo-400/10 border-indigo-800/40" },
    { id: "drone",             emoji: "🛰️", label: "İHA / SİHA",         color: "text-cyan-400", accent: "bg-cyan-400/10 border-cyan-800/40" },
    { id: "attack_helicopter", emoji: "🚁", label: "Savaş Helikopteri", color: "text-teal-400", accent: "bg-teal-400/10 border-teal-800/40" },
  ],
  sea: [
    { id: "destroyer",        emoji: "🚢", label: "Savaş Gemisi",   color: "text-blue-400", accent: "bg-blue-400/10 border-blue-800/40" },
    { id: "frigate",          emoji: "⚓",  label: "Fırkateyn",      color: "text-cyan-400", accent: "bg-cyan-400/10 border-cyan-800/40" },
    { id: "submarine",        emoji: "🌊",  label: "Denizaltı",      color: "text-indigo-400", accent: "bg-indigo-400/10 border-indigo-800/40" },
    { id: "aircraft_carrier", emoji: "🛳️", label: "Uçak Gemisi",    color: "text-violet-400", accent: "bg-violet-400/10 border-violet-800/40" },
    { id: "landing_ship",     emoji: "⛴️", label: "Çıkarma Gemisi", color: "text-teal-400", accent: "bg-teal-400/10 border-teal-800/40" },
  ],
};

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
  const [activeCategory, setActiveCategory] = useState<CategoryTab>("land");

  const categoryTotals = useMemo<Record<InventoryCategory, number>>(() => ({
    land: DEPOT_ITEMS.land.reduce((sum, item) => sum + (rawStockpile[item.id] ?? 0), 0),
    air: DEPOT_ITEMS.air.reduce((sum, item) => sum + (rawStockpile[item.id] ?? 0), 0),
    sea: DEPOT_ITEMS.sea.reduce((sum, item) => sum + (rawStockpile[item.id] ?? 0), 0),
  }), [rawStockpile]);

  const grandTotal = useMemo(
    () => Object.values(categoryTotals).reduce((sum, count) => sum + count, 0)
      + MISSILE_TYPE_IDS.reduce((sum, id) => sum + (missileInv[id] ?? 0), 0),
    [categoryTotals, missileInv],
  );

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
              <p className="text-sm font-bold text-foreground">Askeri Envanter</p>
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

          {/* kategori sekmeleri */}
          <div className="grid grid-cols-4 gap-1 px-4 pt-3 shrink-0">
            {(Object.keys(CATEGORY_META) as CategoryTab[]).map((category) => {
              const meta = CATEGORY_META[category];
              const count = category === "missiles" ? missileTotal : categoryTotals[category];
              return (
                <button
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  className={`rounded-lg border px-1 py-2 text-[9px] font-bold transition-colors ${
                    activeCategory === category
                      ? meta.active
                      : "border-zinc-800/60 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
                  }`}
                >
                  <span className="block">{category === "land" ? "⚔" : category === "air" ? "✈" : category === "sea" ? "⚓" : "🚀"}</span>
                  <span className="block mt-0.5">{meta.shortLabel}</span>
                  <span className={`block mt-0.5 font-mono ${activeCategory === category ? meta.color : "text-zinc-600"}`}>
                    {fmt(count)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* içerik */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {activeCategory !== "missiles" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${CATEGORY_META[activeCategory].color}`}>
                    {CATEGORY_META[activeCategory].label}
                  </span>
                  <span className="text-[9px] text-zinc-600">Depo stoğu</span>
                </div>
                {DEPOT_ITEMS[activeCategory].map(({ id, icon, emoji, label, color, accent }) => {
                  const count = rawStockpile[id] ?? 0;
                  const has = count > 0;
                  return (
                    <div
                      key={id}
                      className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors
                        ${has ? accent : "bg-zinc-900/30 border-zinc-800/40 opacity-50"}`}
                    >
                      <span className="w-7 flex items-center justify-center text-2xl leading-none">{icon ?? emoji}</span>
                      <span className={`flex-1 text-sm font-semibold ${has ? color : "text-zinc-500"}`}>{label}</span>
                      <span className={`text-lg font-bold font-mono tabular-nums ${has ? color : "text-zinc-600"}`}>
                        {has ? fmt(count) : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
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
            )}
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
