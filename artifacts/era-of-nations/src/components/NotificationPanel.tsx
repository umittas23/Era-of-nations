import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Mail, Swords, Handshake, ShieldAlert, ShieldOff, Users, Footprints, Check, X, SlidersHorizontal, Factory, ShoppingBag } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { countryDisplayName } from "@/lib/countryNamesTr";

export interface GameNotification {
  id: string;
  type:
    | "war_declared"
    | "alliance_offer"
    | "alliance_accepted"
    | "alliance_rejected"
    | "alliance_broken"
    | "ally_called"
    | "ally_joined"
    | "border_pass_granted"
    | "border_pass_request"
    | "border_pass_denied"
    | "foreign_factory_proposal"
    | "foreign_factory_accepted"
    | "foreign_factory_rejected"
    | "foreign_factory_built"
    | "military_trade_offer";
  fromIso3: string;
  toIso3?: string;
  recipientIso3?: string;
  tick: number;
  read: boolean;
  factoryType?: string;
  proposalId?: string;
  militaryItemType?: string;
  militaryQuantity?: number;
  militaryPricePerUnit?: number;
  /** Trade offer ID — present on military_trade_offer so player can accept/reject. */
  militaryTradeOfferId?: string;
}

// ── Filter categories ──────────────────────────────────────────────────────
type FilterKey = "war" | "alliance_offer" | "alliance_response" | "ally_called" | "border_pass" | "factory" | "trade_offer";

const FILTER_DEFS: { key: FilterKey; label: string; types: GameNotification["type"][] }[] = [
  { key: "war",               label: "Savaş bildirimleri",       types: ["war_declared"] },
  { key: "alliance_offer",    label: "İttifak teklifleri",        types: ["alliance_offer"] },
  { key: "alliance_response", label: "İttifak yanıtları",         types: ["alliance_accepted", "alliance_rejected", "alliance_broken", "ally_joined"] },
  { key: "ally_called",       label: "Müttefik çağrıları",        types: ["ally_called"] },
  { key: "border_pass",       label: "Geçiş izinleri",            types: ["border_pass_granted", "border_pass_request", "border_pass_denied"] },
  { key: "factory",           label: "Yabancı Fabrika",           types: ["foreign_factory_proposal", "foreign_factory_accepted", "foreign_factory_rejected", "foreign_factory_built"] },
  { key: "trade_offer",       label: "Askeri Ticaret Teklifleri", types: ["military_trade_offer"] },
];

const FILTER_STORAGE_KEY = "eon_notif_muted_v1";

function loadMuted(): Set<FilterKey> {
  try {
    const raw = localStorage.getItem(FILTER_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as FilterKey[];
    return new Set(arr);
  } catch {
    return new Set();
  }
}

function saveMuted(muted: Set<FilterKey>) {
  localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify([...muted]));
}

function getTypeCategory(type: GameNotification["type"]): FilterKey {
  for (const def of FILTER_DEFS) {
    if ((def.types as string[]).includes(type)) return def.key;
  }
  return "war";
}

// ── Visual helpers ─────────────────────────────────────────────────────────
function getNotifConfig(type: GameNotification["type"]): { color: string; bg: string } {
  switch (type) {
    case "war_declared":      return { color: "#f87171", bg: "rgba(239,68,68,0.10)" };
    case "alliance_offer":    return { color: "#fbbf24", bg: "rgba(251,191,36,0.10)" };
    case "alliance_accepted": return { color: "#4ade80", bg: "rgba(74,222,128,0.10)" };
    case "alliance_rejected": return { color: "#f87171", bg: "rgba(239,68,68,0.08)" };
    case "alliance_broken":   return { color: "#fb923c", bg: "rgba(251,146,60,0.08)" };
    case "ally_called":
    case "ally_joined":       return { color: "#60a5fa", bg: "rgba(96,165,250,0.08)" };
    case "border_pass_granted": return { color: "#4ade80", bg: "rgba(74,222,128,0.10)" };
    case "border_pass_request": return { color: "#fbbf24", bg: "rgba(251,191,36,0.10)" };
    case "border_pass_denied":  return { color: "#f87171", bg: "rgba(239,68,68,0.08)" };
    case "foreign_factory_proposal": return { color: "#a78bfa", bg: "rgba(167,139,250,0.10)" };
    case "foreign_factory_accepted": return { color: "#4ade80", bg: "rgba(74,222,128,0.10)" };
    case "foreign_factory_rejected": return { color: "#f87171", bg: "rgba(239,68,68,0.08)" };
    case "foreign_factory_built":    return { color: "#60a5fa", bg: "rgba(96,165,250,0.08)" };
    case "military_trade_offer":     return { color: "#fb923c", bg: "rgba(251,146,60,0.10)" };
  }
}

