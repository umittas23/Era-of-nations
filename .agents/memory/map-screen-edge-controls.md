---
name: Map screen edge controls
description: Placement rule for persistent controls over full-screen map views.
---

Controls that must remain anchored to the viewport edge should use direct fixed screen positioning rather than relying only on utility-class placement inside map containers.

**Why:** Full-screen map layers and proxied preview containers can make container-relative positioning misleading; direct viewport anchoring keeps controls visibly at the requested edge.

**How to apply:** For persistent map-screen actions such as exit or leave, use `position: fixed` with explicit viewport offsets and a high z-index.