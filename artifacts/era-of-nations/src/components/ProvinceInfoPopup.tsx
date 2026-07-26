import { X, Users, Sword, Wheat, Shield, Swords, Building2, FlaskConical, Drill } from "lucide-react";
import { PROVINCES_BY_ID, ECONOMY_BUILDING_DEFS, RESEARCH_BUILDING_DEFS, type EconomyBuildingType, type ResearchBuildingType } from "@workspace/game-engine";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { CountryFlag } from "@/components/CountryFlag";
import { useLanguage } from "@/lib/i18n";

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return Math.round(n).toLocaleString();
  return n.toString();
}

export interface ProvinceInfo {
  provinceId: string;
  ownerCountryIso3: string;
  population: number;
  army: number;
  isOwn?: boolean;
  /** Owner's player-chosen rename/flag override, if any. */
  nameOverride?: string;
  flagId?: string;
  /** Economy building levels for the province's owner country. */
  economyBuildings?: Partial<Record<EconomyBuildingType, number>>;
  /** Research building levels for the province's owner country. */
  researchBuildings?: Partial<Record<ResearchBuildingType, number>>;
  /** Oil well level at this specific province (0 = none). */
  oilWellLevel?: number;
  /** Active building queue items for the owner country. */
  buildingQueueForCountry?: Array<{ id?: string; category: string; buildingType: string; ticksRemaining: number }>;
}

