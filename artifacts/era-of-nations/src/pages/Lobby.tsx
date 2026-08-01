import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, CloudFog, Crown, Settings, Users, Shield, Ban, ArrowRightLeft } from "lucide-react";
import { GameMap } from "@/components/GameMap";
import { CountryInfoPanel } from "@/components/CountryInfoPanel";
import { countryDisplayName } from "@/lib/countryNamesTr";
import { getLocalPlayerId } from "@/lib/socketClient";
import {
  fetchRoom,
  subscribeRoom,
  subscribeBanned,
  selectCountry,
  setReady,
  startGame,
  leaveRoom,
  transferAdmin,
  kickPlayer,
  banPlayer,
  promoteIfNoAdmin,
  heartbeat,
  type RoomRow,
  type RoomPlayerRow,
  type BannedEntry,
} from "@/lib/multiplayerApi";
import { useLanguage } from "@/lib/i18n";

interface Notification {
  id: number;
  message: string;
  kind: "leave" | "ban" | "transfer";
}

let notifSeq = 0;

export default function Lobby() {
  const [, navigate] = useLocation();
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId!;
  const playerId = getLocalPlayerId();
  const { t } = useLanguage();

  const [room, setRoom] = useState<RoomRow | null>(null);
  const [players, setPlayers] = useState<RoomPlayerRow[]>([]);
  const [banned, setBanned] = useState<Record<string, BannedEntry>>({});
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [previewCountryIso3, setPreviewCountryIso3] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showSideMenu, setShowSideMenu] = useState(false);

  const prevPlayersRef = useRef<RoomPlayerRow[]>([]);
  const bannedRef = useRef<Record<string, BannedEntry>>({});

  const pushNotif = (message: string, kind: Notification["kind"]) => {
    const id = ++notifSeq;
    setNotifications((prev) => [...prev.slice(-9), { id, message, kind }]);
  };

  useEffect(() => {
    let cancelled = false;
    fetchRoom(roomId).then((data) => {
      if (cancelled || !data) return;
      setRoom(data.room);
      setPlayers(data.players);
      prevPlayersRef.current = data.players;
    });

    const offRoom = subscribeRoom(roomId, setRoom, (newPlayers) => {
      if (cancelled) return;

      const stillInRoom = newPlayers.some((p) => p.player_id === playerId);
      if (!stillInRoom) {
        sessionStorage.setItem("eon-exit-reason", "kicked");
        window.location.replace(import.meta.env.BASE_URL);
        return;
      }

      const prev = prevPlayersRef.current;
      const newIds = new Set(newPlayers.map((p) => p.player_id));

      for (const p of prev) {
        if (!newIds.has(p.player_id) && p.player_id !== playerId) {
          if (bannedRef.current[p.player_id]) {
            pushNotif(`${p.name} ${t.lobby.playerBanned}`, "ban");
          } else {
            pushNotif(`${p.name} ${t.lobby.playerLeft}`, "leave");
          }
        }
      }

      prevPlayersRef.current = newPlayers;
      setPlayers(newPlayers);
      promoteIfNoAdmin(roomId, newPlayers, playerId).catch(() => {});
    });

    const offBanned = subscribeBanned(roomId, (newBanned) => {
      if (newBanned[playerId]) {
        sessionStorage.setItem("eon-exit-reason", "banned");
        window.location.replace(import.meta.env.BASE_URL);
        return;
      }
      bannedRef.current = newBanned;
      setBanned(newBanned);
    });

    heartbeat(roomId, playerId).catch(() => {});
    const heartbeatInterval = setInterval(() => {
      heartbeat(roomId, playerId).catch(() => {});
    }, 15000);

    return () => {
      cancelled = true;
      offRoom();
      offBanned();
      clearInterval(heartbeatInterval);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, playerId]);

  useEffect(() => {
    if (room?.status === "playing") navigate(`/coklu/oyun/${roomId}`);
  }, [room?.status, roomId, navigate]);

  const me = useMemo(() => players.find((p) => p.player_id === playerId), [players, playerId]);
  const takenCountries = useMemo(
    () => new Set(players.filter((p) => p.country_iso3).map((p) => p.country_iso3 as string)),
    [players],
  );

  const isAdmin = !!me?.is_admin;
  const isOriginalHost = room?.host_player_id === playerId;
  const currentAdmin = players.find((p) => p.is_admin);

  const handleBack = async () => {
    await leaveRoom(roomId, playerId);
    navigate("/coklu");
  };

  const handleSelectCountry = async (_provinceId: string, countryIso3: string) => {
    setPreviewCountryIso3(countryIso3);
    if (takenCountries.has(countryIso3) && me?.country_iso3 !== countryIso3) return;
    await selectCountry(roomId, playerId, countryIso3);
  };

  const handleStart = async () => {
    setStarting(true);
    setError(null);
    try {
      await startGame(room!, players);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.lobby.startError);
      setStarting(false);
    }
  };

  const handleTransferAdmin = async (targetPlayer: RoomPlayerRow) => {
    if (!currentAdmin) return;
    await transferAdmin(roomId, currentAdmin.player_id, targetPlayer.player_id);
    pushNotif(t.lobby.transferAdmin(targetPlayer.name), "transfer");
  };

  const handleReclaimAdmin = async () => {
    if (!currentAdmin) return;
    await transferAdmin(roomId, currentAdmin.player_id, playerId);
    pushNotif(t.lobby.reclaimedAdmin, "transfer");
  };

  const handleKick = async (target: RoomPlayerRow) => {
    await kickPlayer(roomId, target.player_id);
  };

  const handleBan = async (target: RoomPlayerRow) => {
    await banPlayer(roomId, target.player_id, target.name, playerId);
  };

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <p>{t.lobby.loading}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-background flex flex-col px-4 py-6 gap-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={handleBack} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-serif text-primary tracking-wide" data-testid="text-room-name">
          {room.name}
        </h1>
        {room.game_state && (
          <span className="text-xs text-muted-foreground ml-1">{t.lobby.continued}</span>
        )}
      </div>

      <div className="flex-1">
        <div className="relative rounded-lg overflow-hidden border border-border min-h-[65vh]">
          <GameMap
            className="w-full h-full"
            highlightCountryIso3={me?.country_iso3 ?? null}
            onProvinceClick={handleSelectCountry}
            countrySelectMode
          />
          <div className="absolute left-3 top-3 z-20">
            <Popover open={showSettings} onOpenChange={setShowSettings}>
              <PopoverTrigger asChild>
                <Button
                  variant={showSettings ? "default" : "secondary"}
                  size="sm"
                  className="flex items-center gap-2 shadow-lg"
                  data-testid="button-lobby-settings"
                >
                  <Settings className="w-4 h-4" />
                  {t.countrySelect.settings}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                side="bottom"
                align="start"
                className="w-[min(90vw,30rem)] p-4"
              >
                <div className="flex flex-col gap-4">
                  <p className="text-xs font-serif uppercase tracking-widest text-primary">
                    {t.countrySelect.settings}
                  </p>
                  <div className="flex items-center gap-3">
                    <CloudFog className="w-4 h-4 text-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground">{t.createRoom.fogOfWar}</p>
                      <p className="text-xs text-muted-foreground">{t.createRoom.fogOfWarDesc}</p>
                    </div>
                    <Switch checked={room.fog_of_war} disabled aria-label={t.createRoom.fogOfWar} />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* The tab stays visible on the right edge so the whole multiplayer
              control surface can be opened without covering the map permanently. */}
          <button
            type="button"
            onClick={() => setShowSideMenu((open) => !open)}
            className="absolute right-0 top-1/2 z-30 flex h-16 w-10 -translate-y-1/2 items-center justify-center rounded-l-md border border-r-0 border-border bg-card/95 text-primary shadow-xl backdrop-blur transition-colors hover:bg-accent focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label={showSideMenu ? t.lobby.closeMenu : t.lobby.openMenu}
            data-testid="button-lobby-side-menu"
          >
            {showSideMenu ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>

          {showSideMenu && (
            <aside
              className="absolute inset-y-0 right-0 z-20 flex w-[min(92vw,25rem)] flex-col gap-3 overflow-y-auto border-l border-border bg-background/95 p-3 pt-4 shadow-2xl backdrop-blur-md"
              aria-label={t.lobby.openMenu}
              data-testid="lobby-side-menu"
            >
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  <p className="text-sm font-semibold text-primary">{t.lobby.players} ({players.length})</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSideMenu(false)}
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label={t.lobby.closeMenu}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <div className="flex flex-col gap-2">
                <Button
                  variant={me?.ready ? "default" : "secondary"}
                  disabled={!me?.country_iso3}
                  onClick={() => setReady(roomId, playerId, !me?.ready)}
                  data-testid="button-ready"
                >
                  {me?.ready ? t.lobby.ready : t.lobby.notReady}
                </Button>

                {isAdmin && (
                  <Button onClick={handleStart} disabled={starting} data-testid="button-start-game">
                    {starting ? t.lobby.starting : t.lobby.start}
                  </Button>
                )}
              </div>

              <Card className="flex flex-col gap-2 border-border p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t.lobby.selectedCountries}
                </p>
                {players.some((p) => p.country_iso3) ? (
                  <div className="flex flex-col gap-1.5">
                    {players.filter((p) => p.country_iso3).map((p) => (
                      <div
                        key={`selected-country-${p.id}`}
                        className="flex items-center justify-between rounded-md bg-card/70 px-2.5 py-2 text-sm"
                        data-testid={`selected-country-${p.id}`}
                      >
                        <span className="min-w-0 truncate text-foreground">
                          {countryDisplayName(p.country_iso3!, p.country_iso3!)}
                        </span>
                        <span className="ml-2 shrink-0 text-xs text-muted-foreground">{p.name}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t.countrySelect.selectFromMap}</p>
                )}
              </Card>

              <PlayersPanel
                players={players}
                banned={banned}
                notifications={notifications}
                playerId={playerId}
                hostPlayerId={room.host_player_id}
                isAdmin={isAdmin}
                isOriginalHost={isOriginalHost}
                onTransfer={handleTransferAdmin}
                onReclaimAdmin={handleReclaimAdmin}
                onKick={handleKick}
                onBan={handleBan}
              />
            </aside>
          )}

          <CountryInfoPanel countryIso3={previewCountryIso3} />
        </div>
      </div>
    </div>
  );
}

