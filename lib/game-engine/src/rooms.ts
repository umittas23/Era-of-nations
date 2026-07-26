export interface ScenarioInfo {
  id: string;
  name: string;
  description: string;
}

export const SCENARIOS: ScenarioInfo[] = [
  {
    id: "modern-world",
    name: "Modern Dünya",
    description: "Günümüz sınırlarıyla gerçek dünya haritası.",
  },
];

export interface RoomPlayer {
  id: string;
  name: string;
  countryIso3: string | null;
  ready: boolean;
  isAdmin: boolean;
  connected: boolean;
}

export interface RoomSummary {
  id: string;
  name: string;
  scenarioId: string;
  hasPassword: boolean;
  maxPlayers: number;
  playerCount: number;
  status: "lobby" | "playing";
}
