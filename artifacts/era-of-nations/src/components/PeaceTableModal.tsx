import { useState, useMemo } from "react";
import { X, Swords, CheckCircle2, Circle } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { countryDisplayName } from "@/lib/countryNamesTr";

interface PeaceTableProvince {
  id: string;
  name: string;
  /** True if already militarily occupied by the offerer */
  alreadyOccupied: boolean;
  /** Score cost to demand this province (0 if already occupied) */
  scoreCost: number;
}

interface PeaceTableModalProps {
  /** ISO3 of the player country (offerer) */
  offererIso3: string;
  /** ISO3 of the enemy (target) */
  targetIso3: string;
  targetNameOverride?: string;
  targetFlagId?: string | null;
  /** Player's current war score against this enemy (0-100) */
  warScore: number;
  /** Provinces belonging to target that can be demanded */
  availableProvinces: PeaceTableProvince[];
  onClose: () => void;
  onSubmit: (demandedProvinceIds: string[]) => void;
}

function fmt(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)         return Math.round(n).toLocaleString();
  return n.toString();
}

export function PeaceTableModal({
  offererIso3,
  targetIso3,
  targetNameOverride,
  targetFlagId,
  warScore,
  availableProvinces,
  onClose,
  onSubmit,
}: PeaceTableModalProps) {
  const [selected, setSelected] = useState<Set<string>>(() => {
    // Pre-select already-occupied provinces (free)
    const s = new Set<string>();
    for (const p of availableProvinces) {
      if (p.alreadyOccupied) s.add(p.id);
    }
    return s;
  });

  const targetName = targetNameOverride || countryDisplayName(targetIso3, targetIso3);

  const { totalCost, remaining } = useMemo(() => {
    let cost = 0;
    for (const id of selected) {
      const p = availableProvinces.find((x) => x.id === id);
      if (p) cost += p.scoreCost;
    }
    return { totalCost: cost, remaining: warScore - cost };
  }, [selected, availableProvinces, warScore]);

  const canAfford = remaining >= 0;

  function toggle(pid: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) {
        // Cannot deselect already-occupied provinces
        const prov = availableProvinces.find((x) => x.id === pid);
        if (prov?.alreadyOccupied) return prev;
        next.delete(pid);
      } else {
        const prov = availableProvinces.find((x) => x.id === pid);
        if (!prov) return prev;
        // Check if we can afford
        if (remaining < prov.scoreCost) return prev;
        next.add(pid);
      }
      return next;
    });
  }

  const scorePct = Math.min(100, warScore);
  const scoreColor =
    warScore >= 60 ? "#4ade80" : warScore >= 30 ? "#facc15" : warScore >= 10 ? "#fb923c" : "#f87171";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.75)" }}
    >
      <div
        className="relative rounded-xl overflow-hidden shadow-2xl flex flex-col"
        style={{
          width: "min(520px, 95vw)",
          maxHeight: "85vh",
          background: "rgba(10,10,18,0.98)",
          border: "1px solid rgba(180,150,80,0.35)",
        }}
      >
        {/* Header */}
        <div
          className="flex-shrink-0 flex items-center gap-3 px-5 py-4"
          style={{
            background: "linear-gradient(180deg, rgba(180,150,80,0.15) 0%, rgba(180,150,80,0.04) 100%)",
            borderBottom: "1px solid rgba(180,150,80,0.20)",
          }}
        >
          <Swords className="w-5 h-5 shrink-0" style={{ color: "#c8a855" }} />
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-bold" style={{ color: "#e8d5a0", fontFamily: "'Cinzel', Georgia, serif" }}>
              BARIŞ MASASI
            </h2>
            <p className="text-[10px] text-zinc-500 mt-0.5">
              {offererIso3} ↔ {targetName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <CountryFlag iso3={targetIso3} flagId={targetFlagId} width={28} height={19} className="shrink-0" />
            <span className="text-xs text-zinc-300 font-serif">{targetName}</span>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 text-zinc-600 hover:text-zinc-300 transition-colors ml-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* War Score bar */}
        <div className="flex-shrink-0 px-5 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">Savaş Skoru</span>
            <span className="text-xs font-bold font-mono" style={{ color: scoreColor }}>
              {warScore}%
            </span>
          </div>
          <div className="h-2 bg-white/8 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${scorePct}%`, background: scoreColor }}
            />
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-[10px] text-zinc-600">Kalan bütçe: <span style={{ color: remaining < 0 ? "#f87171" : "#a1a1aa" }} className="font-mono">{remaining}</span></span>
            <span className="text-[10px] text-zinc-600">Harcanan: <span className="font-mono text-zinc-400">{totalCost}</span></span>
          </div>
        </div>

        {/* Province list */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {availableProvinces.length === 0 ? (
            <div className="text-center py-8 text-zinc-500 text-sm">
              Bu ülkeye ait işgal edilebilir il yok.
            </div>
          ) : (
            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-widest text-zinc-600 mb-2">
                Talep Edilecek İller ({selected.size} seçili)
              </p>
              {availableProvinces.map((prov) => {
                const isSel = selected.has(prov.id);
                const cantAfford = !isSel && remaining < prov.scoreCost;
                return (
                  <button
                    key={prov.id}
                    onClick={() => toggle(prov.id)}
                    disabled={cantAfford && !prov.alreadyOccupied}
                    className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors"
                    style={{
                      background: isSel
                        ? "rgba(200,168,85,0.15)"
                        : "rgba(255,255,255,0.03)",
                      border: isSel
                        ? "1px solid rgba(200,168,85,0.40)"
                        : "1px solid rgba(255,255,255,0.07)",
                      opacity: cantAfford ? 0.45 : 1,
                      cursor: prov.alreadyOccupied && isSel ? "default" : undefined,
                    }}
                  >
                    {isSel
                      ? <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: "#c8a855" }} />
                      : <Circle className="w-4 h-4 shrink-0 text-zinc-600" />}
                    <span className="flex-1 text-xs font-serif" style={{ color: isSel ? "#e8d5a0" : "#9ca3af" }}>
                      {prov.name}
                    </span>
                    {prov.alreadyOccupied ? (
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded shrink-0"
                        style={{ background: "rgba(200,50,50,0.20)", color: "#f87171", border: "1px solid rgba(200,50,50,0.30)" }}
                      >
                        İŞGAL
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        -{prov.scoreCost} puan
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer buttons */}
        <div
          className="flex-shrink-0 flex gap-3 px-5 py-4"
          style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}
        >
          <button
            onClick={onClose}
            className="flex-1 rounded-lg py-2 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
            style={{ border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.03)" }}
          >
            İptal
          </button>
          <button
            onClick={() => { if (canAfford) onSubmit(Array.from(selected)); }}
            disabled={!canAfford}
            className="flex-1 rounded-lg py-2 text-sm font-semibold transition-colors"
            style={{
              background: canAfford ? "rgba(200,168,85,0.85)" : "rgba(255,255,255,0.06)",
              color: canAfford ? "#1a1000" : "#555",
              border: canAfford ? "1px solid rgba(200,168,85,0.6)" : "1px solid rgba(255,255,255,0.08)",
              cursor: canAfford ? "pointer" : "not-allowed",
            }}
          >
            🤝 Barış Teklif Et
          </button>
        </div>
      </div>
    </div>
  );
}
