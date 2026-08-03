---
name: Movement visual segment synchronization
description: How canvas army tokens and route arrows stay aligned when authoritative ticks consume multiple provinces
---

## The rule

Treat the live army ref as authoritative for the current province and remaining order path, but preserve a short visual replay route when one authoritative update consumes multiple land provinces. The token and dashed route must use the same replay segments and then return to the live remaining path.

**Why:** Fast units can complete several path steps in one engine update. React state and network snapshots may then show the route before the crossing while the live army is already at the later province, making the token appear to ignore its arrow.

**How to apply:** Keep the previous live province/path per army, detect multi-province crossings, replay only skipped land segments with a departure timer, append the live order's remaining path for the arrow, and clear the replay buffer when the order ends or the army reaches the current live segment.