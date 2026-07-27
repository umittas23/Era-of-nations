import { useEffect, useRef } from "react";
import { armyHeadcount, isTransportArmy, type ArmyState } from "@workspace/game-engine";
import { UNIT_TYPES } from "@workspace/game-engine";

interface Props {
  army: ArmyState;
  /** Other armies of the same country in the same province (for merge). */
  mergeTargets: ArmyState[];
  /** Enemy armies currently in the same province as this army. */
  enemiesInProvince: ArmyState[];
  isPlayer: boolean;
  /** Click-position in screen (CSS) pixels — popup anchors near this. */
  screenX: number;
  screenY: number;
  onClose: () => void;
  onHold: () => void;
  onSplit: (fraction: number) => void;
  onMerge: (targetArmyId: string) => void;
  onUnload: () => void;
  /** Called when the player wants to initiate a retreat — Game.tsx picks the target province. */
  onRequestRetreat: () => void;
}

const UNIT_LABELS: Record<string, string> = {
  infantry:          "Piyade",
  special_forces:    "Özel Kuvvetler",
  tank:              "Tank",
  armored_vehicle:   "Zırhlı Araç",
  artillery:         "Topçu",
  air_defense:       "Hava Savunma",
  attack_helicopter: "Helikopter",
  fighter_jet:       "Savaş Uçağı",
  bomber:            "Bombardıman",
  drone:             "İHA",
  submarine:         "Denizaltı",
  destroyer:         "Destroyer",
  frigate:           "Fırkateyn",
  aircraft_carrier:  "Uçak Gemisi",
  landing_ship:      "Çıkarma Gemisi",
  logistics_unit:    "Lojistik",
};

