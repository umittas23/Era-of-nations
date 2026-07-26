---
name: Alliance offer semantics
description: Alliance proposals are pending diplomacy actions and must not grant active alliance status before the recipient responds.
---

An alliance proposal and an active alliance are separate states. Sending a proposal must only create a pending offer; `alliancesWith` changes only after the receiving country explicitly accepts. In multiplayer, notifications are recipient-scoped because all clients receive the shared game state.

**Why:** Players reported that sending an alliance request immediately made the countries allies, which removed the recipient's meaningful accept/reject decision.

**How to apply:** Keep offer creation, AI deliberation, and human response as separate transitions. Any UI that displays or grants ally benefits should read active alliances only, not pending offers. Every human-to-human offer/response notification must carry its recipient country, and multiplayer clients must filter by their controlled country.