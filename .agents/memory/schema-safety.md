---
name: Non-destructive schema changes
description: Avoid destructive schema-push prompts on populated demo reports.
---

Treat schema-push prompts offering to truncate populated report tables as a stop condition, never as approval to discard sample or user data.

**Why:** Drizzle requested truncation when adding a nullable unique submission key to an existing reports table, even though existing rows did not need values. The additive change could instead be applied using a unique index without deleting any rows.

**How to apply:** Prefer explicitly additive migrations or indexes and inspect ambiguous prompts. Do not use force/truncate to make a schema push succeed on existing report data.
