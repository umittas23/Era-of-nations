/**
 * ForeignFactoryModal — Factory type selector for building a military factory
 * in another country's territory.
 */

import { useState } from "react";
import { X, Factory, Clock, Coins } from "lucide-react";
import { FACTORY_DEFS, FACTORY_TYPE_IDS, factoryCostForLevel, type FactoryType, type GameState } from "@workspace/game-engine";
import { CountryFlag } from "@/components/CountryFlag";
import { countryDisplayName } from "@/lib/countryNamesTr";

interface ForeignFactoryModalProps {
  playerIso3: string;
  targetIso3: string;
  targetFlagId?: string | null;
  state: GameState;
  onPropose: (factoryType: FactoryType) => { ok: boolean; reason?: string };
  onClose: () => void;
}

export function ForeignFactoryModal({
  playerIso3,
  targetIso3,
  targetFlagId,
  state,
  onPropose,
  onClose,
}: ForeignFactoryModalProps) {
  const [selected, setSelected] = useState<FactoryType | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const playerGold = Math.floor(state.treasury?.[playerIso3] ?? 0);
  const targetName = state.countryOverrides?.[targetIso3]?.name ?? countryDisplayName(targetIso3, targetIso3);

  // Check if already in queue or built
  const inQueue = state.foreignFactoryQueue?.some(
    (q) => q.investorIso3 === playerIso3 && q.hostIso3 === targetIso3,
  ) ?? false;

  const built = state.foreignFactories?.[playerIso3]?.[targetIso3] ?? {};

  // Pending proposals
  const pendingTypes = new Set(
    (state.foreignFactoryProposals ?? [])
      .filter((p) => p.investorIso3 === playerIso3 && p.hostIso3 === targetIso3)
      .map((p) => p.factoryType),
  );

  function handlePropose() {
    if (!selected) return;
    const result = onPropose(selected);
    if (result.ok) {
      setMsg({ ok: true, text: "✓ Teklif gönderildi! Yanıt bekleniyor..." });
      setTimeout(() => { setMsg(null); onClose(); }, 2000);
    } else {
      const reasons: Record<string, string> = {
        "Yetersiz hazine": "Yetersiz hazine",
        "Bu ülkeye zaten aynı fabrika teklifi var": "Bu ülkeye zaten aynı fabrika teklifi bekliyor",
        "Kendi ülkenizde normal fabrika kurun": "Kendi ülkenize normal fabrika kurabilirsiniz",
      };
      setMsg({ ok: false, text: `✗ ${reasons[result.reason ?? ""] ?? result.reason ?? "Hata"}` });
      setTimeout(() => setMsg(null), 3000);
    }
  }

  const selectedDef = selected ? FACTORY_DEFS[selected] : null;
  const currentLevel = selected ? (built[selected] ?? 0) : 0;
  const cost = selected ? factoryCostForLevel(selected, currentLevel) : 0;
  const canAfford = playerGold >= cost;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className="relative rounded-xl overflow-hidden shadow-2xl"
        style={{
          width: 460,
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          background: "rgba(10,10,16,0.98)",
          border: "1px solid rgba(167,139,250,0.35)",
          boxShadow: "0 0 0 1px rgba(167,139,250,0.08), 0 24px 64px rgba(0,0,0,0.95)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3 shrink-0"
          style={{
            background: "linear-gradient(180deg, rgba(167,139,250,0.14) 0%, rgba(167,139,250,0.04) 100%)",
            borderBottom: "1px solid rgba(167,139,250,0.22)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <Factory className="w-4 h-4" style={{ color: "#a78bfa" }} />
            <span
              className="text-[13px] font-bold uppercase tracking-widest"
              style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}
            >
              Yabancı Fabrika Kur
            </span>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target country */}
        <div
          className="flex items-center gap-3 px-5 py-3 shrink-0"
          style={{ borderBottom: "1px solid rgba(167,139,250,0.12)" }}
        >
          <CountryFlag iso3={targetIso3} flagId={targetFlagId} width={32} height={22} />
          <div>
            <p className="text-[12px] text-zinc-400">Hedef ülke</p>
            <p className="text-[14px] font-semibold" style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}>
              {targetName}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-[12px]" style={{ color: "#c8a855" }}>
            <Coins className="w-3.5 h-3.5" />
            <span>{playerGold.toLocaleString()} ₺ hazineniz var</span>
          </div>
        </div>

        {/* Info */}
        <div
          className="px-5 py-2.5 text-[11px] shrink-0"
          style={{ background: "rgba(167,139,250,0.06)", borderBottom: "1px solid rgba(167,139,250,0.10)", color: "#a78bfa" }}
        >
          Fabrikanın üretimi size aittir — eğitim ve üretim kendi stokunuza gider. Teklif karşı tarafın onayına tabidir.
        </div>

        {/* Factory list */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2">
          {FACTORY_TYPE_IDS.map((fType) => {
            const def = FACTORY_DEFS[fType];
            const level = built[fType] ?? 0;
            const cost = factoryCostForLevel(fType, level);
            const isPending = pendingTypes.has(fType);
            const isInQueue = inQueue && state.foreignFactoryQueue?.some(
              (q) => q.investorIso3 === playerIso3 && q.hostIso3 === targetIso3 && q.factoryType === fType,
            );
            const isSelected = selected === fType;
            const affordable = playerGold >= cost;

            return (
              <button
                key={fType}
                disabled={isPending || isInQueue}
                onClick={() => setSelected(fType === selected ? null : fType)}
                className="w-full text-left rounded-lg px-4 py-3 transition-all"
                style={{
                  background: isSelected
                    ? "rgba(167,139,250,0.18)"
                    : isPending || isInQueue
                    ? "rgba(255,255,255,0.02)"
                    : "rgba(255,255,255,0.03)",
                  border: isSelected
                    ? "1px solid rgba(167,139,250,0.50)"
                    : "1px solid rgba(255,255,255,0.07)",
                  opacity: isPending || isInQueue ? 0.5 : 1,
                  cursor: isPending || isInQueue ? "not-allowed" : "pointer",
                }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p
                      className="text-[13px] font-semibold"
                      style={{
                        color: isSelected ? "#a78bfa" : "#e8d5a0",
                        fontFamily: "'Georgia', serif",
                      }}
                    >
                      {def.labelTr}
                      {level > 0 && (
                        <span
                          className="ml-2 text-[10px] px-1.5 py-0.5 rounded"
                          style={{ background: "rgba(167,139,250,0.15)", color: "#a78bfa", border: "1px solid rgba(167,139,250,0.25)" }}
                        >
                          Lv.{level} mevcut
                        </span>
                      )}
                      {isPending && (
                        <span
                          className="ml-2 text-[10px] px-1.5 py-0.5 rounded"
                          style={{ background: "rgba(251,191,36,0.12)", color: "#fbbf24", border: "1px solid rgba(251,191,36,0.25)" }}
                        >
                          Yanıt bekleniyor
                        </span>
                      )}
                      {isInQueue && (
                        <span
                          className="ml-2 text-[10px] px-1.5 py-0.5 rounded"
                          style={{ background: "rgba(96,165,250,0.12)", color: "#60a5fa", border: "1px solid rgba(96,165,250,0.25)" }}
                        >
                          İnşa ediliyor
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      Üretir: {def.produces.slice(0, 3).join(", ")}{def.produces.length > 3 ? "…" : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div
                      className="flex items-center gap-1 text-[12px] font-bold"
                      style={{ color: affordable ? "#c8a855" : "#ef4444" }}
                    >
                      <Coins className="w-3 h-3" />
                      {cost} ₺
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-zinc-500">
                      <Clock className="w-2.5 h-2.5" />
                      {def.buildTicks}t inşa
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 shrink-0 flex flex-col gap-2"
          style={{ borderTop: "1px solid rgba(167,139,250,0.15)" }}
        >
          {msg && (
            <div
              className="text-[12px] text-center py-1.5 rounded"
              style={{
                background: msg.ok ? "rgba(74,222,128,0.10)" : "rgba(239,68,68,0.10)",
                color: msg.ok ? "#4ade80" : "#f87171",
                border: `1px solid ${msg.ok ? "rgba(74,222,128,0.25)" : "rgba(239,68,68,0.25)"}`,
              }}
            >
              {msg.text}
            </div>
          )}
          {selectedDef && (
            <div className="flex items-center gap-2 text-[11px] text-zinc-400 mb-1">
              <Factory className="w-3 h-3 text-purple-400" />
              <span><strong style={{ color: "#a78bfa" }}>{selectedDef.labelTr}</strong> — {cost} ₺ maliyet, {selectedDef.buildTicks} tur inşa süresi</span>
            </div>
          )}
          <button
            disabled={!selected || !canAfford}
            onClick={handlePropose}
            className="w-full py-2.5 rounded-lg text-[13px] font-bold uppercase tracking-widest transition-all"
            style={{
              background: selected && canAfford
                ? "linear-gradient(135deg, rgba(167,139,250,0.30) 0%, rgba(139,92,246,0.25) 100%)"
                : "rgba(255,255,255,0.04)",
              border: selected && canAfford
                ? "1px solid rgba(167,139,250,0.50)"
                : "1px solid rgba(255,255,255,0.08)",
              color: selected && canAfford ? "#a78bfa" : "#555",
              cursor: selected && canAfford ? "pointer" : "not-allowed",
            }}
          >
            {!selected ? "Fabrika Seçin" : !canAfford ? "Yetersiz Hazine" : "Teklif Gönder"}
          </button>
        </div>
      </div>
    </div>
  );
}
