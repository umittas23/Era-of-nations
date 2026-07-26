---
name: Downloading images from Wikimedia Commons in bulk
description: Bulk fetches to upload.wikimedia.org get rate-limited from this sandbox even with delays; use non-Wikimedia sources instead.
---

Fetching multiple `upload.wikimedia.org` images in a row from the sandbox reliably returns 429/403, even with:
- Sequential (non-parallel) requests
- 2-6s delays between requests
- Realistic browser `User-Agent` / `Referer` headers

This isn't a per-request rate limit issue — it's persistent across many retries, likely a shared-IP block on Wikimedia's side.

**Why:** wasted several rounds retrying with backoff/UA tweaks before giving up on the approach.

**How to apply:** when sourcing real photos in bulk (e.g. leader/celebrity portraits), skip Wikimedia Commons as a source entirely and prefer other outlets (news outlets, Getty, government sites, Britannica, AP, etc.) that don't hard-block this environment. A single one-off Wikimedia fetch may still succeed; it's the bulk pattern that fails.
