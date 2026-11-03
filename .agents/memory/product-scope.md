---
name: FixSyria product scope
description: User-approved product boundaries and deployment precautions.
---

FixSyria (أصلح سوريا) is for crowdsourced infrastructure defects in Syrian cities and university campuses, with complete Arabic/RTL and English/LTR support.

**Why:** The user's original product brief explicitly centers the Syrian context and permits a simple admin toggle.

**How to apply:** Keep demo management clearly labeled as non-secure. Do not represent it as protected municipal access without implementing server-enforced roles.

The user explicitly asked, “please always save everything,” after a resolved → in-progress → resolved transition incorrectly demanded another photo upload.

**Why:** Reversing a workflow status must not lose prior work or require the presenter to recreate saved evidence.

**How to apply:** Preserve report data and repair proof across status changes; automatically persist edits and retain recoverable drafts when saving fails.

Demo incident images must be generated entirely with AI from text prompts and should depict recognizable Syrian places and landmarks, especially Homs's Old Clock. Do not use real photographs or real-photo references.

**Why:** The user changed the image direction on November 3, 2026: use AI-generated images of real places, not real photographs.

**How to apply:** Describe each landmark accurately in the generation prompt, visibly label generated scenes as demo imagery (not incident evidence), and keep location labels consistent with the actual place depicted.

The publicly accessible CARTO basemap endpoint returned visible API-key-required watermark tiles during initial implementation despite HTTP 200 responses.

**Why:** Successful tile HTTP responses did not mean usable geographic imagery.

**How to apply:** Visually inspect any replacement tile provider, not just its HTTP status; preserve a working no-key map unless explicitly setting up a provider account.
