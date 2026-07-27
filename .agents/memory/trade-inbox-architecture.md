---
name: Unified trade inbox
description: Military equipment and oil proposals share one trade inbox in both game modes.
---

The player-facing trade surface is a single “Ticaret” inbox with separate Askeri and Petrol tabs. Military equipment is handled as a pending proposal, not an immediate marketplace/listing purchase: the recipient can accept, reject, or counter.

**Why:** The intended interaction is bilateral negotiation; a global listing flow made military offers bypass the same response loop as oil and made incoming offers harder to find.

**How to apply:** Keep both single-player and multiplayer military actions on the pending `TradeOffer` path, and derive the header’s red badge from pending offers addressed to the active country. In multiplayer, validate that only `offer.toIso3` can respond. AI sellers may create several offers, but rank them by surplus, war reserve, relations, treasury pressure, and buyer budget.