/**
 * Optimization 3: Game Engine Web Worker
 *
 * Moves the synchronous tickState() computation off the main thread.
 * The main thread serialises the game state (structured clone via postMessage),
 * the worker ticks it, and posts the mutated state back. The main thread is
 * never blocked — it stays free for rendering at 60 fps even during heavy AI turns.
 *
 * Protocol:
 *   → { type: "tick", state: GameState, dayAdvance: number }
 *   ← { type: "tick_result", state: GameState, dayAdvance: number }
 */

import { tickState, type GameState } from "@workspace/game-engine";

// Re-export to trigger Vite bundling of the entire game-engine into this worker.
// All province data, military definitions, and pathfinding are co-located here.

self.onmessage = (e: MessageEvent<{ type: string; state: GameState; dayAdvance: number }>) => {
  const { type, state, dayAdvance } = e.data;

  if (type === "tick") {
    // `state` is a structured clone — mutations are safe and do NOT affect the main thread.
    tickState(state);
    // Post the mutated copy back. Another structured clone is created here,
    // giving the main thread a fresh immutable snapshot.
    self.postMessage({ type: "tick_result", state, dayAdvance });
    return;
  }
};
