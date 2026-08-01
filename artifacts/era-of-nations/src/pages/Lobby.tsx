import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ArrowLeft, Check, CloudFog, Crown, Settings, Users, Shield, Ban, ArrowRightLeft } from "lucide-react";
import { GameMap } from "@/components/GameMap";
import { CountryInfoPanel } from "@/components/CountryInfoPanel";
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
  const [showPlayers, setShowPlayers] = useState(false);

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

      <div className="grid md:grid-cols-[1fr_300px] gap-4 flex-1">
        <div className="relative rounded-lg overflow-hidden border border-border min-h-[50vh]">
          <GameMap
            className="w-full h-full"
            highlightCountryIso3={me?.country_iso3 ?? null}
            onProvinceClick={handleSelectCountry}
            countrySelectMode
          />
          {/* Multiplayer controls live over the map, matching the single-player
              country-selection settings control. */}
          <div className="absolute left-3 top-3 z-20 flex flex-col items-start gap-2">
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
            <Button
              variant={showPlayers ? "default" : "secondary"}
              size="sm"
              className="flex items-center gap-2 shadow-lg"
              onClick={() => setShowPlayers((v) => !v)}
              data-testid="button-players-panel"
            >
              <Users className="w-4 h-4" />
              {t.lobby.players}
              <span className="ml-1 rounded-full bg-primary/20 text-primary text-xs px-1.5 py-0.5 font-mono">
                {players.length}
              </span>
            </Button>
            {showPlayers && (
              <div className="w-[min(90vw,24rem)] max-h-[min(70vh,38rem)] overflow-y-auto shadow-xl">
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
              </div>
            )}
          </div>
          <CountryInfoPanel countryIso3={previewCountryIso3} />
        </div>

        <div className="flex flex-col gap-3">
          {error && <p className="text-sm text-destructive">{error}</p>}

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