function fmt(n: number): string {
  return n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)}M`
    : n >= 1_000
      ? `${Math.round(n / 1_000)}K`
      : `${n}`;
}

function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
      <div className="h-full rounded-full" style={{ width: `${value}%`, background: color }} />
    </div>
  );
}

export function ArmyActionPopup({
  army,
  mergeTargets,
  enemiesInProvince,
  isPlayer,
  screenX,
  screenY,
  onClose,
  onHold,
  onSplit,
  onMerge,
  onUnload,
  onRequestRetreat,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // Clamp position to viewport
  const margin   = 12;
  const estWidth  = 240;
  const estHeight = 360;
  const left = Math.min(screenX + 12, window.innerWidth  - estWidth  - margin);
  const top  = Math.min(screenY - 12, window.innerHeight - estHeight - margin);

  // Click-outside closes (left-click only — a right-click outside is the
  // "move selected army here" gesture and must not clear the selection
  // before the map's contextmenu handler gets to act on it).
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const hc = armyHeadcount(army);

  // Top 6 unit types by count
  const topUnits = Object.entries(army.composition ?? {})
    .filter(([, n]) => (n ?? 0) > 0)
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
    .slice(0, 6) as [string, number][];

  // Order label
  const orderLabel =
    army.order.type === "hold"   ? "Beklemede"
    : army.order.type === "move"   ? "Yürüyüşte"
    : army.order.type === "attack" ? "Saldırıda"
    : army.order.type === "retreat" ? "Geri Çekiliyor"
    : "Bilinmeyen";

  const moraleFg  = army.morale  > 65 ? "#4ed870" : army.morale  > 35 ? "#d0a030" : "#d04040";
  const supplyFg  = army.supply  > 60 ? "#4ec8d8" : army.supply  > 30 ? "#d0a030" : "#d04040";
  const fatigueFg = army.fatigue < 35 ? "#4ed870" : army.fatigue < 65 ? "#d0a030" : "#d04040";

  return (
    <div
      ref={ref}
      style={{
        position:  "fixed",
        left,
        top:       Math.max(margin, top),
        zIndex:    200,
        width:     estWidth,
        pointerEvents: "auto",
      }}
      className="rounded-lg overflow-hidden shadow-2xl border border-white/10 text-xs"
    >
      {/* Header */}
      <div className={`px-3 py-2 flex items-center justify-between ${isPlayer ? "bg-amber-900/80" : "bg-red-900/70"}`}>
        <span className="font-bold text-amber-100 tracking-wide">
          {isPlayer ? "⚔ " : ""}Ordu — {fmt(hc)} birim
        </span>
        <button
          onClick={onClose}
          className="text-white/60 hover:text-white transition-colors text-base leading-none"
        >
          ✕
        </button>
      </div>

      <div className="bg-gray-950/95 px-3 py-2 space-y-2.5">

        {/* Composition */}
        <div className="space-y-0.5">
          {topUnits.map(([uid, count]) => (
            <div key={uid} className="flex justify-between text-gray-300">
              <span>{UNIT_LABELS[uid] ?? uid}</span>
              <span className="font-mono text-amber-200">{fmt(count)}</span>
            </div>
          ))}
          {Object.keys(army.composition ?? {}).length > 6 && (
            <div className="text-gray-500 text-center">…</div>
          )}
        </div>

        <div className="border-t border-white/8" />

        {/* Status bars */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-gray-400 w-14">Morale</span>
            <div className="flex-1"><Bar value={army.morale}  color={moraleFg} /></div>
            <span style={{ color: moraleFg }} className="font-mono w-7 text-right">{army.morale}%</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-400 w-14">İkmal</span>
            <div className="flex-1"><Bar value={army.supply}  color={supplyFg} /></div>
            <span style={{ color: supplyFg }} className="font-mono w-7 text-right">{army.supply}%</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-400 w-14">Yorgunluk</span>
            <div className="flex-1"><Bar value={army.fatigue} color={fatigueFg} /></div>
            <span style={{ color: fatigueFg }} className="font-mono w-7 text-right">{army.fatigue}%</span>
          </div>
        </div>

        {/* Current order */}
        <div className="text-gray-400 text-center italic">{orderLabel}</div>

        {isPlayer && (
          <>
            <div className="border-t border-white/8" />

            {/* Hold */}
            <button
              onClick={() => { onHold(); onClose(); }}
              className="w-full rounded bg-gray-800 hover:bg-gray-700 text-gray-200 py-1 transition-colors"
            >
              Bekle
            </button>

            {/* Retreat — only shown when enemies are in the same province */}
            {enemiesInProvince.length > 0 && (
              <div>
                <div
                  className="rounded px-2 py-1.5 text-[10px] text-orange-300 mb-1"
                  style={{ background: "rgba(220,80,40,0.12)", border: "1px solid rgba(220,80,40,0.30)" }}
                >
                  ⚔ {enemiesInProvince.reduce((s, a) => s + armyHeadcount(a), 0).toLocaleString()} düşman birimi saldırıyor
                </div>
                <button
                  onClick={() => { onRequestRetreat(); onClose(); }}
                  className="w-full rounded py-1.5 text-sm font-semibold transition-colors"
                  style={{ background: "rgba(200,60,20,0.60)", color: "#fcd9c0", border: "1px solid rgba(220,100,60,0.5)" }}
                >
                  🚩 Geri Çekil <span className="text-xs opacity-70">(%15 kayıp)</span>
                </button>
              </div>
            )}

            {/* Move hint */}
            <div className="text-center text-gray-500 leading-snug">
              Hareket için orduyu seç,<br />sonra haritaya <strong className="text-amber-400">sağ tıkla</strong>
            </div>

            <div className="border-t border-white/8" />

            {/* Split */}
            {hc >= 200 && (
              <div>
                <div className="text-gray-400 mb-1">Böl:</div>
                <div className="flex gap-1.5">
                  {([1/4, 1/3, 1/2] as const).map((frac) => (
                    <button
                      key={frac}
                      onClick={() => { onSplit(frac); onClose(); }}
                      className="flex-1 rounded bg-amber-900/50 hover:bg-amber-800/60 text-amber-200 py-1 transition-colors"
                    >
                      {frac === 1/4 ? "¼" : frac === 1/3 ? "⅓" : "½"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Merge */}
            {mergeTargets.length > 0 && (
              <div>
                <div className="text-gray-400 mb-1">Birleştir:</div>
                <div className="space-y-1">
                  {mergeTargets.slice(0, 3).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => { onMerge(t.id); onClose(); }}
                      className="w-full rounded bg-blue-900/50 hover:bg-blue-800/60 text-blue-200 py-1 transition-colors text-left px-2"
                    >
                      + {fmt(armyHeadcount(t))} birim
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Unload transported land units at the destination. */}
            {isTransportArmy(army) && !army.provinceId.startsWith("SEA_") && (
              <button
                onClick={() => { onUnload(); onClose(); }}
                className="w-full rounded bg-teal-900/60 hover:bg-teal-800/70 text-teal-100 py-1.5 transition-colors font-semibold"
              >
                Karaya Boşalt
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
