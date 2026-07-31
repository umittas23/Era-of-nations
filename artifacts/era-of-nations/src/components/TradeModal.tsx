/**
 * TradeModal — Oil/Gold trade between player and any foreign country.
 * Immediate trade in single-player (AI always accepts reasonable offers).
 */

import { useState } from "react";
import { X, Droplet, Coins, ArrowLeftRight } from "lucide-react";
import { OIL_GOLD_RATE, type GameState } from "@workspace/game-engine";
import { CountryFlag } from "@/components/CountryFlag";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { Input } from "@/components/ui/input";

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)     return Math.round(n).toLocaleString();
  return Math.round(n).toString();
}

interface TradeModalProps {
  playerIso3: string;
  targetIso3: string;
  targetNameOverride?: string;
  targetFlagId?: string | null;
  state: GameState;
  /** Immediate bilateral trade (MP / direct). */
  onTrade?: (sellOil: number, buyOil: number, goldReceived: number, goldPaid: number) => { ok: boolean; reason?: string };
  /** Propose a pending offer instead of executing immediately (SP). */
  onPropose?: (sellOil: number, buyOil: number, goldReceived: number, goldPaid: number) => { ok: boolean; reason?: string };
  /** Label overrides for counter-offer mode. */
  headerLabel?: string;
  onClose: () => void;
}