const FACTORY_LABELS: Record<string, string> = {
  weapon_factory: "Silah Fabrikası",
  tank_factory: "Tank Fabrikası",
  armored_vehicle_factory: "Zırhlı Araç Fabrikası",
  aircraft_factory: "Uçak Fabrikası",
  helicopter_factory: "Helikopter Fabrikası",
  shipyard: "Gemi Tersanesi",
  missile_factory: "Füze Fabrikası",
};

function getNotifIcon(type: GameNotification["type"]) {
  switch (type) {
    case "war_declared":      return <Swords className="w-3.5 h-3.5" />;
    case "alliance_offer":    return <Handshake className="w-3.5 h-3.5" />;
    case "alliance_accepted": return <Handshake className="w-3.5 h-3.5" />;
    case "alliance_rejected": return <ShieldAlert className="w-3.5 h-3.5" />;
    case "alliance_broken":   return <ShieldOff className="w-3.5 h-3.5" />;
    case "ally_called":
    case "ally_joined":       return <Users className="w-3.5 h-3.5" />;
    case "border_pass_granted": return <Footprints className="w-3.5 h-3.5" />;
    case "border_pass_request": return <Footprints className="w-3.5 h-3.5" />;
    case "border_pass_denied":  return <Footprints className="w-3.5 h-3.5" />;
    case "foreign_factory_proposal":
    case "foreign_factory_accepted":
    case "foreign_factory_rejected":
    case "foreign_factory_built": return <Factory className="w-3.5 h-3.5" />;
    case "military_trade_offer": return <ShoppingBag className="w-3.5 h-3.5" />;
  }
}

function getNotifTitle(
  notif: GameNotification,
  countryOverrides?: Record<string, { name?: string; flagId?: string | null }>,
): string {
  const fromName = countryOverrides?.[notif.fromIso3]?.name ?? countryDisplayName(notif.fromIso3, notif.fromIso3);
  const toName = notif.toIso3
    ? (countryOverrides?.[notif.toIso3]?.name ?? countryDisplayName(notif.toIso3, notif.toIso3))
    : "";
  const factoryLabel = notif.factoryType ? (FACTORY_LABELS[notif.factoryType] ?? notif.factoryType) : "Fabrika";
  switch (notif.type) {
    case "war_declared":      return `${fromName} size savaş ilan etti!`;
    case "alliance_offer":    return `${fromName} ittifak teklif ediyor`;
    case "alliance_accepted": return `${fromName} ittifakı kabul etti!`;
    case "alliance_rejected": return `${fromName} ittifakı reddetti`;
    case "alliance_broken":   return `${fromName} ittifakı bozdu`;
    case "ally_called":
      return toName
        ? `${fromName}, ${toName}'e karşı desteğinizi istiyor`
        : `${fromName} savaşa katılmanızı istiyor`;
    case "ally_joined":       return `${fromName}, ${toName}'e karşı savaşa katıldı!`;
    case "border_pass_granted": return `${fromName} geçiş izni talebinizi kabul etti`;
    case "border_pass_request": return `${fromName} geçiş izni talep ediyor`;
    case "border_pass_denied":  return `${fromName} geçiş izni talebinizi reddetti`;
    case "foreign_factory_proposal": return `${fromName} topraklarınıza ${factoryLabel} kurmak istiyor`;
    case "foreign_factory_accepted": return `${fromName} ${factoryLabel} teklifinizi kabul etti!`;
    case "foreign_factory_rejected": return `${fromName} ${factoryLabel} teklifinizi reddetti`;
    case "foreign_factory_built":    return `${fromName}'deki ${factoryLabel} tamamlandı!`;
    case "military_trade_offer": {
      const ITEM_LABELS: Record<string, string> = {
        aircraft: "Savaş Uçağı", warships: "Savaş Gemisi", aircraft_carrier: "Uçak Gemisi",
        attack_helicopter: "Saldırı Helikopteri", tanks: "Tank", armored_vehicle: "Zırhlı Araç",
        weapon: "Silah", missile_short_range: "Kısa Menzilli Füze",
        missile_cruise: "Cruise Füze", missile_icbm: "ICBM", missile_nuclear: "Nükleer Füze",
      };
      const itemLabel = notif.militaryItemType ? (ITEM_LABELS[notif.militaryItemType] ?? notif.militaryItemType) : "Askeri Ekipman";
      const qty = notif.militaryQuantity ?? 0;
      return `${fromName} size ${qty} adet ${itemLabel} satmak istiyor`;
    }
  }
}

