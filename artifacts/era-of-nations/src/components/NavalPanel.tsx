/**
 * Donanma Yönetim Paneli — Naval Management Panel
 *
 * Shows the player's harbour (port-equipped) provinces, the adjacent sea zones
 * they can deploy ships to, and the current fleet composition per sea zone.
 */
import { useMemo, useState } from "react";
import { X, Anchor, Ship, Waves, ChevronDown } from "lucide-react";
import {
  PROVINCES_BY_ID,
  SEA_ZONES_BY_ID,
  isSeaZone,
  isNavalArmy,
  armyHeadcount,
  recruitableUnitTypesFor,
  UNIT_TYPES,
  type UnitTypeId,
} from "@workspace/game-engine";
import type { GameState } from "@workspace/game-engine";

// ── helpers ────────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return Math.round(n).toLocaleString();
}

function fmtGold(n: number): string {
  return `${Math.round(n).toLocaleString()} ₺`;
}

// ── ship options offered in the panel ─────────────────────────────────────────

interface ShipOption {
  unitType: UnitTypeId;
  label: string;
  emoji: string;
  desc: string;
  color: string;
  accent: string;
}

const SHIP_OPTIONS: ShipOption[] = [
  {
    unitType: "destroyer",
    label: "Savaş Gemisi",
    emoji: "⚓",
    desc: "Güçlü savaş gemisi — deniz muharebesi ve kıyı topçu desteği",
    color: "text-sky-300",
    accent: "border-sky-700/50 bg-sky-950/30",
  },
  {
    unitType: "frigate",
    label: "Fırkateyn",
    emoji: "🚢",
    desc: "Dengeli korvet — hız ve ateş gücü",
    color: "text-blue-300",
    accent: "border-blue-700/50 bg-blue-950/30",
  },
  {
    unitType: "landing_ship",
    label: "Taşıma Gemisi",
    emoji: "🛳️",
    desc: "Kara birliklerini deniz üzerinden taşır — çıkarma harekatı",
    color: "text-teal-300",
    accent: "border-teal-700/50 bg-teal-950/30",
  },
  {
    unitType: "submarine",
    label: "Denizaltı",
    emoji: "🌊",
    desc: "Gizli saldırı — düşman gemilerine ve kıyıya baskın",
    color: "text-indigo-300",
    accent: "border-indigo-700/50 bg-indigo-950/30",
  },
];

// ── props ──────────────────────────────────────────────────────────────────────

interface Props {
  state: GameState;
  countryIso3: string;
  /** Same as militaryActions.recruit — deploys units to a sea zone */
  onRecruit: (provinceId: string, unitType: UnitTypeId, count: number) => { ok: boolean; reason?: string };
  onClose: () => void;
}

// ── main component ─────────────────────────────────────────────────────────────

