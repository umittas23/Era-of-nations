---
name: Multiplayer fog control
description: Host-authoritative in-game fog-of-war control and synchronization rule.
---

The multiplayer fog-of-war setting is controlled by the room host from the in-game settings panel. Non-host players can see the setting but cannot change it. The host change must be sent as a validated channel request, written to the authoritative GameState, and included in the fast delta path so every client updates map visibility immediately.

**Why:** Room creation already persisted the initial setting, but without a runtime control and shared update path players could not enable or change fog after the game started.

**How to apply:** Keep fog changes behind the same host authorization used for pause and speed. Preserve the setting in both full-state syncs and deltas; do not make it client-local.