# Phase 4 handoff · Mobile build controls

Phase 4 is the remaining phase of the four-phase UI redesign. On a phone narrower than 600 CSS pixels, a map maker should be able to pick a piece and size, collapse the picker, then rotate, change level, undo, or redo with the map still in view.

The starting app has a desktop build dock, canvas Resize / Shift tools, a camera pill, and a mobile Settings sheet. The mobile build controls currently occupy a scrollable area beneath the canvas. Use the approved [collapsed mockup](mockups/mobile.png), [expanded mockup](mockups/mobile-expanded.png), and [dark expanded mockup](mockups/mobile-dark-expanded.png) for layout and spacing. Use the app’s current 3D, 2D/SVG, and Print behavior for the controls available in each view.

## Delegation order

| Ticket | Owner | Depends on | Deliverable |
| --- | --- | --- | --- |
| 4A | Test infrastructure | Phase 3 | One helper that exposes the picker at any viewport width |
| 4B | Editor layout | 4A | A piece sheet that works by tap and keyboard |
| 4C | Build controls | 4A and the placement contract below | A quick-action row ready to mount above the sheet |
| 4D | Touch and integration | 4B, 4C | Sheet swipes, integrated controls, and device checks |

Merge 4A first. Owners of 4B and 4C can then work in parallel. The layout owner owns the mount point in `HomePage.tsx` and the spacing between the canvas and sheet. The controls owner delivers the row component and its action bindings. Each merge should leave the app usable.

### 4A · Add the helper before moving controls

Extend [e2e/build-tools.ts](../e2e/build-tools.ts) with `openBuildPicker(page)`. Return the existing Build dock region when its piece selector is visible. Once the mobile sheet exists, expand it through its named handle when needed, wait for the selector, and return the same region. Calling the helper twice should leave the picker open.

Migrate tests that open the piece selector to the helper while the Phase 3 dock is still in place. Keep `buildDock(page)` for assertions about the collapsed state. Preserve accessible names such as “Pen Mode” and “Viewing level”. Acceptance is a passing picker flow against the current app before 4B lands.

### 4B · Ship the tap-operated sheet

Start in [BuildDock.tsx](../src/controls/BuildDock.tsx), [HomePage.tsx](../src/layout/HomePage.tsx), and [index.css](../src/layout/index.css). Reuse the existing selector, size controls, and objective-marker form so inventory limits and draft values carry through.

- Start collapsed on phones. Show the current tool or active piece and size in the slim bar. Use a labelled handle button with an expanded state and a visible focus indicator.
- Expand upward to browse terrain and sizes. Let users finish choosing a size or editing a marker before collapsing. The handle must work by tap, Enter, and Space. Return focus to it when closing from inside the sheet.
- Give long lists an internal scroll area and allow for the bottom safe-area inset. Keep part of the map visible in both sheet states.
- Give mobile Settings ownership of the bottom area while it is open. Closing Settings should restore the build sheet and its selection. Keep Print dedicated to preview and preserve level access in 2D/SVG.

**Acceptance.** At 390 px, choose a terrain and size, collapse, then place twice without reopening the picker. Reopen it and verify the selection. Repeat with an objective-marker draft. At 600 px and above, retain the existing layout behavior.

### 4C · Add the thumb actions

Deliver one row containing Undo, Redo, Rotate Piece, Level Down, and Level Up. The layout contract is that the row sits immediately above the mobile sheet and moves with its upper edge. Aim for at least 44 × 44 CSS pixels per button. Show an accessible name for each icon and make unavailable actions visibly disabled.

Reuse the existing [undo/redo commands](../src/controls/UndoRedoButtonGroup.tsx), [rotation rules](../src/controls/getPossibleRotationsForPenMode.ts), and [level behavior](../src/controls/ViewingLevelInput.tsx). Check [the hotkey handlers](../src/controls/useApplyHotkeys.tsx) for selection-aware rotation. Use the same commands for taps and keyboard actions so valid rotations, half levels, and undo history agree. Provide one reachable copy of each action in the active layout.

**Acceptance.** On a phone, rotate the active pen, place a piece, undo, then redo. Verify the restored piece has the chosen orientation. With a piece selected, compare the quick rotate action with keyboard rotation. Check both level limits and a fixture containing a half level. In preview modes, expose only actions supported by that view.

### 4D · Integrate touch and verify the handoff

Bind swipe handling to the sheet surface. A practical starting point is the handle and collapsed summary. Allow vertical scrolling inside the expanded picker. A gesture belongs to the surface where it started, even if the finger crosses the sheet edge. Handle pointer cancellation and multi-touch so a pinch or interrupted drag cannot toggle the sheet accidentally.

Check the layout with the camera pill, Resize / Shift open, and Settings open. Keep buttons reachable in portrait and landscape, and keep the off-map notice readable. Confirm that a drawer or Settings interaction cannot place a piece on the canvas behind it.

**Release checks**

| Scenario | Pass condition |
| --- | --- |
| Tap and swipe on the sheet | Both can expand and collapse it. A scroll through pieces preserves the current sheet state. |
| Drag or pinch starting on the map | The camera responds and the sheet stays put, including when a finger ends over the handle. |
| 390 px, 599 px, 600 px, and desktop | The phone controls switch at the specified breakpoint. The map, Settings, and active build controls remain reachable. |
| Light and dark themes | Active piece, focus, disabled actions, and notices remain legible. |
| Real phone | Complete pick → size → collapse → place → rotate → level → undo/redo using touch. Record device, browser, and any interaction emulation missed. |

Add Playwright coverage for the sheet state, quick actions, and gesture ownership. Run the affected dock, placement, viewing-level, Settings, and Resize / Shift tests, then the production build. Record which device checks were completed in the handoff.

## Boundary with the next editor project

Bird’s-eye editing is a separate v1.1 workstream. Phase 4 uses today’s editing and camera rules. Exact-level placement, moving a selected piece between levels, flat-tile meshes, and the combined SVG/PDF Print view belong in the bird’s-eye plan. Keeping that boundary lets the mobile controls ship against the working editor.