interface PlayersPanelProps {
  players: RoomPlayerRow[];
  banned: Record<string, BannedEntry>;
  notifications: Notification[];
  playerId: string;
  hostPlayerId: string;
  isAdmin: boolean;
  isOriginalHost: boolean;
  onTransfer: (target: RoomPlayerRow) => void;
  onReclaimAdmin: () => void;
  onKick: (target: RoomPlayerRow) => void;
  onBan: (target: RoomPlayerRow) => void;
}

function PlayersPanel({
  players,
  notifications,
  playerId,
  hostPlayerId,
  isAdmin,
  isOriginalHost,
  onTransfer,
  onReclaimAdmin,
  onKick,
  onBan,
}: PlayersPanelProps) {
  const { t } = useLanguage();
  const currentAdmin = players.find((p) => p.is_admin);

  return (
    <Card className="p-4 flex flex-col gap-3 border-border">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t.lobby.players} ({players.length})
      </p>

      <div className="flex flex-col gap-2">
        {players.map((p) => {
          const isSelf = p.player_id === playerId;
          const isHost = p.player_id === hostPlayerId;
          const canManage = isAdmin && !isSelf;
          const canTransfer = canManage && !p.is_admin;
          const canKickBan = canManage && !p.is_admin;

          return (
            <div
              key={p.id}
              className="flex flex-col gap-1.5 rounded-md border border-border/50 bg-card/50 px-3 py-2"
              data-testid={`row-player-${p.id}`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm text-foreground">
                  {p.is_admin && <Crown className="w-3.5 h-3.5 text-primary shrink-0" />}
                  {isHost && !p.is_admin && (
                    <Shield className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-label="Oda sahibi" />
                  )}
                  <span className="font-medium">{p.name}</span>
                  {isSelf && <span className="text-xs text-muted-foreground">{t.panel.me}</span>}
                </span>
                {p.ready && <Check className="w-3.5 h-3.5 text-green-500 shrink-0" />}
              </div>

              {(canTransfer || canKickBan) && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {canTransfer && (
                    <button
                      onClick={() => onTransfer(p)}
                      className="flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                      data-testid={`button-transfer-${p.id}`}
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      {t.panel.transferAdmin}
                    </button>
                  )}
                  {canKickBan && (
                    <>
                      <button
                        onClick={() => onKick(p)}
                        className="flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 transition-colors"
                        data-testid={`button-kick-${p.id}`}
                      >
                        {t.panel.kick}
                      </button>
                      <button
                        onClick={() => onBan(p)}
                        className="flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
                        data-testid={`button-ban-${p.id}`}
                      >
                        <Ban className="w-3 h-3" />
                        {t.panel.ban}
                      </button>
                    </>
                  )}
                </div>
              )}

              {isOriginalHost && !isAdmin && isSelf && currentAdmin && (
                <button
                  onClick={onReclaimAdmin}
                  className="flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors w-fit"
                  data-testid="button-reclaim-admin"
                >
                  <Crown className="w-3 h-3" />
                  {t.panel.reclaimAdmin}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {notifications.length > 0 && (
        <div className="mt-1 flex flex-col gap-1 border-t border-border/40 pt-2">
          <p className="text-xs text-muted-foreground/70 uppercase tracking-wider">—</p>
          {notifications.slice().reverse().map((n) => (
            <p
              key={n.id}
              className={`text-xs ${
                n.kind === "ban"
                  ? "text-destructive"
                  : n.kind === "transfer"
                  ? "text-primary"
                  : "text-muted-foreground"
              }`}
            >
              {n.message}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
