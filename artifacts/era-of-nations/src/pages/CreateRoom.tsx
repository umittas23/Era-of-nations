import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, CloudFog, FolderOpen, Sparkles, Trash2 } from "lucide-react";
import { countryDisplayName } from "@/lib/countryNamesTr";
import {
  createRoom,
  listSavedGames,
  deleteSavedGame,
  type SavedGameRow,
} from "@/lib/multiplayerApi";
import { useLanguage } from "@/lib/i18n";

export default function CreateRoom() {
  const [, navigate] = useLocation();
  const { t } = useLanguage();
  const [roomName, setRoomName] = useState(t.createRoom.roomNameDefault);
  const [playerName, setPlayerName] = useState(t.createRoom.playerNameDefault);
  const [password, setPassword] = useState("");
  const [fogOfWar, setFogOfWar] = useState(false);
  const [saves, setSaves] = useState<SavedGameRow[]>([]);
  const [selectedSaveId, setSelectedSaveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listSavedGames("multiplayer").then(setSaves).catch(() => setSaves([]));
  }, []);

  const selectedSave = saves.find((s) => s.id === selectedSaveId) ?? null;

  const handleDeleteSave = async (id: string) => {
    await deleteSavedGame(id);
    setSaves((prev) => prev.filter((s) => s.id !== id));
    if (selectedSaveId === id) setSelectedSaveId(null);
  };

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      const { room } = await createRoom({
        name: roomName,
        playerName,
        password: password || null,
        maxPlayers: 4,
        scenarioId: "modern-world",
        loadFromSave: selectedSave,
        fogOfWar,
      });
      navigate(`/coklu/lobi/${room.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.createRoom.createError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background flex flex-col items-center px-4 py-10 gap-6">
      <div className="w-full max-w-md flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/coklu")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-serif text-primary tracking-wide">{t.createRoom.title}</h1>
      </div>

      <div className="flex flex-col gap-4 w-full max-w-md">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="player-name">{t.createRoom.yourName}</Label>
          <Input id="player-name" value={playerName} onChange={(e) => setPlayerName(e.target.value)} data-testid="input-player-name" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="room-name">{t.createRoom.roomName}</Label>
          <Input id="room-name" value={roomName} onChange={(e) => setRoomName(e.target.value)} data-testid="input-room-name" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="room-password">{t.createRoom.passwordOptional}</Label>
          <Input
            id="room-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            data-testid="input-room-password"
          />
        </div>

        <div className="rounded-lg border border-border bg-card/60 px-4 py-3">
          <p className="text-xs font-serif uppercase tracking-widest text-primary mb-2">{t.createRoom.settings}</p>
          <div className="flex items-center gap-3">
            <CloudFog className="w-4 h-4 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-foreground">{t.createRoom.fogOfWar}</p>
              <p className="text-xs text-muted-foreground">{t.createRoom.fogOfWarDesc}</p>
            </div>
            <Switch
              checked={fogOfWar}
              onCheckedChange={setFogOfWar}
              disabled={selectedSaveId !== null}
              data-testid="switch-fog-of-war"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label>{t.createRoom.start}</Label>
          <button
            className={`flex items-center gap-3 rounded-md border px-3 py-2.5 text-left text-sm transition-colors
              ${selectedSaveId === null ? "border-primary bg-primary/10 text-foreground" : "border-border/60 text-muted-foreground hover:bg-border/30"}`}
            onClick={() => setSelectedSaveId(null)}
            data-testid="button-new-game-option"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            {t.createRoom.newGameOption}
          </button>

          {saves.length === 0 ? (
            <p className="text-xs text-muted-foreground px-1">{t.createRoom.noSaves}</p>
          ) : (
            saves.map((s) => (
              <div
                key={s.id}
                className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-sm transition-colors
                  ${selectedSaveId === s.id ? "border-primary bg-primary/10" : "border-border/60 hover:bg-border/30"}`}
              >
                <button
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  onClick={() => setSelectedSaveId(s.id)}
                  data-testid={`button-select-save-${s.id}`}
                >
                  <FolderOpen className="w-4 h-4 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block font-serif text-foreground truncate">{s.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {s.player_country_iso3 ? countryDisplayName(s.player_country_iso3, s.player_country_iso3) : "—"} ·{" "}
                      {new Date(s.created_at).toLocaleDateString(t.locale)}
                    </span>
                  </span>
                </button>
                <button
                  className="p-1 rounded hover:bg-destructive/20 text-destructive transition-colors"
                  onClick={() => handleDeleteSave(s.id)}
                  data-testid={`button-delete-save-${s.id}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Button size="lg" onClick={handleCreate} disabled={busy} data-testid="button-submit-create-room">
          {busy ? t.createRoom.creating : t.createRoom.create}
        </Button>
      </div>
    </div>
  );
}