export function ProvinceInfoPopup({
  info,
  onClose,
  onDeclareWar,
  isAtWar,
  onBuild,
}: {
  info: ProvinceInfo;
  onClose: () => void;
  /** If provided and the province is foreign + not already at war, show a "Savaş İlan Et" button. */
  onDeclareWar?: () => void;
  /** Whether we're already at war with this province's owner. */
  isAtWar?: boolean;
  /** If provided (own province), show a "İnşaat" / build button. */
  onBuild?: () => void;
}) {
  const { t } = useLanguage();
  const staticInfo = PROVINCES_BY_ID.get(info.provinceId);
  const countryName = info.nameOverride || countryDisplayName(info.ownerCountryIso3, info.ownerCountryIso3);

  // Derived stats
  const productivity = Math.round(info.population * 0.00065);
  const defense = Math.round(info.army * 1.15);

  return (
    <div
      className="absolute z-30 bottom-0 left-0 right-0"
      data-testid="panel-province-info"
    >
      {/* AoH-style bottom bar */}
      <div
        className="mx-auto"
        style={{
          background: "linear-gradient(180deg, rgba(12,20,8,0.0) 0%, rgba(6,12,4,0.97) 18%)",
          borderTop: "1px solid rgba(180,150,80,0.35)",
        }}
      >
        <div className="flex items-stretch gap-0" style={{ minHeight: 80 }}>

          {/* Flag + Province name block */}
          <div
            className="flex flex-col justify-center px-4 py-2 gap-0.5 min-w-[180px]"
            style={{ borderRight: "1px solid rgba(180,150,80,0.20)" }}
          >
            <div className="flex items-center gap-2">
              <CountryFlag
                iso3={info.ownerCountryIso3}
                flagId={info.flagId}
                width={22}
                height={15}
                className="[filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.6))]"
              />
              <span
                className="text-xs font-semibold truncate max-w-[130px]"
                style={{ color: "#c8a84a", letterSpacing: "0.04em" }}
              >
                {countryName}
              </span>
              {info.isOwn && (
                <span
                  className="text-[9px] px-1 rounded"
                  style={{
                    background: "rgba(80,160,80,0.25)",
                    color: "#80d080",
                    border: "1px solid rgba(80,160,80,0.4)",
                  }}
                >
                  {t.provinceInfo.you}
                </span>
              )}
            </div>
            <p
              className="font-serif font-bold text-sm leading-tight truncate"
              style={{ color: "#f0e4c0" }}
              data-testid="text-province-info-name"
            >
              {staticInfo?.name ?? info.provinceId}
            </p>
            {staticInfo?.nameLocal && staticInfo.nameLocal !== staticInfo.name && (
              <p className="text-[10px] truncate" style={{ color: "#9a8860" }}>
                {staticInfo.nameLocal}
              </p>
            )}
          </div>

          {/* Stats row */}
          <div className="flex flex-1 items-center">

            <StatBlock
              icon={<Users className="w-3.5 h-3.5" />}
              label={t.provinceInfo.population}
              value={fmt(info.population)}
              color="#60a8e0"
            />
            <Divider />
            <StatBlock
              icon={<Sword className="w-3.5 h-3.5" />}
              label={t.provinceInfo.army}
              value={fmt(info.army)}
              color="#e06060"
            />
            <Divider />
            <StatBlock
              icon={<Shield className="w-3.5 h-3.5" />}
              label={t.provinceInfo.defense}
              value={fmt(defense)}
              color="#e0a040"
            />
            <Divider />
            <StatBlock
              icon={<Wheat className="w-3.5 h-3.5" />}
              label={t.provinceInfo.production}
              value={fmt(productivity)}
              color="#80c060"
            />

          </div>

          {/* Declare war button — shown for foreign provinces when not already at war */}
          {!info.isOwn && onDeclareWar && !isAtWar && (
            <div className="flex items-center px-3" style={{ borderLeft: "1px solid rgba(180,150,80,0.20)" }}>
              <button
                onClick={() => { onDeclareWar(); onClose(); }}
                className="flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition-all"
                style={{
                  background: "rgba(180,30,20,0.85)",
                  border: "1px solid rgba(255,80,60,0.55)",
                  color: "#fde4d0",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "rgba(220,40,25,0.95)";
                  e.currentTarget.style.borderColor = "rgba(255,100,80,0.8)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "rgba(180,30,20,0.85)";
                  e.currentTarget.style.borderColor = "rgba(255,80,60,0.55)";
                }}
              >
                <Swords className="w-3.5 h-3.5" />
                Savaş İlan Et
              </button>
            </div>
          )}

          {/* At-war badge — shown when already at war */}
          {!info.isOwn && isAtWar && (
            <div className="flex items-center px-3" style={{ borderLeft: "1px solid rgba(180,150,80,0.20)" }}>
              <span
                className="flex items-center gap-1 text-xs font-bold px-2 py-1 rounded"
                style={{
                  background: "rgba(180,30,20,0.4)",
                  border: "1px solid rgba(255,80,60,0.4)",
                  color: "#f88",
                }}
              >
                <Swords className="w-3 h-3" />
                Savaşta
              </span>
            </div>
          )}

          {/* Buildings panel — shown only when there's something to display */}
          {info.isOwn && (
            <div
              className="flex items-center gap-2 px-4 py-2 flex-wrap"
              style={{ borderLeft: "1px solid rgba(180,150,80,0.20)", minWidth: 180, maxWidth: 340 }}
            >
              {/* Oil well */}
              {(info.oilWellLevel ?? 0) > 0 && (
                <BuildingBadge
                  icon={<Drill className="w-3 h-3" />}
                  label="Petrol"
                  level={info.oilWellLevel!}
                  color="#f0a020"
                />
              )}
              {/* Economy buildings */}
              {info.economyBuildings && (Object.entries(info.economyBuildings) as [EconomyBuildingType, number][]).map(([type, level]) =>
                level > 0 ? (
                  <BuildingBadge
                    key={type}
                    icon={<Building2 className="w-3 h-3" />}
                    label={ECONOMY_BUILDING_DEFS[type]?.labelTr ?? type}
                    level={level}
                    color="#60c080"
                    inQueue={info.buildingQueueForCountry?.some(q => q.buildingType === type)}
                  />
                ) : null
              )}
              {/* Research buildings */}
              {info.researchBuildings && (Object.entries(info.researchBuildings) as [ResearchBuildingType, number][]).map(([type, level]) =>
                level > 0 ? (
                  <BuildingBadge
                    key={type}
                    icon={<FlaskConical className="w-3 h-3" />}
                    label={RESEARCH_BUILDING_DEFS[type]?.labelTr ?? type}
                    level={level}
                    color="#a080e0"
                    inQueue={info.buildingQueueForCountry?.some(q => q.buildingType === type)}
                  />
                ) : null
              )}
              {/* Active queue items not yet at level 1 */}
              {info.buildingQueueForCountry?.filter(q => {
                const ecoLvl = info.economyBuildings?.[q.buildingType as EconomyBuildingType] ?? 0;
                const resLvl = info.researchBuildings?.[q.buildingType as ResearchBuildingType] ?? 0;
                return ecoLvl === 0 && resLvl === 0;
              }).map(q => (
                <BuildingBadge
                  key={q.id ?? q.buildingType}
                  icon={q.category === "research" ? <FlaskConical className="w-3 h-3" /> : <Building2 className="w-3 h-3" />}
                  label={
                    q.category === "economy"
                      ? (ECONOMY_BUILDING_DEFS[q.buildingType as EconomyBuildingType]?.labelTr ?? q.buildingType)
                      : (RESEARCH_BUILDING_DEFS[q.buildingType as ResearchBuildingType]?.labelTr ?? q.buildingType)
                  }
                  level={0}
                  color="#888"
                  inQueue
                />
              ))}
              {/* Empty state */}
              {!(info.oilWellLevel && info.oilWellLevel > 0) &&
               !Object.values(info.economyBuildings ?? {}).some(v => v > 0) &&
               !Object.values(info.researchBuildings ?? {}).some(v => v > 0) &&
               !(info.buildingQueueForCountry?.length) && (
                <span className="text-[10px]" style={{ color: "#5a4830" }}>Bina yok</span>
              )}
            </div>
          )}

          {/* Close button */}
          <div className="flex items-center px-3" style={{ borderLeft: "1px solid rgba(180,150,80,0.20)" }}>
            <button
              onClick={onClose}
              className="rounded p-1.5 transition-colors"
              style={{ color: "#806040" }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "#c8a84a")}
              onMouseLeave={(e) => (e.currentTarget.style.color = "#806040")}
              aria-label="close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BuildingBadge({
  icon, label, level, color, inQueue,
}: { icon: React.ReactNode; label: string; level: number; color: string; inQueue?: boolean }) {
  return (
    <div
      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium"
      style={{
        background: inQueue && level === 0 ? "rgba(120,100,60,0.18)" : `${color}18`,
        border: `1px solid ${inQueue && level === 0 ? "rgba(180,150,80,0.25)" : color + "44"}`,
        color: inQueue && level === 0 ? "#806040" : color,
        opacity: inQueue && level === 0 ? 0.75 : 1,
      }}
      title={inQueue ? "İnşa ediliyor…" : undefined}
    >
      {icon}
      <span>{label}</span>
      {level > 0 && <span className="opacity-60">Sv.{level}</span>}
      {inQueue && <span className="opacity-50 text-[9px]">⚙</span>}
    </div>
  );
}

function Divider() {
  return (
    <div
      className="self-stretch my-3"
      style={{ width: 1, background: "rgba(180,150,80,0.18)" }}
    />
  );
}

function StatBlock({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-0.5 px-5 py-2 min-w-[90px]">
      <div style={{ color }} className="flex items-center gap-1">
        {icon}
        <span className="text-sm font-bold font-mono">{value}</span>
      </div>
      <span className="text-[10px]" style={{ color: "#7a6840", letterSpacing: "0.05em" }}>
        {label.toUpperCase()}
      </span>
    </div>
  );
}
