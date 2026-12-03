# ADR-030: HeroUI v3 under Button, Input, Select and Dialog

- **Status:** Accepted (owner, 2026-12-03)
- **Supersedes:** the Radix Dialog part of ADR-022 only. The rest of ADR-022 (tokens, `Components/ui`, `/dev/ui`, Radix for menu, tabs, popover and tooltip) stands.
- **Satisfies:** DV-UX, NFR-A1…A4

## Decision

1. **HeroUI v3 sits under four components:** `Button`, `Input`, `Select` and `Dialog` in `resources/js/Components/ui`. Their public props and the ADR-022 catalogue stay as they were. `Dialog` opens HeroUI's Modal from a cloned trigger; the Radix Dialog is no longer used there. Sheet, ConceptViewer and `CloseButton` still use Radix.
2. **Exact pin 3.2.7** for `@heroui/react` and `@heroui/styles` (`--save-exact`). 3.2.8 is allowed from 2026-12-13, under the 3-week rule in `apps/portal/AGENTS.md`.
3. **Layers containment.** HeroUI's styles are loaded inside Tailwind's layers so they cannot override the portal's tokens or unlayered rules.
4. **Focus return fallback.** If the trigger has gone when a dialog closes, focus goes to `<main>` through `FocusFallback`, never `<body>`.
5. **Our 2 px outline.** An unlayered rule removes HeroUI's box-shadow ring and restores the UX §13 2 px accent outline, scoped to the four components' slots.
6. **Button keeps `aria-busy` and `aria-disabled`**, added back after React Aria drops them; a busy or disabled button stays focusable.

## Context and rationale

Owner-approved trial, merged to main at 047c6da. Details and gate results are in `../stories/heroui-adoption.md`.

## Consequences

- Upgrading HeroUI is a deliberate pin change, re-run through the unit, axe and visual gates.
- ADR-022 is not edited; read it together with this ADR.
