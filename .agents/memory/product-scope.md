---
name: FixSyria product scope
description: User-approved product boundaries and deployment precautions.
---

FixSyria (أصلح سوريا) is for crowdsourced infrastructure defects in Syrian cities and university campuses, with complete Arabic/RTL and English/LTR support.

**Why:** The user's original product brief explicitly centers the Syrian context and permits a simple admin toggle.

**How to apply:** Keep demo management clearly labeled as non-secure. Do not represent it as protected municipal access without implementing server-enforced roles.

The publicly accessible CARTO basemap endpoint returned visible API-key-required watermark tiles during initial implementation despite HTTP 200 responses.

**Why:** Successful tile HTTP responses did not mean usable geographic imagery.

**How to apply:** Visually inspect any replacement tile provider, not just its HTTP status; preserve a working no-key map unless explicitly setting up a provider account.
