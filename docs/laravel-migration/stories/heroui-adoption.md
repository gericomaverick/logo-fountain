# Story: HeroUI adoption (Button, Input, Select, Dialog)

Status: review · Branch `workbench/heroui-adopt` (from trial head 01150a5)

## Story

The owner-approved HeroUI trial replaced the inner primitives of four portal components in
`apps/portal/resources/js/Components/ui/`: Button, Input, Select, Dialog. This story closes the trial's gaps.
It keeps every prop and AGENTS.md rule and changes no other component or page.

## What changed

- **Button** (`Button.tsx`). React Aria's `filterDOMProps` drops `aria-busy` and `aria-disabled`, and `isPending` renames the button, so the loading label was lost. The native `<button>` is now rendered through HeroUI/React Aria `render` with `aria-busy="true"` (loading) and `aria-disabled="true"` (loading or disabled) added back. The button stays focusable and `disabledReason` stays linked by `aria-describedby`. `onClick` still goes through React Aria press handling, so Enter and Space work.
- **Select** (`Select.tsx`). React Aria renders the trigger as a button named by its current value. The trigger is now `role="combobox"`, keeps `aria-expanded`/`aria-controls`, and is named by the Field's `<label for>` (React Aria's value `aria-labelledby` is dropped). Field's `aria-describedby`, `aria-invalid` and `aria-readonly` are added back on the native element. This is the select-only combobox pattern the old Radix trigger had.
- **Dialog** (`Dialog.tsx`). The description `<p>` gets an id and the dialog's `aria-describedby` points at it. `aria-busy` is set on the dialog section while busy. Focus returns to the trigger on Esc, on Close, on a backdrop click, and after a busy close.
- **Dialog trigger** (round 2). The trigger isn't a Radix Trigger: `Dialog.tsx` clones it with its own `onClick` (the trigger's own `onClick` still runs). The clone now gets back what Radix's Trigger added: `aria-haspopup="dialog"`, `aria-expanded`, and `aria-controls` pointing at the dialog's id while it's open.
- **Focus when the opener has gone** (round 2). React Aria returns focus to the opener only if it's still in the page; otherwise focus falls to `<body>`. A small `FocusFallback` inside the dialog moves focus to `<main>` in that case. If `<main>` has no tabindex, it gets `tabindex=-1`; the shells already set it. Sheet and ConceptViewer keep the Radix `isConnected` fallback in `useOverlayBehaviour`.
- **Focus** (`resources/css/app.css`, after the base layer). HeroUI's components layer sets `outline: none` and draws a box-shadow ring. An unlayered rule removes that ring and restores the §13 2 px accent outline with a 2 px offset. Since round 2 it applies only to the four components' slots (`button`, `input`, `select-trigger`, `list-box-item`, `modal-dialog`), no longer to every `[data-rac]`/`[data-slot]`, and it uses `transparent` instead of `#0000`.
- **Pins** (round 2). `@heroui/react` and `@heroui/styles` are pinned exactly (`--save-exact`) at **3.2.7**. 3.2.8 was published on 2026-11-22, which is 10 days ago on 2026-12-02, so it's under the 3-week rule (AGENTS.md §4). 3.2.7 was published on 2026-10-28 (35 days ago) and is the newest version over 3 weeks old. It pulls `tailwind-variants` 3.3.1 (published 2026-08-03) instead of 4.0.2. Every gate below ran on 3.2.7. 3.2.8 can be taken from 2026-12-13.
- **Select** (round 2). The `Key` type is declared locally (`string | number`) and no longer imported from `react-aria-components`, which only comes in through HeroUI.

## Specs

`tests/browser/ui-catalogue.spec.ts`:

- The overlay axe test no longer skips `aria-hidden-focus` for the select. That skip was a Radix workaround, and the HeroUI select passes without it.
- New test: "Button, Input, Select and Dialog each have no serious axe violations" (light and dark × desktop and phone projects). Axe runs scoped to `#buttons`, `#text`, `#selects`, the open listbox, the open dialog, and the busy dialog.
- The focus-trap test now also closes with the Close button and checks focus returns to the trigger.
- Round 2: the same test checks the trigger's `aria-haspopup="dialog"`, `aria-expanded` (false, then true, then false) and `aria-controls` (the dialog's id while it's open).
- Round 2, new: a backdrop click closes the dialog and focus returns to the trigger.
- Round 2, new: if the trigger is removed from the DOM while the dialog is open (as with Approve after approving), closing it puts focus on `<main>`, not `<body>`.

The other previously failing specs already used role, label and accessible name. They failed on real component gaps (above), not on Radix DOM, so their assertions are unchanged.

