# Sandboxes are declared as content

The guided Sandboxes were TypeScript arrays. Each one built its Board in a closure, listed its
Nodes and Links, and gave every objective a condition closure. Adding a scenario meant editing one
of six theme files and the hand-kept id list. Nothing checked that a Node named a real Component,
that a Link joined Nodes on the Board, or that an Incident existed until the scenario ran. The
title screen and the wiki read a second list, `sandbox-summary.ts`, from a script outside CI.

A Sandbox is now a `(sandbox …)` form in `content/sandbox/*.qm`, one file per theme, and qmc writes
`generated/sandboxes.ts`. The form names the theme, Era, Users, Research, Nodes, Links, mix, and
each objective's goal, hold, Incident, and condition. `(sandbox-themes …)` orders the themes the
title screen groups them by. `(sandbox-research …)` names a list of Research that several scenarios
share. The Simulation still builds the Game and the condition functions, now from that data.

Considered options:

- Keep the arrays and add tests over their values. Rejected: a test cannot point at the line that
  broke a rule, and every new scenario repeats the same checks.
- Let a Sandbox name a TypeScript function for its Board or its condition. Rejected: the content
  would stop being data, and qmc could not check what it does not understand.
- Move only the Board into content and keep the conditions in TypeScript. Rejected: the conditions
  are the part of a scenario most likely to name an Incident or a Component, so they are the part
  that benefits most from the checks.

## Consequences

- A new Sandbox is one form in the file for its theme. Its Board, objectives, and forced Incidents
  sit together, and qmc checks every reference when the content compiles.
- A condition is a fixed vocabulary, such as `(serve :apdex 90%)` or `(back-within :seconds 40)`.
  A new kind adds a variant to `SandboxCondition` and a builder in `sandbox-kit.ts`, not a new
  scenario file.
- A Node is a labeled record, and a forced Incident and every condition argument are labeled too,
  so no nested form depends on the order of its values.
- A `:link` is a path, not one edge. `(users -> lb -> server1 server2 -> database storage)` draws
  every call across an arrow, so a fan-out reads as one line instead of one line per edge.
- An inline `:mix` is a scenario's own shares and replaces the Era mix, so it may name fewer kinds
  than a catalog mix. A named mix is a catalog `(mix …)` and keeps the exact 100% check.
- `GUIDED_SUMMARY` is derived from the Sandboxes at runtime, so the script and its checked-in
  output are gone.
- `SANDBOX_IDS` follows the theme order, not the old hand-kept order. The title screen already
  groups by theme, so the next unpassed Sandbox now follows the same groups a player sees.
