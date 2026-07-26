/**
 * BuildingModeHUD — floating overlay that appears when the player enters
 * "building placement" mode from the Buildings tab.
 *
 * While active, province clicks on the map are intercepted to select/deselect
 * target provinces for construction.  The HUD shows selected provinces and
 * Confirm / Cancel buttons.
 */

import { useState } from "react";
import { X, CheckCircle, ChevronDown, ChevronUp } from "lucide-react";
import { PROVINCES_BY_ID } from "@workspace/game-engine";

interface Props {
  buildingLabel: string;
  category: string;
  selectedProvinceIds: string[];
  onRemoveProvince: (id: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  /** Total cost in gold to build on all selected provinces. */
  totalCost?: number;
  /** Player's current treasury balance. */
  treasury?: number;
}

const COLLAPSED_LIMIT = 4;

export function BuildingModeHUD({
  buildingLabel,
  category,
  selectedProvinceIds,
  onRemoveProvince,
  onConfirm,
  onCancel,
  totalCost = 0,
  treasury = 0,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const isOilWell = category === "oil_well";
  const canAfford = totalCost === 0 || treasury >= totalCost;
  const canConfirm = selectedProvinceIds.length > 0 && canAfford;
  const showToggle = selectedProvinceIds.length > COLLAPSED_LIMIT;
  const visibleIds = showToggle && !expanded
    ? selectedProvinceIds.slice(0, COLLAPSED_LIMIT)
    : selectedProvinceIds;

  const isPort = category === "port";
  const hint = isOilWell
    ? "Petrol sondajı kurmak için petrol üretecek illere tıklayın — veya Q basılı tutarak fareyi gezdirin"
    : isPort
    ? "Yalnızca denize kıyısı olan illere tıklayın (içteki iller seçilemez)"
    : "İllere tıklayın veya Q tuşunu basılı tutup fareyi gezdirerek birden fazla il seçin";

  return (
    <div
      className="absolute top-14 left-1/2 -translate-x-1/2 z-40 flex flex-col gap-2"
      style={{
        width: 420,
        background: "rgba(8,12,6,0.97)",
        border: "1px solid rgba(180,150,80,0.50)",
        borderRadius: 12,
        boxShadow:
          "0 0 0 1px rgba(180,150,80,0.12), 0 16px 48px rgba(0,0,0,0.90)",
        padding: "12px 16px",
        pointerEvents: "auto",
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className="text-sm font-bold leading-tight"
            style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}
          >
            🏗 {buildingLabel}
          </p>
          <p className="text-[10px] text-zinc-500 mt-0.5 leading-snug">{hint}</p>
        </div>
        <button
          onClick={onCancel}
          className="shrink-0 text-zinc-600 hover:text-zinc-300 transition-colors mt-0.5"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Selected provinces */}
      {selectedProvinceIds.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-1.5">
            {visibleIds.map((id) => {
              const name = PROVINCES_BY_ID.get(id)?.name ?? id;
              return (
                <div
                  key={id}
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    background: "rgba(180,150,80,0.18)",
                    border: "1px solid rgba(180,150,80,0.40)",
                    color: "#e8d5a0",
                  }}
                >
                  {name}
                  <button
                    onClick={() => onRemoveProvince(id)}
                    className="text-zinc-500 hover:text-zinc-300 transition-colors ml-0.5"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
          {showToggle && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1 self-start text-[11px] transition-colors"
              style={{ color: "#9a8860" }}
            >
              {expanded ? (
                <><ChevronUp className="w-3 h-3" /> Gizle</>
              ) : (
                <><ChevronDown className="w-3 h-3" /> +{selectedProvinceIds.length - COLLAPSED_LIMIT} il daha</>
              )}
            </button>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-zinc-600 italic">
          Henüz il seçilmedi — haritadan bir ile tıklayın
        </p>
      )}

      {/* Cost row */}
      {totalCost > 0 && (
        <div className="flex items-center justify-between text-[11px] px-0.5">
          <span style={{ color: "#9a8860" }}>
            {isOilWell && selectedProvinceIds.length > 1
              ? `${selectedProvinceIds.length} il × maliyet`
              : "Maliyet"}
          </span>
          <span
            className="font-bold font-mono"
            style={{ color: canAfford ? "#f0c840" : "#e05050" }}
          >
            {Math.round(totalCost)}₺
            <span className="font-normal ml-1.5" style={{ color: "#6a5830" }}>
              / {Math.round(treasury)}₺
            </span>
          </span>
        </div>
      )}
      {!canAfford && totalCost > 0 && (
        <p className="text-[10px] text-red-400 text-center -mt-1">
          ⚠ Yeterli hazine yok
        </p>
      )}

      {/* Action buttons */}
      <div className="flex gap-2">
        <button
          disabled={!canConfirm}
          onClick={onConfirm}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[12px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          style={{
            background: canConfirm
              ? "rgba(180,150,80,0.85)"
              : "rgba(180,150,80,0.15)",
            border: "1px solid rgba(180,150,80,0.45)",
            color: canConfirm ? "#1a1200" : "#806040",
            fontFamily: "'Georgia', serif",
          }}
        >
          <CheckCircle className="w-3.5 h-3.5" />
          İnşa Et
          {selectedProvinceIds.length > 0 && ` (${selectedProvinceIds.length} il)`}
        </button>
        <button
          onClick={onCancel}
          className="px-4 py-1.5 rounded-lg text-[12px] text-zinc-400 hover:text-zinc-200 transition-all"
          style={{ border: "1px solid rgba(255,255,255,0.10)" }}
        >
          İptal
        </button>
      </div>
    </div>
  );
}
