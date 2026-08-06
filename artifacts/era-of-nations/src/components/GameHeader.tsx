import { useRef, useState, useEffect, type ReactNode } from "react";
import { Pause, Play, Coins, Users, Droplet, TrendingUp, TrendingDown, ShoppingCart, Sword, Anchor } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GamePanel, type GamePanelSaveSlot, type GamePanelHandle, type PlayersConfig } from "@/components/GamePanel";
import { ChatPanel, type ChatMessage } from "@/components/ChatPanel";
import { NotificationPanel, type GameNotification } from "@/components/NotificationPanel";
import { CountryFlag } from "@/components/CountryFlag";
import { resolveCountryName } from "@/lib/countryNamesTr";
import type { SaveSlot } from "@/lib/singlePlayerStore";
import type { CountryStats } from "@/lib/countryStats";
import type { CountryOverride } from "@workspace/game-engine";
import { useLanguage } from "@/lib/i18n";

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  return Math.round(n).toLocaleString();
}

interface GameHeaderProps {
  countryIso3: string;
  /**
   * Pre-formatted date string ("1 Ocak 2026"). Required unless `clockNode` is
   * provided, in which case it is ignored and `clockNode` is rendered instead.
   */
  dateStr?: string;
  dowStr?: string;
  /**
   * When supplied, rendered in place of `dateStr`/`dowStr` in the centre of the
   * header. Pass a self-contained component with its own animation clock (e.g.
   * <SmoothGameDate>) so the parent page does not need to hold 60fps state just
   * to update the date display.
   */
  clockNode?: ReactNode;
  stats: CountryStats;
  paused: boolean;
  speed: number;
  onTogglePaused: () => void;
  onSetSpeed: (speed: number) => void;
  onExit: () => void;
  exitLabel: string;
  canSave?: boolean;
  onSave?: (overwriteId?: string) => void;
  onLoadSlot?: (slot: SaveSlot) => void;
  onDeleteSlot?: (id: string) => void;
  loadSaveList?: () => GamePanelSaveSlot[] | Promise<GamePanelSaveSlot[]>;
  playerColor?: string | null;
  onPlayerColorChange?: (color: string) => void;
  /** Multiplayer only */
  chat?: { messages: ChatMessage[]; myPlayerId: string; onSend: (text: string) => void };
  /** Multiplayer only — player management config for the in-game panel */
  playersConfig?: PlayersConfig;
  /** Whether the current player may pause/resume and change game speed.
   *  Singleplayer is always true; multiplayer restricts this to the room host. */
  canControlSpeed?: boolean;
  /** Player-chosen rename/flag override for this country, if any. */
  countryOverride?: CountryOverride;
  onRenameCountry?: (name: string) => void;
  onChangeFlag?: (flagId: string | null) => void;
  fogOfWar?: boolean;
  onFogOfWarChange?: (enabled: boolean) => void;
  fogOfWarChangeDisabled?: boolean;
  /** Opens the military market modal */
  onOpenMarket?: () => void;
  /** Number of unread trade offers for the red inbox dot. */
  pendingTradeOffers?: number;
  /** Opens the military inventory modal */
  onOpenMilitary?: () => void;
  /** Opens the naval management panel */
  onOpenNaval?: () => void;
  /** Game event notifications (war declarations, alliance offers, etc.) */
  notifications?: GameNotification[];
  /** All country overrides for notification display (flag/name) */
  allCountryOverrides?: Record<string, { name?: string; flagId?: string | null }>;
  /** Called when player accepts an alliance offer from a notification */
  onAcceptAlliance?: (notifId: string, fromIso3: string) => void;
  /** Called when player rejects an alliance offer from a notification */
  onRejectAlliance?: (notifId: string, fromIso3: string) => void;
  /** Called when player accepts an ally's call to war */
  onAcceptAllyCall?: (notifId: string, allyIso3: string, enemyIso3: string) => void;
  /** Called when player rejects an ally's call to war */
  onRejectAllyCall?: (notifId: string, allyIso3: string) => void;
  /** Called when player accepts a border pass request from another player */
  onAcceptBorderPass?: (notifId: string, fromIso3: string) => void;
  /** Called when player rejects a border pass request from another player */
  onRejectBorderPass?: (notifId: string, fromIso3: string) => void;
  /** Called when player accepts an incoming foreign factory proposal */
  onAcceptForeignFactory?: (notifId: string, proposalId: string) => void;
  /** Called when player rejects an incoming foreign factory proposal */
  onRejectForeignFactory?: (notifId: string, proposalId: string) => void;
  /** Called when player accepts an AI military trade offer from a notification */
  onAcceptMilitaryOffer?: (notifId: string, offerId: string) => void;
  /** Called when player rejects an AI military trade offer from a notification */
  onRejectMilitaryOffer?: (notifId: string, offerId: string) => void;
  /** Called to open the military market modal from a notification */
  onOpenMilitaryMarket?: () => void;
  /** Called to mark notifications as read */
  onMarkNotificationsRead?: (ids: string[]) => void;
  /** Economy breakdown shown in the treasury popover */
  ecoDetails?: {
    agriIncome: number;
    tradeIncome: number;
    totalIncome: number;
    armyExp: number;
    mgmtExp: number;
    totalExp: number;
    dailyBal: number;
  };
}

