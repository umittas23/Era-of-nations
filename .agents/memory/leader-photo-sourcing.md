---
name: Bulk leader-photo sourcing
description: Lessons from sourcing real-person portrait photos in bulk (e.g. country leaders) via web image search.
---

Searching by name + title and auto-picking the first "clean" result (filtering only by bad keywords like "illustration"/"cartoon") has a high wrong-person or wrong-content rate — confirmed cases included a search for one head of state returning a different real person entirely, a state funeral crowd photo, and an interior room photo with no visible subject.

**Why:** these mistakes are silent — the file downloads fine and looks like a plausible portrait at a glance, so they only surface when a human (or the read-with-vision tool) actually looks at the image next to the intended name.

**How to apply:** for any "find a real photo of person X" task done at scale, download candidates, then use ReadFile (or a contact-sheet montage via ImageMagick `montage`) to visually inspect every single candidate against the known identity before writing it into the app. Never commit an unverified match just because the filename/alt-text matches. Wikimedia Commons "official portrait" files and government/embassy sites are consistently higher-hit-rate sources than generic news photo search.
