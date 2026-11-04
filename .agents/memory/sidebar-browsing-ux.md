---
name: Sidebar browsing UX
description: Rationale for keeping automatic sidebar compaction predictable and reversible.
---

The sidebar may gain browsing space, but hovering alone must not move pointer targets. Keep search available and make restoring the filters explicit and easy.

**Why:** The user requested more issue-list space while browsing and specifically asked that this not become annoying. Hover-driven expansion can move the issue under the pointer before a click; automatic changes can also disrupt keyboard focus.

**How to apply:** When revising compact-mode behavior, distinguish deliberate browsing from background updates and layout changes. Preserve filter selections and respect reduced-motion settings.