// ── Props ──────────────────────────────────────────────────────────────────
interface NotificationPanelProps {
  notifications: GameNotification[];
  countryOverrides?: Record<string, { name?: string; flagId?: string | null }>;
  onAcceptAlliance?: (notifId: string, fromIso3: string) => void;
  onRejectAlliance?: (notifId: string, fromIso3: string) => void;
  onAcceptAllyCall?: (notifId: string, allyIso3: string, enemyIso3: string) => void;
  onRejectAllyCall?: (notifId: string, allyIso3: string) => void;
  onAcceptBorderPass?: (notifId: string, fromIso3: string) => void;
  onRejectBorderPass?: (notifId: string, fromIso3: string) => void;
  onAcceptForeignFactory?: (notifId: string, proposalId: string) => void;
  onRejectForeignFactory?: (notifId: string, proposalId: string) => void;
  onAcceptMilitaryOffer?: (notifId: string, offerId: string) => void;
  onRejectMilitaryOffer?: (notifId: string, offerId: string) => void;
  onOpenMilitaryMarket?: () => void;
  onMarkRead?: (ids: string[]) => void;
}

// ── Component ──────────────────────────────────────────────────────────────
export function NotificationPanel({
  notifications,
  countryOverrides,
  onAcceptAlliance,
  onRejectAlliance,
  onAcceptAllyCall,
  onRejectAllyCall,
  onAcceptBorderPass,
  onRejectBorderPass,
  onAcceptForeignFactory,
  onRejectForeignFactory,
  onAcceptMilitaryOffer,
  onRejectMilitaryOffer,
  onOpenMilitaryMarket,
  onMarkRead,
}: NotificationPanelProps) {
  const [open, setOpen] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [muted, setMuted] = useState<Set<FilterKey>>(loadMuted);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLButtonElement>(null);

  // Badge count excludes muted categories
  const unreadCount = notifications.filter(
    (n) => !n.read && !muted.has(getTypeCategory(n.type)),
  ).length;

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        panelRef.current && !panelRef.current.contains(t) &&
        tabRef.current && !tabRef.current.contains(t)
      ) {
        setOpen(false);
        setShowFilter(false);
      }
    };
    window.addEventListener("mousedown", handler);
    return () => window.removeEventListener("mousedown", handler);
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    setShowFilter(false);
    const ids = notifications.filter((n) => !n.read).map((n) => n.id);
    if (ids.length > 0) onMarkRead?.(ids);
  };

  const handleToggle = () => (open ? handleClose() : setOpen(true));

  const toggleMuted = (key: FilterKey) => {
    setMuted((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      saveMuted(next);
      return next;
    });
  };

  return createPortal(
    <>
      {/* ── Right-edge notch/tab ── */}
      <button
        ref={tabRef}
        onClick={handleToggle}
        data-testid="button-notifications"
        title="Gelen Kutusu"
        className="fixed z-[9996] flex flex-col items-center justify-center gap-1 transition-all"
        style={{
          top: 52,
          right: open ? 320 : 0,
          width: 28,
          paddingTop: 10,
          paddingBottom: 10,
          borderRadius: "6px 0 0 6px",
          background: unreadCount > 0
            ? "linear-gradient(180deg, rgba(180,150,80,0.30) 0%, rgba(140,110,50,0.22) 100%)"
            : "rgba(18,18,24,0.90)",
          border: unreadCount > 0
            ? "1px solid rgba(180,150,80,0.55)"
            : "1px solid rgba(255,255,255,0.10)",
          borderRight: "none",
          boxShadow: "-3px 0 12px rgba(0,0,0,0.5)",
          color: unreadCount > 0 ? "#e8d5a0" : "#71717a",
          transition: "right 0.25s ease, background 0.2s",
          cursor: "pointer",
        }}
      >
        <Mail className="w-3.5 h-3.5" />
        {unreadCount > 0 && (
          <span
            className="flex items-center justify-center rounded-full font-bold"
            style={{
              minWidth: 16,
              height: 16,
              fontSize: 9,
              background: "#ef4444",
              color: "#fff",
              border: "1px solid rgba(0,0,0,0.4)",
            }}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* ── Slide-in notification panel ── */}
      <div
        ref={panelRef}
        className="fixed z-[9995] top-0 flex flex-col"
        style={{
          right: 0,
          width: 320,
          height: "100vh",
          background: "rgba(10,10,14,0.97)",
          borderLeft: "1px solid rgba(180,150,80,0.25)",
          boxShadow: "-8px 0 32px rgba(0,0,0,0.7)",
          transform: open ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.25s ease",
          pointerEvents: open ? "auto" : "none",
        }}
      >
        {/* Panel header */}
        <div
          className="flex items-center justify-between px-4 py-3 shrink-0"
          style={{
            background: "linear-gradient(180deg, rgba(180,150,80,0.14) 0%, rgba(180,150,80,0.03) 100%)",
            borderBottom: "1px solid rgba(180,150,80,0.20)",
          }}
        >
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4" style={{ color: "#e8d5a0" }} />
            <span
              className="text-[12px] font-bold uppercase tracking-widest"
              style={{ color: "#e8d5a0", fontFamily: "'Georgia', serif" }}
            >
              Gelen Kutusu
            </span>
            {unreadCount > 0 && (
              <span
                className="flex items-center justify-center rounded-full text-[9px] font-bold px-1.5 py-0.5"
                style={{ background: "#ef4444", color: "#fff", minWidth: 18 }}
              >
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {/* Filter toggle */}
            <button
              onClick={() => setShowFilter((v) => !v)}
              title="Filtre ayarları"
              className="transition-colors"
              style={{ color: showFilter ? "#e8d5a0" : "#52525b" }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
            {unreadCount > 0 && (
              <button
                onClick={() => {
                  const ids = notifications.filter((n) => !n.read).map((n) => n.id);
                  onMarkRead?.(ids);
                }}
                className="text-[9px] text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                Tümünü okundu işaretle
              </button>
            )}
            <button onClick={handleClose} className="text-zinc-500 hover:text-zinc-200 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter drawer */}
        {showFilter && (
          <div
            className="shrink-0 px-4 py-3 flex flex-col gap-2"
            style={{
              background: "rgba(180,150,80,0.05)",
              borderBottom: "1px solid rgba(180,150,80,0.14)",
            }}
          >
            <p className="text-[9px] uppercase tracking-widest text-zinc-500 mb-1">
              Rozet sayısından hariç tut
            </p>
            {FILTER_DEFS.map((def) => {
              const isMuted = muted.has(def.key);
              return (
                <label
                  key={def.key}
                  className="flex items-center gap-2.5 cursor-pointer select-none"
                >
                  <div
                    onClick={() => toggleMuted(def.key)}
                    className="w-8 h-4 rounded-full relative transition-colors flex-shrink-0"
                    style={{
                      background: isMuted ? "rgba(239,68,68,0.40)" : "rgba(74,222,128,0.30)",
                      border: isMuted ? "1px solid rgba(239,68,68,0.50)" : "1px solid rgba(74,222,128,0.40)",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      className="absolute top-0.5 w-3 h-3 rounded-full transition-all"
                      style={{
                        left: isMuted ? 2 : "calc(100% - 14px)",
                        background: isMuted ? "#f87171" : "#4ade80",
                      }}
                    />
                  </div>
                  <span
                    className="text-[11px]"
                    style={{ color: isMuted ? "#71717a" : "#a1a1aa" }}
                    onClick={() => toggleMuted(def.key)}
                  >
                    {def.label}
                  </span>
                </label>
              );
            })}
            <p className="text-[9px] text-zinc-600 mt-1">
              Susturulan kategoriler listede görünür ama rozeti etkilemez.
            </p>
          </div>
        )}

        {/* Notification list */}
        <div className="flex-1 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-600">
              <Mail className="w-10 h-10 opacity-20" />
              <p className="text-[12px]">Bildirim yok</p>
            </div>
          ) : (
            <div className="flex flex-col">
              {notifications.map((notif, idx) => {
                const cfg = getNotifConfig(notif.type);
                const icon = getNotifIcon(notif.type);
                const title = getNotifTitle(notif, countryOverrides);
                const isOffer = notif.type === "alliance_offer";
                const isAllyCalled = notif.type === "ally_called";
                const isBorderPassRequest = notif.type === "border_pass_request";
                const isForeignFactoryProposal = notif.type === "foreign_factory_proposal" && !!notif.proposalId;
                const isMilitaryTradeOffer = notif.type === "military_trade_offer";
                const hasMilitaryOfferId = isMilitaryTradeOffer && !!notif.militaryTradeOfferId;
                return (
                  <div
                    key={notif.id}
                    className="px-4 py-3 flex flex-col gap-2"
                    style={{
                      background: notif.read ? "transparent" : cfg.bg,
                      borderBottom: idx < notifications.length - 1
                        ? "1px solid rgba(255,255,255,0.05)"
                        : "none",
                      opacity: notif.read ? 0.5 : 1,
                    }}
                  >
                    <div className="flex items-start gap-3">
                      {/* Type icon */}
                      <div
                        className="shrink-0 mt-0.5 flex items-center justify-center w-6 h-6 rounded-full"
                        style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}40` }}
                      >
                        {icon}
                      </div>
                      {/* Flag + text */}
                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <CountryFlag
                            iso3={notif.fromIso3}
                            flagId={countryOverrides?.[notif.fromIso3]?.flagId}
                            width={20}
                            height={14}
                          />
                          <p
                            className="text-[12px] leading-snug"
                            style={{
                              color: notif.read ? "#71717a" : cfg.color,
                              fontFamily: "'Georgia', serif",
                            }}
                          >
                            {title}
                          </p>
                        </div>
                        {/* Show enemy flag for ally_called */}
                        {isAllyCalled && notif.toIso3 && (
                          <div className="flex items-center gap-1.5 ml-0.5">
                            <span className="text-[10px] text-zinc-500">Düşman:</span>
                            <CountryFlag
                              iso3={notif.toIso3}
                              flagId={countryOverrides?.[notif.toIso3]?.flagId}
                              width={18}
                              height={12}
                            />
                            <span className="text-[10px] text-zinc-400">
                              {countryOverrides?.[notif.toIso3]?.name ?? countryDisplayName(notif.toIso3, notif.toIso3)}
                            </span>
                          </div>
                        )}
                      </div>
                      {/* Unread dot */}
                      {!notif.read && (
                        <div
                          className="shrink-0 w-1.5 h-1.5 rounded-full mt-1.5"
                          style={{ background: cfg.color }}
                        />
                      )}
                    </div>

                    {/* Alliance offer buttons */}
                    {isOffer && !notif.read && (
                      <div className="flex gap-2 ml-9">
                        <button
                          onClick={() => {
                            onAcceptAlliance?.(notif.id, notif.fromIso3);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(74,222,128,0.15)",
                            border: "1px solid rgba(74,222,128,0.30)",
                            color: "#4ade80",
                          }}
                        >
                          <Check className="w-3 h-3" /> Kabul Et
                        </button>
                        <button
                          onClick={() => {
                            onRejectAlliance?.(notif.id, notif.fromIso3);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(239,68,68,0.12)",
                            border: "1px solid rgba(239,68,68,0.25)",
                            color: "#f87171",
                          }}
                        >
                          <X className="w-3 h-3" /> Reddet
                        </button>
                      </div>
                    )}

                    {/* Border pass request buttons */}
                    {isBorderPassRequest && !notif.read && (
                      <div className="flex gap-2 ml-9">
                        <button
                          onClick={() => {
                            onAcceptBorderPass?.(notif.id, notif.fromIso3);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(74,222,128,0.15)",
                            border: "1px solid rgba(74,222,128,0.30)",
                            color: "#4ade80",
                          }}
                        >
                          <Check className="w-3 h-3" /> İzin Ver
                        </button>
                        <button
                          onClick={() => {
                            onRejectBorderPass?.(notif.id, notif.fromIso3);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(239,68,68,0.12)",
                            border: "1px solid rgba(239,68,68,0.25)",
                            color: "#f87171",
                          }}
                        >
                          <X className="w-3 h-3" /> Reddet
                        </button>
                      </div>
                    )}

                    {/* Ally called buttons */}
                    {isAllyCalled && !notif.read && notif.toIso3 && (
                      <div className="flex gap-2 ml-9">
                        <button
                          onClick={() => {
                            onAcceptAllyCall?.(notif.id, notif.fromIso3, notif.toIso3!);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(96,165,250,0.15)",
                            border: "1px solid rgba(96,165,250,0.30)",
                            color: "#60a5fa",
                          }}
                        >
                          <Swords className="w-3 h-3" /> Savaşa Katıl
                        </button>
                        <button
                          onClick={() => {
                            onRejectAllyCall?.(notif.id, notif.fromIso3);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(239,68,68,0.10)",
                            border: "1px solid rgba(239,68,68,0.22)",
                            color: "#f87171",
                          }}
                        >
                          <X className="w-3 h-3" /> Reddet
                        </button>
                      </div>
                    )}

                    {/* Foreign factory proposal buttons */}
                    {isForeignFactoryProposal && !notif.read && (
                      <div className="flex gap-2 ml-9">
                        <button
                          onClick={() => {
                            onAcceptForeignFactory?.(notif.id, notif.proposalId!);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(167,139,250,0.15)",
                            border: "1px solid rgba(167,139,250,0.30)",
                            color: "#a78bfa",
                          }}
                        >
                          <Check className="w-3 h-3" /> İzin Ver
                        </button>
                        <button
                          onClick={() => {
                            onRejectForeignFactory?.(notif.id, notif.proposalId!);
                            onMarkRead?.([notif.id]);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(239,68,68,0.10)",
                            border: "1px solid rgba(239,68,68,0.22)",
                            color: "#f87171",
                          }}
                        >
                          <X className="w-3 h-3" /> Reddet
                        </button>
                      </div>
                    )}

                    {/* Military trade offer — accept/reject if offer ID exists, else open market */}
                    {isMilitaryTradeOffer && !notif.read && hasMilitaryOfferId && (
                      <div className="flex flex-col gap-1.5 ml-9">
                        <div className="text-[10px] text-zinc-400">
                          {(notif.militaryQuantity ?? 0)} adet — {(notif.militaryPricePerUnit ?? 0).toLocaleString()} ₺/birim
                          {" · "}Toplam: {((notif.militaryQuantity ?? 0) * (notif.militaryPricePerUnit ?? 0)).toLocaleString()} ₺
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              onAcceptMilitaryOffer?.(notif.id, notif.militaryTradeOfferId!);
                              onMarkRead?.([notif.id]);
                            }}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                            style={{
                              background: "rgba(251,146,60,0.15)",
                              border: "1px solid rgba(251,146,60,0.35)",
                              color: "#fb923c",
                            }}
                          >
                            <Check className="w-3 h-3" /> Satın Al
                          </button>
                          <button
                            onClick={() => {
                              onRejectMilitaryOffer?.(notif.id, notif.militaryTradeOfferId!);
                              onMarkRead?.([notif.id]);
                            }}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                            style={{
                              background: "rgba(239,68,68,0.10)",
                              border: "1px solid rgba(239,68,68,0.22)",
                              color: "#f87171",
                            }}
                          >
                            <X className="w-3 h-3" /> Reddet
                          </button>
                        </div>
                      </div>
                    )}
                    {isMilitaryTradeOffer && !notif.read && !hasMilitaryOfferId && (
                      <div className="flex gap-2 ml-9">
                        <button
                          onClick={() => {
                            onOpenMilitaryMarket?.();
                            onMarkRead?.([notif.id]);
                            setOpen(false);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[11px] font-bold transition-colors hover:brightness-110"
                          style={{
                            background: "rgba(251,146,60,0.15)",
                            border: "1px solid rgba(251,146,60,0.35)",
                            color: "#fb923c",
                          }}
                        >
                          <ShoppingBag className="w-3 h-3" /> Teklife Bak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}
