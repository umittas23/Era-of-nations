---
name: Occupation & Liberation System
description: How province conquest timers, battle overlays, and peace cleanup work; key bugs and their fixes.
---

## Timer mechanics
- Occupation: 4 ticks at normal speed (1/4 per tick). Initialised at **1/4** (not 0) so the bar is immediately visible.
- During active combat (both owner + foreign armies present) the timer advances at **half speed (1/8 per tick)** — previously it paused completely, causing the "bar fills then resets" symptom.
- Liberation: 3 ticks (1/3 per tick).
- Timer deleted only when: no armies present, occupying army eliminated, OR peace made between the two countries.

## Retreat escape fix
- `resolveSameProvinceBattles` now **skips** army pairs where either army has `order.type === "retreat"`. Retreating armies take the 15% fire penalty in `retreatArmy()` and should not be stopped mid-escape by auto-combat.

## AI wartime strategy
- AI now uses `moveArmy()` to **enter enemy provinces** (instead of the old `resolveArmyAttack()` which instantly teleported + captured). This fixes both the teleport visual bug and the "AI passive" bug.
- Interior armies move to the front every **2 ticks** (was 5).
- `minAttackMargin` lowered: normal = 0 (was 1), hard = -3, very_hard = -6.

## Peace cleanup (makePeace)
- After war ends, **all "attack" orders** targeting the former enemy are reset to "hold".
- Move/retreat orders whose destination is in former enemy territory are halted.
- All occupation and liberation timers between the two countries are cleared.

## Ghost battle icon fix (GameMap.tsx)
- `prevBattlePidsRef` key now includes the warring ISO3 pairs per province (not just province IDs), so when peace is made (same provinces, same armies, but no longer at war) the ⚔ icons clear immediately.

## Retreat animation fix (GameMap.tsx)
- Retreat orders are now included in the **command-driven wall-clock animation branch** (`t.army.order.type === "move" || t.army.order.type === "retreat"`), so retreating armies animate smoothly instead of snapping to each new province centroid.

**Why:** Without these fixes: (1) occupation bar visually "reset" every time the AI reinforced a contested province; (2) AI armies teleported across the map; (3) retreat button left armies stuck/invisible; (4) peace did not clean up battle icons or stop ongoing attacks.
