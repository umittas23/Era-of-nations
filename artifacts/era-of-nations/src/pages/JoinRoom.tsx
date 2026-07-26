import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Lock, RefreshCw } from "lucide-react";
import { listOpenRooms, subscribeRoomList, joinRoom, type RoomSummary } from "@/lib/multiplayerApi";
import { useLanguage } from "@/lib/i18n";

export default function JoinRoom() {
  const [, navigate] = useLocation();
  const { t } = useLanguage();
  const [playerName, setPlayerName] = useState(t.joinRoom.playerNameDefault);
  const [search, setSearch] = useState("");
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = () => {
    setRefreshing(true);
    const started = Date.now();
    const minSpinMs = 500;
    listOpenRooms()
      .then(setRooms)
      .catch(() => {})
      .finally(() => {
        const elapsed = Date.now() - started;
        const wait = Math.max(0, minSpinMs - elapsed);
        setTimeout(() => setRefreshing(false), wait);
      });
  };

  useEffect(() => {
    refresh();
    const off = subscribeRoomList(refresh);
    return off;
  }, []);

  const filtered = useMemo(
    () => rooms.filter((r) => r.name.toLowerCase().includes(search.toLowerCase())),
    [rooms, search],
  );

  const handleJoin = async (room: RoomSummary) => {
    if (room.hasPassword && passwordFor !== room.id) {
      setPasswordFor(room.id);
      return;
    }
    setError(null);
    setJoining(room.id);
    try {
      await joinRoom(room.id, playerName, room.hasPassword ? passwordInput : null);
      navigate(`/coklu/lobi/${room.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.joinRoom.joinError);
    } finally {
      setJoining(null);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background flex flex-col items-center px-4 py-10 gap-6">
      <div className="w-full max-w-2xl flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/coklu")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-serif text-primary tracking-wide">{t.joinRoom.title}</h1>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          onClick={refresh}
          disabled={refreshing}
          data-testid="button-refresh-rooms"
        >
          <RefreshCw className={`w-5 h-5 ${refreshing ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="w-full max-w-2xl flex flex-col gap-1.5">
        <Label htmlFor="player-name">{t.joinRoom.yourName}</Label>
        <Input id="player-name" value={playerName} onChange={(e) => setPlayerName(e.target.value)} data-testid="input-player-name" />
      </div>

      <Input
        placeholder={t.joinRoom.searchRoom}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full max-w-2xl"
        data-testid="input-search-room"
      />

      {error && <p className="w-full max-w-2xl text-sm text-destructive">{error}</p>}

      <div className="w-full max-w-2xl flex flex-col gap-3">
        {filtered.length === 0 && (
          <p className="text-muted-foreground text-sm text-center py-8">{t.joinRoom.noRooms}</p>
        )}
        {filtered.map((room) => (
          <Card key={room.id} className="p-4 flex items-center justify-between border-border">
            <div>
              <p className="font-serif text-foreground flex items-center gap-2" data-testid={`text-room-${room.id}`}>
                {room.hasPassword && <Lock className="w-3.5 h-3.5" />}
                {room.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {room.playerCount}/{room.maxPlayers} {t.joinRoom.players}
              </p>
            </div>

            {passwordFor === room.id ? (
              <div className="flex items-center gap-2">
                <Input
                  type="password"
                  placeholder={t.joinRoom.password}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-32"
                  data-testid={`input-password-${room.id}`}
                />
                <Button onClick={() => handleJoin(room)} disabled={joining === room.id} data-testid={`button-confirm-join-${room.id}`}>
                  {t.joinRoom.join}
                </Button>
              </div>
            ) : (
              <Button onClick={() => handleJoin(room)} disabled={joining === room.id} data-testid={`button-join-${room.id}`}>
                {t.joinRoom.join}
              </Button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