export function NavalPanel({ state, countryIso3, onRecruit, onClose }: Props) {
  const [feedback, setFeedback] = useState<{ msg: string; ok: boolean } | null>(null);
  const [deployQty, setDeployQty] = useState(1);
  const [selectedShip, setSelectedShip] = useState<UnitTypeId>("destroyer");
  const [showFleet, setShowFleet] = useState(true);
  const [showWorldFleet, setShowWorldFleet] = useState(true);

  const treasury = state.treasury?.[countryIso3] ?? 0;

  // ── port provinces (owned + provincePorts level ≥ 1) ─────────────────────────
  const portInQueue = useMemo(() => {
    return (state.buildingQueue ?? []).some(
      (q: { countryIso3: string; category: string }) =>
        q.countryIso3 === countryIso3 && q.category === "port"
    );
  }, [state.buildingQueue, countryIso3]);

  /** Owned provinces with a built port (from provincePorts), sorted by level desc. */
  const portProvinces = useMemo(() => {
    const pp = (state.provincePorts ?? {}) as Record<string, number>;
    return Object.entries(pp)
      .filter(([pid, lvl]) => lvl >= 1 && state.provinces[pid]?.ownerCountryIso3 === countryIso3)
      .map(([pid, lvl]) => ({ id: pid, name: PROVINCES_BY_ID.get(pid)?.name ?? pid, level: lvl }))
      .sort((a, b) => b.level - a.level);
  }, [state, countryIso3]);

  const hasPort = portProvinces.length > 0;

  /** Selected port province for deployment */
  const [selectedPortProvince, setSelectedPortProvince] = useState<string | null>(null);
  const effectivePortProvince = selectedPortProvince ?? portProvinces[0]?.id ?? null;

  // Ships this country can currently build (requires shipyard factory)
  const recruitableShips = useMemo(
    () => recruitableUnitTypesFor(state, countryIso3).filter((uid) => UNIT_TYPES[uid].domain === "sea"),
    [state, countryIso3],
  );
  const hasShipyard = recruitableShips.length > 0;

  // ── player's naval forces (at sea zone OR at a port province) ────────────────
  const navalFleets = useMemo(() => {
    const fleets: { id: string; locationId: string; locationName: string; atPort: boolean; units: Record<string, number>; hc: number }[] = [];
    for (const [id, army] of Object.entries(state.armies ?? {})) {
      if (army.countryIso3 !== countryIso3) continue;
      if (!isNavalArmy(army)) continue;
      if (isSeaZone(army.provinceId)) {
        const seaZone = SEA_ZONES_BY_ID.get(army.provinceId);
        fleets.push({ id, locationId: army.provinceId, locationName: seaZone?.name ?? army.provinceId, atPort: false, units: army.composition as Record<string, number>, hc: armyHeadcount(army) });
      } else {
        // Fleet at a land port province (just spawned or anchored)
        const provName = PROVINCES_BY_ID.get(army.provinceId)?.name ?? army.provinceId;
        fleets.push({ id, locationId: army.provinceId, locationName: provName, atPort: true, units: army.composition as Record<string, number>, hc: armyHeadcount(army) });
      }
    }
    return fleets;
  }, [state, countryIso3]);

  // ── all countries' naval forces grouped by sea zone ──────────────────────────
  const worldNavalByZone = useMemo(() => {
    // seaZoneId → { zoneName, entries: [{iso3, hc, units}] }
    const zones = new Map<string, { zoneName: string; entries: { iso3: string; hc: number; units: Record<string, number> }[] }>();
    for (const army of Object.values(state.armies ?? {})) {
      if (!isNavalArmy(army)) continue;
      if (!isSeaZone(army.provinceId)) continue;
      const zid = army.provinceId;
      if (!zones.has(zid)) {
        zones.set(zid, { zoneName: SEA_ZONES_BY_ID.get(zid)?.name ?? zid, entries: [] });
      }
      zones.get(zid)!.entries.push({
        iso3: army.countryIso3,
        hc: armyHeadcount(army),
        units: army.composition as Record<string, number>,
      });
    }
    return Array.from(zones.entries())
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.entries.reduce((s, e) => s + e.hc, 0) - a.entries.reduce((s, e) => s + e.hc, 0));
  }, [state]);

  const selectedOption = SHIP_OPTIONS.find((o) => o.unitType === selectedShip)!;
  const deployCost = (UNIT_TYPES[selectedShip]?.buildCost ?? 0) * deployQty;

  function handleDeploy() {
    if (!effectivePortProvince) return;
    const result = onRecruit(effectivePortProvince, selectedShip, deployQty);
    if (result.ok) {
      setFeedback({ msg: `✓ ${deployQty}x ${selectedOption.label} limana konuşlandırıldı! Denize açmak için haritadan deniz bölgesine tıklayın.`, ok: true });
    } else {
      setFeedback({ msg: result.reason ?? "Hata oluştu", ok: false });
    }
    setTimeout(() => setFeedback(null), 5000);
  }

  const canDeploy = effectivePortProvince && hasPort && hasShipyard && treasury >= deployCost;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-sky-800/40 bg-zinc-950/97 shadow-2xl overflow-hidden">

        {/* ── header ── */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-sky-800/30 bg-sky-950/30 shrink-0">
          <div className="flex items-center gap-3">
            <Anchor className="w-5 h-5 text-sky-400" />
            <div>
              <p className="text-sm font-bold text-sky-100">Donanma Yönetimi</p>
              <p className="text-[10px] text-sky-400/70">Liman tabanlı gemi konuşlandırma</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-800/70 text-zinc-400 hover:text-white transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── scroll body ── */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">

          {/* Status banners */}
          {!hasPort && !portInQueue && (
            <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 flex items-start gap-3">
              <span className="text-xl shrink-0">⚠️</span>
              <div>
                <p className="text-sm font-semibold text-amber-300">Liman Binası Gerekli</p>
                <p className="text-xs text-amber-400/70 mt-0.5">
                  Gemi konuşlandırmak için kıyı ilinizden birine <strong>Liman</strong> binası inşa edin.
                  Binalar → Ekonomi → Liman → haritada il seç.
                </p>
              </div>
            </div>
          )}
          {!hasPort && portInQueue && (
            <div className="rounded-xl border border-sky-700/40 bg-sky-950/20 px-4 py-3 flex items-start gap-3">
              <span className="text-xl shrink-0">🏗️</span>
              <div>
                <p className="text-sm font-semibold text-sky-300">Liman İnşa Ediliyor</p>
                <p className="text-xs text-sky-400/70 mt-0.5">Tamamlandığında o ilden gemi konuşlandırabileceksiniz.</p>
              </div>
            </div>
          )}
          {hasPort && !hasShipyard && (
            <div className="rounded-xl border border-violet-700/40 bg-violet-950/20 px-4 py-3 flex items-start gap-3">
              <span className="text-xl shrink-0">🏭</span>
              <div>
                <p className="text-sm font-semibold text-violet-300">Gemi Tersanesi Gerekli</p>
                <p className="text-xs text-violet-400/70 mt-0.5">
                  Gemi üretmek için Binalar → Askeri → Gemi Tersanesi inşa edin.
                </p>
              </div>
            </div>
          )}

          {/* Active port provinces summary */}
          {hasPort && (
            <div className="rounded-xl border border-teal-800/30 bg-teal-950/15 px-3 py-2">
              <p className="text-[9px] uppercase tracking-widest text-teal-400/60 font-bold mb-1.5">Aktif Limanlar</p>
              <div className="flex flex-wrap gap-1.5">
                {portProvinces.map((pp) => (
                  <span key={pp.id} className="text-[10px] px-2 py-0.5 rounded-full bg-teal-900/40 border border-teal-700/40 text-teal-300">
                    ⚓ {pp.name} Lv{pp.level}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Deploy section */}
          <div className="rounded-xl border border-zinc-700/40 bg-zinc-900/40 p-4 flex flex-col gap-3">
            <p className="text-[9px] uppercase tracking-widest text-zinc-400 font-bold">Yeni Gemi Konuşlandır</p>

            {/* Port province selection */}
            <div>
              <label className="text-[10px] text-teal-400/70 mb-1 block font-semibold">Çıkış Limanı</label>
              {!hasPort ? (
                <p className="text-[10px] text-zinc-600 italic">Önce kıyı bir ile liman inşa edin</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {portProvinces.map((pp) => (
                    <button
                      key={pp.id}
                      onClick={() => setSelectedPortProvince(pp.id)}
                      className={`text-[10px] px-2.5 py-1 rounded-lg border transition-colors ${
                        effectivePortProvince === pp.id
                          ? "border-teal-500 bg-teal-900/40 text-teal-200"
                          : "border-zinc-700/50 text-zinc-400 hover:border-zinc-500"
                      }`}
                    >
                      ⚓ {pp.name} <span className="opacity-50 text-[8px]">Lv{pp.level}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Tip: move to sea after deploy */}
            {effectivePortProvince && (
              <p className="text-[9px] text-sky-400/60 bg-sky-950/20 rounded-lg px-3 py-1.5 border border-sky-800/20">
                💡 Gemiler limana konuşlandırılır — haritada deniz bölgesine tıklayarak açık denize gönderin.
              </p>
            )}

            {/* Ship type selection */}
            <div>
              <label className="text-[10px] text-zinc-500 mb-1 block">Gemi Türü</label>
              <div className="grid grid-cols-2 gap-2">
                {SHIP_OPTIONS.map((opt) => {
                  const cost = UNIT_TYPES[opt.unitType]?.buildCost ?? 0;
                  const unlocked = recruitableShips.includes(opt.unitType);
                  return (
                    <button
                      key={opt.unitType}
                      onClick={() => unlocked && setSelectedShip(opt.unitType)}
                      disabled={!unlocked}
                      className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                        !unlocked ? "border-zinc-800/30 opacity-40 cursor-not-allowed"
                        : selectedShip === opt.unitType ? opt.accent + " " + opt.color
                        : "border-zinc-700/40 text-zinc-500 hover:border-zinc-600"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-base leading-none">{opt.emoji}</span>
                        <span className="text-[11px] font-bold">{opt.label}</span>
                      </div>
                      <p className="text-[9px] opacity-70 leading-tight">{opt.desc}</p>
                      <p className="text-[9px] font-mono mt-1 opacity-80">{cost} ₺ / adet</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity + deploy */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-[10px] text-zinc-500">Adet:</label>
                <input
                  type="number" min={1} max={20} value={deployQty}
                  onChange={(e) => setDeployQty(Math.max(1, Math.min(20, +e.target.value)))}
                  className="w-16 text-center text-xs bg-zinc-800 border border-zinc-600 rounded px-2 py-1 text-foreground"
                />
              </div>
              <div className="flex-1 text-right">
                <p className="text-[10px] text-zinc-500">Toplam maliyet</p>
                <p className="text-sm font-bold font-mono text-amber-400">{fmtGold(deployCost)}</p>
              </div>
              <button
                disabled={!canDeploy}
                onClick={handleDeploy}
                className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors"
              >
                Konuşlandır
              </button>
            </div>

            {!hasPort && <p className="text-[10px] text-amber-400/70">Konuşlandırmak için liman gerekli</p>}

            {feedback && (
              <p className={`text-[11px] text-center font-semibold ${feedback.ok ? "text-emerald-400" : "text-red-400"}`}>
                {feedback.msg}
              </p>
            )}
          </div>

          {/* Player fleet overview */}
          <div>
            <button
              className="w-full flex items-center gap-2 text-[9px] uppercase tracking-widest text-zinc-400 font-bold mb-2"
              onClick={() => setShowFleet((v) => !v)}
            >
              <Waves className="w-3 h-3 text-sky-400" />
              <span>Kendi Donanmam ({navalFleets.length} filo)</span>
              <ChevronDown className={`w-3 h-3 ml-auto transition-transform ${showFleet ? "" : "-rotate-90"}`} />
            </button>
            {showFleet && (
              <div className="flex flex-col gap-2">
                {navalFleets.length === 0 && (
                  <p className="text-[10px] text-zinc-600 text-center py-3">Henüz konuşlandırılmış gemi yok</p>
                )}
                {navalFleets.map((fleet) => (
                  <div key={fleet.id} className={`rounded-xl border px-4 py-3 ${fleet.atPort ? "border-teal-800/30 bg-teal-950/15" : "border-sky-800/30 bg-sky-950/15"}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Ship className={`w-3.5 h-3.5 ${fleet.atPort ? "text-teal-400" : "text-sky-400"}`} />
                        <p className={`text-[11px] font-bold ${fleet.atPort ? "text-teal-200" : "text-sky-200"}`}>{fleet.locationName}</p>
                        {fleet.atPort && <span className="text-[8px] px-1.5 py-0.5 rounded-full bg-teal-900/60 text-teal-400 border border-teal-700/40">⚓ demirli</span>}
                      </div>
                      <p className="text-[10px] text-zinc-400/70 font-mono">{fmt(fleet.hc)} personel</p>
                    </div>
                    {fleet.atPort && (
                      <p className="text-[9px] text-teal-400/60 mb-1.5">Haritada deniz bölgesine tıklayarak açık denize gönderin</p>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(fleet.units).map(([unitId, cnt]) => (
                        <span key={unitId} className={`text-[9px] px-2 py-0.5 rounded-full border ${fleet.atPort ? "bg-teal-900/40 border-teal-700/30 text-teal-300" : "bg-sky-900/40 border-sky-700/30 text-sky-300"}`}>
                          {cnt}× {UNIT_TYPES[unitId as UnitTypeId]?.labelTr ?? unitId}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* World naval overview */}
          <div>
            <button
              className="w-full flex items-center gap-2 text-[9px] uppercase tracking-widest text-zinc-400 font-bold mb-2"
              onClick={() => setShowWorldFleet((v) => !v)}
            >
              <Ship className="w-3 h-3 text-indigo-400" />
              <span>Dünya Donanmaları ({worldNavalByZone.length} deniz bölgesi)</span>
              <ChevronDown className={`w-3 h-3 ml-auto transition-transform ${showWorldFleet ? "" : "-rotate-90"}`} />
            </button>
            {showWorldFleet && (
              <div className="flex flex-col gap-2">
                {worldNavalByZone.length === 0 && (
                  <p className="text-[10px] text-zinc-600 text-center py-3">Dünyada hiçbir deniz kuvveti yok</p>
                )}
                {worldNavalByZone.map((zone) => (
                  <div key={zone.id} className="rounded-xl border border-indigo-800/30 bg-indigo-950/10 px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <Waves className="w-3 h-3 text-indigo-400" />
                      <p className="text-[11px] font-bold text-indigo-200">{zone.zoneName}</p>
                      <span className="ml-auto text-[9px] text-indigo-400/60 font-mono">
                        {zone.entries.length} ülke
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      {zone.entries.map((entry, i) => {
                        const isPlayer = entry.iso3 === countryIso3;
                        return (
                          <div key={i} className={`flex items-center justify-between px-2 py-1 rounded-lg ${isPlayer ? "bg-sky-900/30 border border-sky-700/30" : "bg-zinc-900/30"}`}>
                            <span className={`text-[10px] font-bold ${isPlayer ? "text-sky-300" : "text-zinc-400"}`}>
                              {isPlayer ? "⚓ " : ""}{entry.iso3}
                            </span>
                            <div className="flex flex-wrap gap-1 justify-end">
                              {Object.entries(entry.units).slice(0, 4).map(([unitId, cnt]) => (
                                <span key={unitId} className="text-[9px] px-1.5 py-0.5 rounded-full bg-zinc-800/60 text-zinc-400">
                                  {cnt}× {UNIT_TYPES[unitId as UnitTypeId]?.labelTr ?? unitId}
                                </span>
                              ))}
                            </div>
                            <span className="text-[9px] text-zinc-500 font-mono ml-2 shrink-0">{fmt(entry.hc)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── footer ── */}
        <div className="shrink-0 border-t border-sky-800/30 bg-zinc-900/60 px-5 py-2 flex justify-between items-center">
          <p className="text-[10px] text-zinc-600">Hazine: <span className="text-amber-400 font-mono">{fmtGold(treasury)}</span></p>
          <button onClick={onClose} className="px-3 py-1.5 rounded-lg bg-zinc-800/70 hover:bg-zinc-700/70 text-xs text-zinc-300 transition-colors">
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
