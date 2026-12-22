# UI components (Tailwind + shadcn-style on Base UI)

Hexoscape no longer uses MUI (moved off in December 2026; plan and progress in
the Project docs `claude/mui-exit-plan-2026-12-10.md` and
`claude/mui-exit-status-2026-12-10.md`). UI code uses:

- **Tailwind CSS v4** for styling (`src/styles/globals.css`).
- **Base UI** (`@base-ui/react`) for behavior and accessibility of interactive
  parts (dialogs, menus, selects, tooltips, tabs, toggles, sliders).
- **shadcn-style components** in `src/components/ui/`: source files we own and
  edit, not a package. Import them with the `@/` alias, for example
  `import { Button } from '@/components/ui/button'`.
- `cn()` from `@/lib/utils` to merge class names.

## Theme

All colors, the radius and the font come from CSS variables in
`src/styles/globals.css` (`--background`, `--primary`, `--border`, ...), exposed
to Tailwind as `bg-background`, `text-primary`, `border-border` and so on. Use
those names instead of raw colors so a new look is a change to one file. The
current values reproduce the MUI dark theme the app had.
Headings and body text use Inter through `--font-sans`.

Tailwind's preflight reset is on. `globals.css` adds the page defaults MUI's
CssBaseline used to set, and keeps `img` and `svg` inline (preflight makes them
blocks), because icons sit inside text and buttons across the app.

## What to use

| Need | Component |
| --- | --- |
| Button / icon button | `Button` (variants `default`, `outline`, `ghost`, `plain`, `destructive*`, `warning*`, `info*`), `IconButton` |
| Dialog | `Dialog`, `DialogContent` (`size`, `fullWidth`, `fullScreen`), `DialogHeader`, `DialogTitle`, `DialogBody` (`dividers`), `DialogFooter` |
| Tooltip | `SimpleTooltip` (wraps one element), or the `Tooltip*` parts |
| Touch help | `TouchHelp` adds a touch-only `?` popover beside a setting row |
| Dropdown | `SelectField` (labelled), or the `Select*` parts |
| Menu / right-click menu | `Menu`, `MenuTrigger`, `MenuContent` (`anchor`, `anchorAtPoint`), `MenuItem`, `MenuSeparator` |
| Text input | `TextField` (labelled), `Input`, `Textarea`, `Label` |
| Checkbox / switch / radio | `Checkbox`, `Switch`, `Radio` (native inputs) with `ControlLabel` |
| Pressed-button group | `ToggleGroup`, `ToggleGroupItem`, `Toggle` |
| Tabs | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` |
| Slider | `Slider` |
| Text with suggestions | `AutocompleteField` |
| Joined buttons | `ButtonGroup` |
| Other | `Alert`, `Spinner`, `Card`, `CardContent`, `Separator`, `Badge`, `Collapse`, `Table*` |

## Rules

- Keep roles and accessible names stable: the browser tests find controls by
  role and name (`button`, `dialog`, `tab`, `checkbox`, `combobox`, `option`,
  `menu`, `tooltip`). Switches stay native checkboxes for that reason.
- Every icon-only button needs an `aria-label`.
- Don't rely on hover: tooltips don't exist on touch screens. Use a 44 px
  minimum touch target for anything used on phones.
- Use `TouchHelp` for explanations that otherwise exist only in a hover
  tooltip. It is hidden on desktop and shares one open popover across all
  instances; put it beside, never inside, a setting label.
- Community (VC) content is easy to find: wherever it is hidden because the
  setting is off, let people turn it on right there.
- Show full terrain set names, never abbreviations such as "AoA".
- Don't add MUI back: `src/__tests__/mui-imports-ratchet.test.ts` fails if any
  file imports `@mui/*`.
- A component used inside `SimpleTooltip` must forward its ref (React 18).
- Base UI hides the rest of the page from assistive tech while a Select, Menu
  or typeable combobox is open; keep popups closed when they have nothing to
  show.
- The shadcn CLI (`npx shadcn add ...`) can add more components later; adapt
  them to our tokens and keep them in `src/components/ui/`.