export function TradeModal({
  playerIso3, targetIso3, targetNameOverride, targetFlagId, state, onTrade, onPropose, headerLabel, onClose,
}: TradeModalProps) {
  const playerOil      = Math.floor(state.oil?.[playerIso3]      ?? 0);
  const targetOil      = Math.floor(state.oil?.[targetIso3]       ?? 0);
  const playerGold     = Math.floor(state.treasury?.[playerIso3]  ?? 0);
  const targetGold     = Math.floor(state.treasury?.[targetIso3]  ?? 650);

  const [sellOil,  setSellOil]  = useState(0); // player sells → gets gold
  const [sellGold, setSellGold] = useState(0); // total gold to receive (not per-unit)
  const [buyOil,   setBuyOil]   = useState(0); // player buys  → pays gold
  const [buyGold,  setBuyGold]  = useState(0); // total gold to pay (not per-unit)

  const goldReceived = sellGold;
  const goldPaid     = buyGold;
  const netOil       = buyOil  - sellOil;
  const netGold      = goldReceived - goldPaid;

  const canSell  = sellOil > 0 && sellGold > 0 && sellOil <= playerOil && sellGold <= targetGold;
  const canBuy   = buyOil  > 0 && buyGold  > 0 && buyOil  <= targetOil  && buyGold  <= playerGold;
  const canTrade = (canSell || canBuy);

  const [msg, setMsg] = useState<string | null>(null);

  const targetName = targetNameOverride || countryDisplayName(targetIso3, targetIso3);

  const isPropose = !!onPropose;

  function handleTrade() {
    const handler = onPropose ?? onTrade;
    if (!handler) return;
    const result = handler(sellOil, buyOil, goldReceived, goldPaid);
    if (result.ok) {
      setMsg(isPropose ? "✓ Teklif gönderildi!" : "✓ Ticaret tamamlandı!");
      setSellOil(0);
      setBuyOil(0);
      setTimeout(() => { setMsg(null); onClose(); }, 1500);
    } else {
      const reasons: Record<string, string> = {
        insufficient_oil: "Yeterli petrolünüz yok",
        target_insufficient_oil: "Karşı tarafın yeterli petrolü yok",
        insufficient_funds: "Yeterli hazineniz yok",
        target_insufficient_funds: "Karşı tarafın yeterli altını yok",
      };
      setMsg(`✗ ${reasons[result.reason ?? ""] ?? result.reason ?? "Hata"}`);
      setTimeout(() => setMsg(null), 2500);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className="relative rounded-xl overflow-hidden shadow-2xl"
        style={{
          width: 420,
          background: "rgba(10,10,16,0.98)",
          border: "1px solid rgba(180,150,80,0.35)",
          boxShadow: "0 0 0 1px rgba(180,150,80,0.08), 0 24px 64px rgba(0,0,0,0.95)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3"
          style={{
            background: "linear-gradient(180deg, rgba(180,150,80,0.14) 0%, rgba(180,150,80,0.04) 100%)",
            borderBottom: "1px solid rgba(180,150,80,0.22)",
          }}
        >
          <div className="flex items-center gap-2">
            <CountryFlag iso3={targetIso3} flagId={targetFlagId} width={28} height={18} />
            <p className="text-sm font-bold" style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}>
              {headerLabel ?? (isPropose ? `${targetName} — Teklif Gönder` : `${targetName} ile Ticaret`)}
            </p>
          </div>
          <button onClick={onClose} className="text-zinc-600 hover:text-zinc-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 flex flex-col gap-4">
          {/* Balance overview */}
          <div className="grid grid-cols-2 gap-3">
            <BalanceCard label="Sizin" oilBalance={playerOil} goldBalance={playerGold} />
            <BalanceCard label={targetName} oilBalance={targetOil} goldBalance={targetGold} />
          </div>

          {/* Sell section */}
          <TradeRow
            label="Petrol Sat (sen → onlar)"
            oilIcon={<Droplet className="w-3.5 h-3.5 text-blue-400" />}
            goldIcon={<Coins className="w-3.5 h-3.5 text-amber-400" />}
            oilValue={sellOil}
            oilMax={playerOil}
            goldValue={sellGold}
            goldMax={targetGold}
            goldColor="text-amber-400"
            goldLabel="alırsın"
            perUnitHint={sellOil > 0 && sellGold > 0 ? `${fmt(Math.round(sellGold / sellOil))}/birim` : undefined}
            onOilChange={(v) => { setSellOil(v); setSellGold(0); if (v > 0 && buyOil > 0) { setBuyOil(0); setBuyGold(0); } }}
            onGoldChange={(v) => setSellGold(v)}
          />

          {/* Buy section */}
          <TradeRow
            label="Petrol Al (onlar → sen)"
            oilIcon={<Droplet className="w-3.5 h-3.5 text-amber-400" />}
            goldIcon={<Coins className="w-3.5 h-3.5 text-red-400" />}
            oilValue={buyOil}
            oilMax={targetOil}
            goldValue={buyGold}
            goldMax={playerGold}
            goldColor="text-red-400"
            goldLabel="ödersin"
            perUnitHint={buyOil > 0 && buyGold > 0 ? `${fmt(Math.round(buyGold / buyOil))}/birim` : undefined}
            onOilChange={(v) => { setBuyOil(v); setBuyGold(0); if (v > 0 && sellOil > 0) { setSellOil(0); setSellGold(0); } }}
            onGoldChange={(v) => setBuyGold(v)}
          />

          {/* Net summary */}
          {(sellOil > 0 || buyOil > 0) && (
            <div
              className="rounded-lg px-4 py-2.5 flex items-center gap-3"
              style={{ background: "rgba(180,150,80,0.08)", border: "1px solid rgba(180,150,80,0.18)" }}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" style={{ color: "rgba(180,150,80,0.7)" }} />
              <div className="flex-1 flex gap-4 text-[11px]">
                <span>
                  Petrol:{" "}
                  <span className={netOil >= 0 ? "text-blue-400 font-bold" : "text-red-400 font-bold"}>
                    {netOil >= 0 ? "+" : ""}{netOil}
                  </span>
                </span>
                <span>
                  Altın:{" "}
                  <span className={netGold >= 0 ? "text-amber-400 font-bold" : "text-red-400 font-bold"}>
                    {netGold >= 0 ? "+" : ""}{fmt(netGold)}
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Confirm */}
          <button
            disabled={!canTrade}
            onClick={handleTrade}
            className="w-full py-2.5 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: canTrade ? "rgba(180,150,80,0.85)" : "rgba(180,150,80,0.15)",
              border: "1px solid rgba(180,150,80,0.45)",
              color: canTrade ? "#1a1200" : "#806040",
              fontFamily: "'Georgia', serif",
            }}
          >
            {canTrade
              ? (isPropose ? "Teklif Gönder" : "Ticareti Onayla")
              : "Ticaret Koşullarını Seçin"}
          </button>

          {msg && (
            <p className={`text-[11px] text-center ${msg.startsWith("✓") ? "text-emerald-400" : "text-red-400"}`}>
              {msg}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function BalanceCard({ label, oilBalance, goldBalance }: { label: string; oilBalance: number; goldBalance: number }) {
  return (
    <div
      className="rounded-lg px-3 py-2 flex flex-col gap-1"
      style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
    >
      <p className="text-[9px] uppercase tracking-widest text-zinc-500">{label}</p>
      <div className="flex items-center gap-1.5">
        <Droplet className="w-3 h-3 text-blue-400" />
        <span className="text-[11px] font-mono font-bold text-zinc-200">{fmt(oilBalance)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Coins className="w-3 h-3 text-amber-400" />
        <span className="text-[11px] font-mono font-bold text-zinc-200">{fmt(goldBalance)}</span>
      </div>
    </div>
  );
}

function TradeRow({
  label, oilIcon, goldIcon, oilValue, oilMax, goldValue, goldMax,
  goldColor, goldLabel, perUnitHint, onOilChange, onGoldChange,
}: {
  label: string;
  oilIcon: React.ReactNode;
  goldIcon: React.ReactNode;
  oilValue: number;
  oilMax: number;
  goldValue: number;
  goldMax: number;
  goldColor: string;
  goldLabel: string;
  perUnitHint?: string;
  onOilChange: (v: number) => void;
  onGoldChange: (v: number) => void;
}) {
  const disabled = oilMax <= 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
          {oilIcon}
          <span>{label}</span>
        </div>
        {disabled && <span className="text-[9px] text-zinc-600">Petrol yok</span>}
      </div>
      {!disabled && (
        <>
          <div className="flex items-center gap-3">
            <input type="range" min={0} max={oilMax} value={oilValue}
              onChange={(e) => onOilChange(Number(e.target.value))}
              className="flex-1 h-1.5 accent-amber-500" />
            <span className="text-[11px] font-mono text-zinc-300 w-8 text-right">{oilValue}</span>
          </div>
          <div className="flex items-center gap-3">
            {goldIcon}
            <input type="range" min={0} max={goldMax} value={goldValue}
              onChange={(e) => onGoldChange(Number(e.target.value))}
              className="flex-1 h-1.5 accent-amber-500" />
            <span className={`text-[11px] font-mono ${goldColor} w-20 text-right`}>
              {fmt(goldValue)}₺ {goldLabel}
            </span>
          </div>
          {perUnitHint && <span className="text-[10px] text-zinc-500 text-right">{perUnitHint}</span>}
        </>
      )}
    </div>
  );
}