export function GameHeader({
  countryIso3, dateStr, dowStr, clockNode, stats, paused, speed,
  onTogglePaused, onSetSpeed, onExit, exitLabel,
  canSave, onSave, onLoadSlot, onDeleteSlot, loadSaveList,
  playerColor, onPlayerColorChange, chat, playersConfig, canControlSpeed = true,
  countryOverride, onRenameCountry, onChangeFlag, ecoDetails, onOpenMarket, pendingTradeOffers = 0, onOpenMilitary, onOpenNaval,
  fogOfWar, onFogOfWarChange, fogOfWarChangeDisabled,
  notifications, allCountryOverrides, onAcceptAlliance, onRejectAlliance, onAcceptAllyCall, onRejectAllyCall, onAcceptBorderPass, onRejectBorderPass, onAcceptForeignFactory, onRejectForeignFactory, onAcceptMilitaryOffer, onRejectMilitaryOffer, onOpenMilitaryMarket, onMarkNotificationsRead,
}: GameHeaderProps) {
  const { t } = useLanguage();
  const [ecoOpen, setEcoOpen] = useState(false);
  const countryName = resolveCountryName(
    countryIso3,
    countryOverride ? { [countryIso3]: countryOverride } : {},
  );
  const panelRef = useRef<GamePanelHandle>(null);

  return (
    <header className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-card/80 backdrop-blur-sm shrink-0 gap-2">
      {/* Left: country identity + stats */}
      <div className="flex items-center gap-2 min-w-0">
        <CountryFlag iso3={countryIso3} flagId={countryOverride?.flagId} width={28} height={20} />
        <span className="font-serif text-sm text-primary font-bold truncate hidden sm:block" data-testid="text-player-country">
          {countryName}
        </span>
        <div className="hidden md:flex items-center gap-3 border-l border-border/50 pl-3">
          {ecoDetails ? (
            <Popover open={ecoOpen} onOpenChange={setEcoOpen}>
              <PopoverTrigger asChild>
                <button className="flex items-center gap-1 hover:opacity-80 transition-opacity cursor-pointer" title="Ekonomi detayları">
                  <Coins className="w-3 h-3 text-amber-400" />
                  <div>
                    <p className="text-[11px] font-mono font-bold text-foreground leading-tight">{fmt(stats.treasury)}</p>
                    <p className="text-[8px] text-muted-foreground leading-tight">{t.header.treasury}</p>
                  </div>
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-3" side="bottom" align="start">
                <EcoPopover ecoDetails={ecoDetails} treasury={stats.treasury} />
              </PopoverContent>
            </Popover>
          ) : (
            <HeaderStat icon={<Coins className="w-3 h-3 text-amber-400" />} value={fmt(stats.treasury)} label={t.header.treasury} />
          )}
          <div className="w-px h-5 bg-border/50" />
          <HeaderStat icon={<span className="text-[10px]">⚔</span>} value={fmt(stats.totalArmy)} label={t.header.army} />
          <div className="w-px h-5 bg-border/50" />
          <HeaderStat icon={<Droplet className="w-3 h-3 text-slate-400" />} value={fmt(stats.oil)} label={t.header.oil} />
          {onOpenMilitary && (
            <>
              <div className="w-px h-5 bg-border/50" />
              <button
                onClick={onOpenMilitary}
                className="flex items-center gap-1 hover:opacity-80 transition-opacity cursor-pointer"
                title="Askeri Envanter"
              >
                <Sword className="w-3 h-3 text-emerald-400" />
                <div>
                  <p className="text-[11px] font-mono font-bold text-foreground leading-tight">Askeri</p>
                  <p className="text-[8px] text-muted-foreground leading-tight">envanter</p>
                </div>
              </button>
            </>
          )}
          {onOpenMarket && (
            <>
              <div className="w-px h-5 bg-border/50" />
              <button
                onClick={onOpenMarket}
                className="relative flex items-center gap-1 hover:opacity-80 transition-opacity cursor-pointer"
                title="Ticaret"
              >
                <ShoppingCart className="w-3 h-3 text-amber-400" />
                <div>
                  <p className="text-[11px] font-mono font-bold text-foreground leading-tight">Ticaret</p>
                  <p className="text-[8px] text-muted-foreground leading-tight">teklifler</p>
                </div>
                {pendingTradeOffers > 0 && (
                  <span
                    aria-label={`${pendingTradeOffers} yeni teklif`}
                    className="absolute -right-1 -top-1 min-w-[11px] h-[11px] rounded-full bg-red-500 border border-red-200/70 text-[7px] leading-[10px] text-white text-center font-bold shadow-[0_0_8px_rgba(239,68,68,0.8)]"
                  >
                    {pendingTradeOffers > 9 ? "9+" : pendingTradeOffers}
                  </span>
                )}
              </button>
            </>
          )}
          {onOpenNaval && (
            <>
              <div className="w-px h-5 bg-border/50" />
              <button
                onClick={onOpenNaval}
                className="flex items-center gap-1 hover:opacity-80 transition-opacity cursor-pointer"
                title="Donanma Yönetimi"
              >
                <Anchor className="w-3 h-3 text-sky-400" />
                <div>
                  <p className="text-[11px] font-mono font-bold text-foreground leading-tight">Gemi</p>
                  <p className="text-[8px] text-muted-foreground leading-tight">donanma</p>
                </div>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Right: speed controls + date + shortcut bar + hamburger panel */}
      <div className="flex items-center gap-1">
        {/* Pause / speed */}
        <Button
          variant="secondary"
          size="icon"
          className="h-7 w-7 disabled:opacity-40 disabled:cursor-not-allowed"
          onClick={onTogglePaused}
          disabled={!canControlSpeed}
          title={canControlSpeed ? undefined : t.header.pauseHostOnly}
          data-testid="button-pause"
        >
          {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
        </Button>
        {[1, 2, 3, 4, 5].map((s) => (
          <Button
            key={s}
            variant={speed === s ? "default" : "secondary"}
            size="sm"
            className="h-7 w-7 text-xs p-0 disabled:opacity-40 disabled:cursor-not-allowed"
            onClick={() => onSetSpeed(s)}
            disabled={!canControlSpeed}
            title={canControlSpeed ? undefined : t.header.speedHostOnly}
            data-testid={`button-speed-${s}`}
          >
            <span className="tracking-tight whitespace-nowrap font-mono">{s}x</span>
          </Button>
        ))}

        {/* Date — next to speed controls */}
        <div className="border-l border-border/50 pl-2 ml-1 text-center">
          {clockNode ?? (
            <>
              <p className="font-serif text-xs text-primary/90 tabular-nums leading-tight" data-testid="text-game-date">{dateStr}</p>
              {dowStr && <p className="text-[9px] text-muted-foreground leading-tight">{dowStr}</p>}
            </>
          )}
        </div>

        {chat && <ChatPanel messages={chat.messages} onSend={chat.onSend} myPlayerId={chat.myPlayerId} />}

        {/* Full slide-in menu panel — stays exactly where it was */}
        <GamePanel
          ref={panelRef}
          canSave={canSave}
          onSave={onSave}
          onLoadSlot={onLoadSlot}
          onDeleteSlot={onDeleteSlot}
          loadSaveList={loadSaveList}
          onExit={onExit}
          exitLabel={exitLabel}
          playerColor={playerColor}
          onPlayerColorChange={onPlayerColorChange}
          playersConfig={playersConfig}
          countryIso3={countryIso3}
          countryName={countryName}
          countryNameOverride={countryOverride?.name}
          countryFlagId={countryOverride?.flagId}
          onRenameCountry={onRenameCountry}
          onChangeFlag={onChangeFlag}
          fogOfWar={fogOfWar}
          onFogOfWarChange={onFogOfWarChange}
          fogOfWarChangeDisabled={fogOfWarChangeDisabled}
        />

        {/* Inbox — outside the black panel, fixed below the header over the map */}
        {notifications !== undefined && (
          <NotificationPanel
            notifications={notifications}
            countryOverrides={allCountryOverrides}
            onAcceptAlliance={onAcceptAlliance}
            onRejectAlliance={onRejectAlliance}
            onAcceptAllyCall={onAcceptAllyCall}
            onRejectAllyCall={onRejectAllyCall}
            onAcceptBorderPass={onAcceptBorderPass}
            onRejectBorderPass={onRejectBorderPass}
            onAcceptForeignFactory={onAcceptForeignFactory}
            onRejectForeignFactory={onRejectForeignFactory}
            onAcceptMilitaryOffer={onAcceptMilitaryOffer}
            onRejectMilitaryOffer={onRejectMilitaryOffer}
            onOpenMilitaryMarket={onOpenMilitaryMarket}
            onMarkRead={onMarkNotificationsRead}
          />
        )}
      </div>
    </header>
  );
}

function HeaderStat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex items-center gap-1">
      {icon}
      <div>
        <p className="text-[11px] font-mono font-bold text-foreground leading-tight">{value}</p>
        <p className="text-[8px] text-muted-foreground leading-tight">{label}</p>
      </div>
    </div>
  );
}

