---
name: Multiplayer fog control
description: Host-authoritative in-game fog-of-war control and synchronization rule.
---

The multiplayer fog-of-war setting is controlled by the room host from the lobby's country-selection Settings tab, before the game starts. Non-host players can see the setting but cannot change it. The lobby update is server-authoritative and the selected value is copied into the initial GameState.

**Why:** The setting belongs with country selection, not room metadata entry or the in-game settings panel; all players need to see the choice before the host starts the match.

**How to apply:** Keep lobby changes behind server-side admin authorization, broadcast the updated room state to the lobby, and apply `room.fog_of_war` when creating or hydrating the initial game state.