/**
 * Decoupling: simulation ticks vs. visual animation.
 *
 * Previously this component owned an `armyTickMarker` React state counter that
 * incremented every time army positions changed (5–10 Hz in multiplayer). That
 * caused a full re-render of this component AND its parent (MultiplayerGame) on
 * every increment — re-running dozens of useMemo hooks even though nothing
 * visible in the React tree had changed; only the canvas needed the new timestamp.
 *
 * New approach: `lastTickAtRef` is a plain React ref written directly by
 * MultiplayerGame whenever a tick fires (no setState, no re-render).
 * GameMapTickDriver now only re-renders when its non-ref props actually change
 * (paused, ownership, armies, etc.). GameMap's own drawDynamic rAF loop reads
 * the ref on every frame — it always has the freshest value without any React
 * involvement.
 */
import { memo } from "react";
import { GameMap, type GameMapProps } from "./GameMap";
import type { ArmyState } from "@workspace/game-engine";

interface GameMapTickDriverProps extends Omit<GameMapProps, "lastTickAt" | "liberationTimers"> {
  /** Liberation timers passed from singlePlayerStore/multiplayer state */
  liberationTimers?: Record<string, { byCountry: string; progress: number }>;
  /** Simulation is paused — freezes tick-progress extrapolation. */
  paused: boolean;
  /** In-flight missile animations — passed through to GameMap. */
  missileFlightsRef?: React.RefObject<Array<{ id: string; fromProvinceId: string; toProvinceId: string; startMs: number; durationMs: number; type: string }>>;
  /** Nuclear wasteland provinces — passed through to GameMap. */
  wastelands?: Record<string, { ticksRemaining: number }>;
  /**
   * Direct ref to the wall-clock time (performance.now()) of the last army tick.
   * Written by MultiplayerGame without setState so updates carry zero re-render
   * cost. GameMap reads it from both the prop value (initial snapshot) and the
   * live ref (every rAF frame) via drawSnapshotRef.lastTickAtRef.
   */
  lastTickAtRef: React.RefObject<number>;
  /**
   * Width of one tick window in milliseconds.
   * At speed 1 → typically 1000 ms; at speed 5 → 200 ms. Defaults to 1000.
   */
  tickDurationMs?: number;
  /**
   * Live ref to the mutable armies map — bypasses React for army stepProgress
   * reads in drawDynamic so tokens glide without startTransition latency.
   */
  armiesRef?: React.RefObject<Record<string, ArmyState> | null>;
  /**
   * Wall-clock time of the most recent network packet arrival. Written
   * synchronously in the message handler so the entity-interpolation buffer
   * gets the true arrival timestamp, not the (potentially delayed) React-commit time.
   */
  deltaTimestampRef?: React.RefObject<number>;
  /**
   * Command-driven departure tracking for client-side army animation.
   * Set when ARMY_MOVE_COMMAND is received; cleared when army stops moving.
   * drawDynamic uses elapsed wall-clock time to compute stepProgress locally.
   */
  clientArmyDeparturesRef?: React.RefObject<Map<string, { stepStartWallTime: number; stepDurationMs: number }>>;
}

export const GameMapTickDriver = memo(function GameMapTickDriver({
  paused,
  lastTickAtRef,
  tickDurationMs = 1000,
  deltaTimestampRef,
  clientArmyDeparturesRef,
  ...mapProps
}: GameMapTickDriverProps) {
  // Pass the ref itself (for live rAF reads) AND its current value (for the
  // drawSnapshotRef initial value). No render-time mutation needed — the ref is
  // always fresh without causing any re-render.
  return (
    <GameMap
      {...mapProps}
      paused={paused}
      lastTickAt={lastTickAtRef.current}
      lastTickAtRef={lastTickAtRef}
      deltaTimestampRef={deltaTimestampRef}
      clientArmyDeparturesRef={clientArmyDeparturesRef}
      tickDurationMs={tickDurationMs}
    />
  );
});