function EcoPopover({ ecoDetails, treasury }: {
  ecoDetails: NonNullable<GameHeaderProps["ecoDetails"]>;
  treasury: number;
}) {
  const fmtFull = (n: number) => Math.round(n).toLocaleString();
  return (
    <div className="flex flex-col gap-3">
      {/* Treasury */}
      <div className="rounded-md bg-amber-950/40 border border-amber-800/40 px-3 py-2 flex items-center gap-2">
        <Coins className="w-4 h-4 text-amber-400 shrink-0" />
        <div>
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider">Hazine</p>
          <p className="text-sm font-mono font-bold text-amber-300">{fmtFull(treasury)} Altın</p>
        </div>
      </div>

      {/* Gelirler */}
      <div>
        <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold mb-1.5 flex items-center gap-1">
          <TrendingUp className="w-3 h-3 text-emerald-400" /> Gelirler
        </p>
        <div className="flex flex-col gap-1 pl-1">
          <div className="flex justify-between text-xs">
            <span className="text-foreground/80">Tarım</span>
            <span className="font-mono text-emerald-400">+{fmtFull(ecoDetails.agriIncome)}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-foreground/80">Ticaret</span>
            <span className="font-mono text-emerald-400">+{fmtFull(ecoDetails.tradeIncome)}</span>
          </div>
          <div className="border-t border-border/30 pt-1 mt-0.5 flex justify-between text-xs">
            <span className="text-foreground/80">Toplam</span>
            <span className="font-mono text-emerald-400">+{fmtFull(ecoDetails.totalIncome)}</span>
          </div>
        </div>
      </div>

      {/* Giderler */}
      <div>
        <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold mb-1.5 flex items-center gap-1">
          <TrendingDown className="w-3 h-3 text-red-400" /> Giderler
        </p>
        <div className="flex flex-col gap-1 pl-1">
          <div className="flex justify-between text-xs">
            <span className="text-foreground/80">Ordu</span>
            <span className="font-mono text-red-400">-{fmtFull(ecoDetails.armyExp)}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-foreground/80">Yönetim</span>
            <span className="font-mono text-red-400">-{fmtFull(ecoDetails.mgmtExp)}</span>
          </div>
          <div className="border-t border-border/30 pt-1 mt-0.5 flex justify-between text-xs">
            <span className="text-foreground/80">Toplam</span>
            <span className="font-mono text-red-400">-{fmtFull(ecoDetails.totalExp)}</span>
          </div>
        </div>
      </div>

      {/* Denge */}
      <div className={`rounded-md border px-3 py-1.5 flex justify-between text-xs
        ${ecoDetails.dailyBal >= 0 ? "bg-emerald-950/30 border-emerald-800/40" : "bg-red-950/30 border-red-800/40"}`}>
        <span className="text-muted-foreground">Günlük Denge</span>
        <span className={`font-mono font-bold ${ecoDetails.dailyBal >= 0 ? "text-emerald-300" : "text-red-300"}`}>
          {ecoDetails.dailyBal >= 0 ? "+" : ""}{fmtFull(ecoDetails.dailyBal)}
        </span>
      </div>
    </div>
  );
}
