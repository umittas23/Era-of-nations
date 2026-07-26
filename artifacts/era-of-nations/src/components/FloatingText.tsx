/**
 * Optimization 2 (continued): FloatingTextPool
 *
 * A pool-backed floating-text system for battle notifications and event messages.
 * Instead of mounting/unmounting DOM nodes for every notification (causing GC
 * pressure and layout thrash), we maintain a fixed set of pre-allocated elements
 * and toggle their visibility — deactivate, never destroy.
 *
 * Architecture:
 *   - POOL_SIZE elements are always mounted but hidden (opacity:0 / pointerEvents:none)
 *   - On `show()`: acquire a slot, set its text + position, trigger CSS animation
 *   - On animation end: the slot auto-releases itself back to "idle"
 *
 * Usage:
 *   const { show } = useFloatingTextPool();
 *   show("Istanbul Ele Geçirildi!", x, y);
 */

import { useCallback, useEffect, useRef, useState } from "react";

const POOL_SIZE = 12;           // max simultaneous notifications
const DISPLAY_MS = 2400;        // total animation duration
const FLOAT_PX   = 42;          // how far up the text floats

interface Slot {
  id: number;
  active: boolean;
  text: string;
  x: number;
  y: number;
  key: number;              // increments to force CSS animation restart
  color: string;
}

function makeSlot(id: number): Slot {
  return { id, active: false, text: "", x: 0, y: 0, key: 0, color: "#f0e060" };
}

/** Hook: returns a `show(text, x, y, color?)` function to display a floating notification. */
export function useFloatingTextPool() {
  const [slots, setSlots] = useState<Slot[]>(() =>
    Array.from({ length: POOL_SIZE }, (_, i) => makeSlot(i)),
  );

  // Round-robin pointer — avoids searching the array on every show()
  const nextSlotRef = useRef(0);

  const show = useCallback((
    text: string,
    x: number,
    y: number,
    color = "#f0e060",
  ) => {
    setSlots((prev) => {
      const updated = [...prev];
      // Try round-robin first, fall back to scanning for an idle slot
      let idx = nextSlotRef.current % POOL_SIZE;
      if (updated[idx]!.active) {
        idx = updated.findIndex((s) => !s.active);
        if (idx === -1) idx = nextSlotRef.current % POOL_SIZE; // evict oldest
      }
      nextSlotRef.current = (idx + 1) % POOL_SIZE;
      updated[idx] = { ...updated[idx]!, active: true, text, x, y, color, key: updated[idx]!.key + 1 };
      return updated;
    });
  }, []);

  // Auto-release after DISPLAY_MS
  const releaseSlot = useCallback((id: number) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, active: false } : s)),
    );
  }, []);

  return { slots, show, releaseSlot };
}

// ── Rendered pool component ────────────────────────────────────────────────────

interface FloatingTextPoolProps {
  slots: Slot[];
  onDone: (id: number) => void;
}

export function FloatingTextPool({ slots, onDone }: FloatingTextPoolProps) {
  return (
    <>
      {slots.map((slot) => (
        <FloatingTextNode key={slot.id} slot={slot} onDone={onDone} />
      ))}
    </>
  );
}

// Each node is ALWAYS mounted (pool pattern) — just invisible when inactive.
function FloatingTextNode({ slot, onDone }: { slot: Slot; onDone: (id: number) => void }) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!slot.active) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => onDone(slot.id), DISPLAY_MS);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [slot.active, slot.key, slot.id, onDone]);

  return (
    <div
      style={{
        position: "fixed",
        left: slot.x,
        top: slot.y,
        transform: "translateX(-50%)",
        pointerEvents: "none",
        userSelect: "none",
        zIndex: 300,
        opacity: slot.active ? 1 : 0,
        // Transition only when active; instant-reset when inactive
        ...(slot.active ? {
          animation: `floatingTextRise ${DISPLAY_MS}ms ease-out forwards`,
        } : {
          transition: "none",
        }),
        color: slot.color,
        fontSize: 13,
        fontFamily: "'Courier New', Courier, monospace",
        fontWeight: "bold",
        textShadow: "0 1px 4px rgba(0,0,0,0.9), 0 0 8px rgba(0,0,0,0.7)",
        whiteSpace: "nowrap",
      }}
    >
      {slot.active ? slot.text : ""}
    </div>
  );
}

// Inject keyframes once into the document
const STYLE_ID = "floating-text-pool-keyframes";
if (typeof document !== "undefined" && !document.getElementById(STYLE_ID)) {
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes floatingTextRise {
      0%   { opacity: 0; transform: translateX(-50%) translateY(0px);           }
      15%  { opacity: 1; transform: translateX(-50%) translateY(-${FLOAT_PX * 0.3}px); }
      70%  { opacity: 1; transform: translateX(-50%) translateY(-${FLOAT_PX}px);      }
      100% { opacity: 0; transform: translateX(-50%) translateY(-${FLOAT_PX * 1.3}px); }
    }
  `;
  document.head.appendChild(style);
}
