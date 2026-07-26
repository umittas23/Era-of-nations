import { useEffect, useRef, useState } from "react";

/**
 * Real-time clock driven by requestAnimationFrame, throttled to `fps`.
 *
 * The game simulation itself only advances once per second (see
 * singlePlayerStore.ts / MultiplayerGame.tsx tick loops) — that is by design,
 * it keeps the engine simple and deterministic. But rendering army movement
 * and the calendar date as a single jump once per second reads as choppy.
 * This clock gives components a smoothly-advancing "now" so they can
 * interpolate the *visual* position/date between two discrete engine ticks,
 * without touching the underlying simulation rate.
 */
export function useAnimationClock(active: boolean, fps = 30): number {
  const [now, setNow] = useState(() => Date.now());
  const rafRef = useRef<number | null>(null);
  const lastCommitRef = useRef(0);
  const frameBudget = 1000 / fps;

  useEffect(() => {
    if (!active) return;
    const loop = () => {
      const t = Date.now();
      if (t - lastCommitRef.current >= frameBudget) {
        lastCommitRef.current = t;
        setNow(t);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [active, frameBudget]);

  return now;
}

/**
 * Fraction (0..1) of the current tick interval that has elapsed since the
 * last engine tick landed. Used to interpolate values that change by a fixed
 * amount per tick (army movement progress, calendar day offset) smoothly in
 * between ticks instead of snapping once per second.
 */
export function tickProgress(renderNow: number, lastTickAt: number, tickIntervalMs: number): number {
  if (tickIntervalMs <= 0) return 0;
  return Math.min(1, Math.max(0, (renderNow - lastTickAt) / tickIntervalMs));
}