## Baselines re-shot (`--update-snapshots`, pinned image)

The change is the HeroUI listbox and the accent outline replacing HeroUI's ring:

- `ui-catalogue.spec.ts/select-{light,dark}-{desktop,phone}.png`
- `ui-media.spec.ts/property-editing-{light,dark}-{desktop,phone}.png`

No other baseline changed.

## Deviations

- The Select trigger's accessible name is its label, not its value; the value is its content. React Aria's default is the reverse. We kept the Radix-era contract the specs assert.
- `Dialog.tsx` opens HeroUI's Modal from a cloned trigger, not from a Radix Trigger. An earlier version of this story said otherwise, and that was wrong. Radix is still used by Sheet, ConceptViewer and `CloseButton`. ADR-022 still names Radix Dialog. It is accepted, so it is not edited here; a superseding ADR is the owner's call.

## Test evidence

Round 2 (HeroUI 3.2.7):
- `bin/ui-test`: 246 pass, 0 fail.
- `ui-catalogue.spec.ts` + `project-concepts.spec.ts` (own stack, port 18087): 148 passed, 0 failed.
- Full `bin/browser-test`: 509 passed, 1 failed, 18 skipped. The failure was `ui-catalogue.spec.ts:90` "every overlay has no serious axe violations (dark)" on phone: one `color-contrast` hit in the type-to-confirm dialog. That test passed in the touched-spec run, and again 16 out of 16 times with `--repeat-each=4` straight after. It looks like a timing flake, perhaps axe running during the dialog's fade-in, but the cause isn't confirmed.

Round 1 (HeroUI 3.2.8):
- `bin/ui-test`: 246 pass, 0 fail.
- `bin/browser-test` (full, own stack, port 18087): 506 passed, 0 failed, 18 skipped (an earlier full run had 8 baseline failures, since re-shot, and 3 phone axe timeouts under load).
- Axe timeouts: on this shared machine (load average 320–540), the phone runs of the long multi-state axe tests (`ui-shells` L7a, `ui-media` L7a) hit the 30 s test timeout at times. With one worker they pass: `ui-shells` phone L7a 6/6 with `--repeat-each=3`, 8–15 s each. Axe itself takes 0.4–2 s per page.

## Not run

- `bin/test` (no PHP touched).
- Visual review of the re-shot baselines (not opened by the builder).
- Screen-reader testing.
- Whether the removed-trigger spec fails without `FocusFallback`. It wasn't run that way; the React Aria source (`FocusScope.mjs`, which falls back only to an ancestor focus scope) suggests it would.
- The cause of the one phone axe `color-contrast` failure in the full run.

## Verify run (2026-12-03, branch `workbench/heroui-verify` from 047c6da)

- `bin/ui-test`: 254 of 254 unit tests, lint and typecheck pass.
- Targeted browser run (`project-brief-wizard`, `project-brief`, `project-overview`, `ui-catalogue`; desktop and phone): 148 of 148 pass.
- One full `bin/browser-test`: 523 pass, 18 skipped, **5 fail**: `ui-media.spec.ts:115` (axe, light and dark, desktop and phone; the phone dark one timed out at 30 s inside `AxeBuilder.analyze`) and `ui-catalogue.spec.ts:68` (dark desktop baseline test).
- **Those 5 have NOT been re-run**, so their cause is unknown (timeout under load, flake or real). The run stopped because disk fell below 5.5Gi; the re-runs wait for the owner's disk decision.
- No baselines were re-shot.
- Flake fix (phone dark type-to-confirm contrast): `settleAnimations` in `ui-catalogue.spec.ts` waits two frames before waiting for animations to end, and the "every overlay" axe test sets `reducedMotion: 'reduce'`. No assertion weakened. It did not recur in the 148-test run, which does not prove it is gone.
- ADR-030 records the decision (supersedes ADR-022's Radix Dialog part).

### Re-run of the 5 failures (2026-12-03, disk freed)

- `bin/browser-test ui-media ui-catalogue --workers=1` on a fresh stack (port 18087): **150 of 150 pass**, including `ui-media.spec.ts:115` (all four) and `ui-catalogue.spec.ts:68` (dark desktop).
- Cause: not a HeroUI break and no moved baseline. The 5 failed only in the parallel full run (the phone dark `ui-media` one timed out at 30 s inside `AxeBuilder.analyze`), which points to load on the shared machine. The cause was inferred from the pass at one worker; the failing traces were not opened.
- Nothing was changed, so no second full run, and no baselines were re-shot.
- Not run: a repeat of the full parallel run to confirm the 5 stay green under load.
