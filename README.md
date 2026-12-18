# MD3 Material Theme for VSCode

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub repo](https://img.shields.io/badge/GitHub-sandlada%2Fvscode--material--theme-blue?logo=github)](https://github.com/sandlada/vscode-material-theme)
[![VSCode: ^1.80.0](https://img.shields.io/badge/VSCode-%5E1.80.0-007ACC?logo=visualstudiocode)](https://code.visualstudio.com/)

[Material Design 3](https://m3.material.io/) (Material You) color themes
for [VSCode](https://code.visualstudio.com/).

> Status: the full default-contrast matrix ships in `themes/`
> (291 files: 9 variants x 12 HCT hues, Monochrome hue `0` only, x
> light/dark/dark-oled). Picker names are `MD3:{Variant} {hue}
> {Light|Dark|Dark OLED}`. Marketplace publishing is not done yet;
> expect colors and file layout to stay frozen, but packaging to change
> before the first stable release.

Repository: <https://github.com/sandlada/vscode-material-theme>

Issues: <https://github.com/sandlada/vscode-material-theme/issues>

## Screenshots

Source files live in `docs/` (per repo convention). Images below use
absolute GitHub URLs so they render on the Marketplace.

![MD3:Content 150 Light](https://raw.githubusercontent.com/sandlada/vscode-material-theme/main/docs/modern-content-150-light.png)
![MD3:Content 150 Dark OLED](https://raw.githubusercontent.com/sandlada/vscode-material-theme/main/docs/modern-content-150-dark-oled.png)

![MD3:Expressive 180 Light](https://raw.githubusercontent.com/sandlada/vscode-material-theme/main/docs/modern-expressive-180-light.png)
![MD3:FruitSalad 90 Light](https://raw.githubusercontent.com/sandlada/vscode-material-theme/main/docs/modern-fruitsalad-90-light.png)

![MD3:Monochrome Dark](https://raw.githubusercontent.com/sandlada/vscode-material-theme/main/docs/modern-monochrome-dark.png)

## Features

- 291 built-in static themes and optional custom theme generation.
- 9 MD3 variants: `Monochrome`, `Neutral`, `TonalSpot`
  (`tonal-spot`), `Vibrant`, `Expressive`, `Fidelity`, `Content`,
  `Rainbow`, `FruitSalad` (`fruit-salad`).
- 3 appearances per combo: `light` (`uiTheme: vs`), `dark`
  (`uiTheme: vs-dark`), `dark-oled` (`uiTheme: vs-dark`, pitch-black
  editor surface).
- Partial workbench coverage (190 color IDs), 26 TextMate rules, and
  semantic tokens with `semanticHighlighting: true`. Unlisted IDs fall
  back to VSCode defaults at runtime.
- Git diff + problem colors come from fixed MD3 tonal palettes
  (green/blue/red/purple/amber/gray), so "added" stays green in every
  variant instead of following the theme hue; the scrollbar slider stays
  translucent so overview-ruler marks show through.
- Fail-closed generation: schema drift, unknown roles, contrast
  violations (text 4.5, muted 3.0; reduced text 3.0 by design), semantic
  palette tones, and opaque scrollbar sliders abort instead of shipping
  an unreadable theme.

Ported from
[`@sandlada/opencode-material-theme`](https://github.com/sandlada/opencode-material-theme)
(static MD3 themes for the OpenCode TUI). That project ships one
dual-appearance JSON per theme; VSCode needs split files instead, so
each combo ships exactly three files:

`md3-{variant}-{hue}-{light|dark|dark-oled}[-high|-reduced]-color-theme.json`

There is NO `light-oled`: `mcu-helper` resolves OLED only against the
dark scheme, so a light OLED file would be hex-identical to plain
light and is never emitted. The dark OLED file is pitch-black on the
editor surface (`background` + `surface` -> `#000000`, every other
role unchanged). Picker names are `MD3:{Variant} {hue}
{Light|Dark|Dark OLED}` (the `:` lives only in the display name â€”
file stems stay colon-free for Windows/git).

Every file follows the
[Color Theme guide](https://code.visualstudio.com/api/extension-guides/color-theme)
shape (`$schema: vscode://schemas/color-theme`, `colors` +
`tokenColors` + `semanticTokenColors` with `semanticHighlighting: true`).
All colors are resolved from MD3 dynamic-color roles
(`@sandlada/mcu-helper` + `@material/material-color-utilities`,
`specVersion: '2025'`, `platform: 'phone'`); no hand-picked hex. Git
diff and problem semantics are the exception by design: they resolve
from fixed MD3 tonal palettes at frozen tones
(`src/vscode-semantic-palettes.js`), so they are identical across all
291 themes.

## Theme matrix

| Variant | Slugs | Hues | Appearances |
|---|---|---|---|
| Monochrome | `monochrome` | `0` only | light, dark, dark-oled |
| Neutral | `neutral` | `0-330` step `30` | light, dark, dark-oled |
| TonalSpot | `tonal-spot` | `0-330` step `30` | light, dark, dark-oled |
| Vibrant | `vibrant` | `0-330` step `30` | light, dark, dark-oled |
| Expressive | `expressive` | `0-330` step `30` | light, dark, dark-oled |
| Fidelity | `fidelity` | `0-330` step `30` | light, dark, dark-oled |
| Content | `content` | `0-330` step `30` | light, dark, dark-oled |
| Rainbow | `rainbow` | `0-330` step `30` | light, dark, dark-oled |
| FruitSalad | `fruit-salad` | `0-330` step `30` | light, dark, dark-oled |

Matrix hue sources are fixed HCT `C75 T50`; single runs also accept
any lowercase `--source '#rrggbb'`. Default contrast ships no suffix;
`-high` = `contrastLevel: 1`, `-reduced` = `-1`.

## Installation

### From the Marketplace (TBD)

Not published yet. Once published (`vsce publish`, category `Themes`),
install from the Extensions view or:

```sh
code --install-extension sandlada.vscode-material-design-theme
```

### From a VSIX

```sh
vsce package
code --install-extension ./*.vsix
```

Or in VSCode: `Extensions: Install from VSIX...`.

### Run from source

Prerequisites: [Node.js](https://nodejs.org/) + [pnpm](https://pnpm.io/). Running the pre-built `themes/*.json` files does not need `pnpm` â€” only development, testing, and regenerating themes do.

```sh
git clone https://github.com/sandlada/vscode-material-theme.git
cd vscode-material-theme
pnpm install
pnpm test
pnpm build:extension
```

Useful `pnpm` dev commands:

- `pnpm install` â€” install workspace dependencies and link `@md3-theme/*` packages
- `pnpm test` (or `.\node_modules\.bin\vitest run`) â€” run all domain, application, contract, characterization, and architecture boundary tests
- `.\node_modules\.bin\vitest run tests/architecture/layer-boundaries.test.js` â€” verify hexagonal layer boundaries

Then:

1. Open the folder in VSCode.
2. Press `F5` (`Run Extension` in `.vscode/launch.json`) to open an
   Extension Development Host.
3. Run `Preferences: Color Theme` and pick an `MD3 ...` theme.

## Usage

Pick a theme with `Preferences: Color Theme` (`Ctrl+K Ctrl+T`).
Only the themes registered under `contributes.themes` in
`package.json` appear there â€” the full 291-file matrix
(`Monochrome` hue `0` x light/dark/dark-oled plus 8 variants x 12
hues x light/dark/dark-oled).
Tune live with `workbench.colorCustomizations` +
`editor.tokenColorCustomizations`, then freeze results back into a file
with `Developer: Generate Color Theme From Current Settings`.

Regenerate the full matrix into `./themes/` (rewrites
`contributes.themes` to match):

```sh
pnpm themes:matrix
```

Generate a one-off light/dark pair or dark-OLED single into `./themes/`:

```sh
# Fixed HCT hue source (file stem uses the hue number)
pnpm themes:generate --variant Expressive --hue 150 --out ./themes

# Arbitrary hex source (file stem uses the hex)
pnpm themes:generate --variant Fidelity --source '#068f12' --out ./themes

# Non-default contrast and spec
pnpm themes:generate --variant TonalSpot --hue 150 --out ./themes --contrast high
pnpm themes:generate --variant Content --hue 90 --out ./themes --contrast reduced --spec 2021

# OLED single instead of the plain pair (dark only; no light OLED)
pnpm themes:generate --variant Expressive --hue 150 --out ./themes --oled
```

Flags: `--variant` (one of the 9 above, PascalCase, required),
`--hue 0-360` xor `--source '#rrggbb'` (lowercase, required),
`--out` (required), `--oled` (value-less flag; emits ONLY the
`*-dark-oled-*` file),
`--contrast default|high|reduced` (default
`default`; `-high` = `contrastLevel: 1`, `-reduced` = `-1`),
`--spec 2025|2021`, `--chroma` / `--tone` (hue-source tuning,
defaults `75` / `50`). The matrix driver rewrites `contributes.themes`
automatically; after a one-off single run, register the new files in
`package.json` under `contributes.themes` (`label`, `uiTheme`,
`path`) so the picker sees them.

Not yet available: `hc-black` / `hc-light` high-contrast entries.

## Requirements

- VSCode `^1.80.0` (see `engines.vscode` in `package.json`).
  Recommended: latest VSCode (`1.139+` Modern UI) for full `modern*`
  token coverage; older versions load fine but ignore unknown `modern*`
  IDs and fall back to VSCode defaults there.
- Node.js and pnpm for development and theme generation.

## Extension Settings & Commands

### Commands

Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) to run:

- **MD3 Theme: Generate Custom Theme** (`md3Theme.generateTheme`) â€” Pick a source mode (`Hex Color` or `HCT Hue 0-360`), MD3 variant (9 variants), and contrast level (`default`, `high`, `reduced`). Each run saves **Light**, **Dark**, and **Dark OLED** theme files. For a dark base theme, choose which dark appearance to apply. The `md3Theme.preferDarkOled` setting determines which choice appears first. Light base themes use **Light**. At the final prompt, enter a name to identify all three theme files. The extension applies the generated theme to the selected base theme via theme-specific entries in `workbench.colorCustomizations`, `editor.tokenColorCustomizations`, and `editor.semanticTokenColorCustomizations`. The theme picker can preview other themes while these customizations are active.
- **MD3 Theme: Import External Theme** (`md3Theme.importTheme`) — Import **Matugen JSON** (wrapped and legacy exports in `hex`, `strip`, `rgb`, `rgba`, `hsl`, or `hsla`, including `amoled` -> `dark-oled`), **Generic MD3 JSON** (`{ name?, appearances: { light, dark, 'dark-oled'? }, tokenPatches? }`), **XML** (Android `colors.xml` or `<md3-theme>`), or **CSS** with MD3 color variables. Contrast guard warnings can be acknowledged for the current import. Imports require explicit roles, and Dark OLED requires a black editor background.
- **MD3 Theme: Export Current Theme** (`md3Theme.exportTheme`) — Save the current custom theme to a VSCode color-theme JSON file.
- **MD3 Theme: Reset Custom Theme** (`md3Theme.resetCustomTheme`) â€” Cleanly removes only the customizations written by this extension without touching your own user settings.

### Import CSS Color Variables

Save the following as `palette.css` and choose **Light** when importing it from the Command Palette. A single palette stays saved when VS Code switches appearances and applies again when the selected appearance returns.

```css
:root {
    --brand: #0b57d0;
    --md-sys-color-primary: var(--brand);
    --md-sys-color-on-primary: #ffffff;
    --md-sys-color-primary-container: #d3e3fd;
    --md-sys-color-on-primary-container: #041e49;
    --md-sys-color-secondary: #00639b;
    --md-sys-color-secondary-container: #c2e7ff;
    --md-sys-color-on-secondary-container: #001d35;
    --md-sys-color-tertiary: #146c2e;
    --md-sys-color-error: #b3261e;
    --md-sys-color-on-error: #ffffff;
    --md-sys-color-surface: #fcfcfc;
    --md-sys-color-on-surface: #1f1f1f;
    --md-sys-color-on-surface-variant: #444746;
    --md-sys-color-outline: #747775;
    --md-sys-color-outline-variant: #c4c7c5;
    --md-sys-color-surface-container-lowest: #fdfdfd;
    --md-sys-color-surface-container-low: #f5f6f7;
    --md-sys-color-surface-container: #eef0f2;
    --md-sys-color-surface-container-high: #e8eaed;
    --md-sys-color-surface-container-highest: #dfe1e5;
    --md-sys-color-surface-bright: #fcfcfc;
    --md-sys-color-background: #fcfcfc;
    --md-sys-color-shadow: #000000;
}
```

- Bare role names such as `--primary`, `--on_primary`, and `--surfaceContainerHigh` work alongside the `--md-sys-color-` prefix. Keep each property and role unique within its scope.
- Use `.light`, `.dark`, `.dark-oled`, `.amoled`, or an equivalent `[data-theme="…"]` selector for mode-specific variables. A `:root` inside `@media (prefers-color-scheme: light)` or `@media (prefers-color-scheme: dark)` also works. Mode-specific declarations override the shared `:root` role values. Each resolved palette must have all required roles.
- Use hex, RGB, HSL, or OKLCH colors and compose them with `var()`, `light-dark()`, and `color-mix()`. A shared role that uses `light-dark()` can supply both standard modes. Role colors must resolve to opaque values. Imports use a single local stylesheet and the selectors listed above.
- From the CLI, use `pnpm themes:generate --import ./palette.css --appearance light --out ./custom-themes`. Omit `--appearance` to export the declared standard modes from a multi-mode file. Use `--appearance dark-oled` or `--oled` to select an OLED palette.

### Manual Customization

Customize appearance per theme via:

- `workbench.colorCustomizations`
- `editor.tokenColorCustomizations` (including
  `editor.tokenColorCustomizations['[MD3:...]']` per-theme overrides)

## Known Issues

- Marketplace publishing is TBD (`vsce publish`, category `Themes`);
  packaging may change before the first stable release.
- No `light-oled` files by design (would duplicate plain light).
- No dedicated `hc-black` / `hc-light` entries yet; `-high` contrast
  files still use `vs` / `vs-dark`.
- Report theme issues at
  <https://github.com/sandlada/vscode-material-theme/issues>.

## Release Notes

### 0.1.0

- Generate a named custom theme and save its Light, Dark, and Dark OLED
  files in one step. The success notification shows where they were saved.
- Import Matugen JSON, generic MD3 JSON, and XML themes. Export or reset
  the active custom theme from the Command Palette. Matugen imports support
  both current and legacy JSON exports across all six CLI color formats.
- Preview other themes in the native theme picker while a custom theme
  is active. Switching between configured preferred Light and Dark
  themes preserves the generated session.
- Correct editor gutter and breadcrumb colors, restore visible editor
  borders in high contrast, and clean up matching legacy global overrides.
- Ship 291 static themes with 190 workbench colors each.

### 0.0.5

- Fixed invisible panel/sidebar tab text in the modern connected pane-tab
  style: the active cap fills with `panel.background` / `sideBar.background`
  while the label still reads `modernTab.activeForeground`, so the white
  `onPrimary` foreground died on the light surface. `modernTab` active
  states are now the neutral selection step (`surfaceContainerHighest` /
  `onSurface`), matching `modernEditorTab` and staying readable under both
  the pill fill and the connected surface fill in both appearances.
- Added the connected pane-tab tokens: `tab.divider` and
  `modernPanel.border` use `outlineVariant`, and the Problems count badge
  uses `panelTitleBadge.background` / `.foreground` (`primary` /
  `onPrimary`).
- Workbench coverage is now 183 color IDs; the 291-file matrix was
  regenerated.

### 0.0.4

- Fixed invisible tab text in modern UI connected-tabs style: the
  connected active-tab fill is hardcoded to the editor surface while
  the label keeps `modernEditorTab.activeForeground`, so the white
  foreground died on the light surface (~1.0). `modernEditorTab`
  active/hover/action states are now the neutral selection step
  (`surfaceContainerHighest` / `onSurface`), readable under both the
  pill fill and the surface fill in both appearances. Classic
  `tab.active*` keeps the green pill (no connected variant there).
- 291-file matrix regenerated with the new modern tab colors.

### 0.0.2

- Diff-editor washes are fixed red/green palette tints instead of one
  neutral gray: `inserted*` green 150, `removed*` red 30 (light T90 /
  dark T30, line `@66` / inline text `@99`), so added vs deleted stay
  distinguishable in every variant including Monochrome. New
  `tier: 'wash'` + blend guards (editor fg + all syntax rules on the
  wash, inserted-vs-removed distance floor) abort generation instead of
  shipping an unreadable diff; `scripts/probe-semantic-palettes.mjs`
  covers the full matrix.
- `package.json` scripts cleaned up: broken OpenCode-era `generate` /
  `matrix` entries removed, `probe` / `probe:semantic` /
  `probe:syntax` added, `package` no longer hardcodes a stale
  versioned filename. Dead `scripts/generate-md3-*.mjs` deleted.
- 291-file matrix regenerated with the new diff colors.

### 0.0.1

- Initial VSCode port: 291-file default-contrast matrix
  (`src/vscode-schema.js`, `src/vscode-mapping.js`,
  `scripts/generate-vscode-theme.mjs`,
  `scripts/generate-vscode-matrix.mjs`).
- 171 workbench colors + 26 TextMate rules + 4 semantic tokens per
  file, fail-closed on drift and contrast violations.

## Contributing

- Source: <https://github.com/sandlada/vscode-material-theme>
- Regenerate via `pnpm themes:matrix`; do not
  hand-edit `themes/` or `contributes.themes`.
- OpenCode-era peers (`src/tui-schema.js`, `src/md3-mapping.js`,
  `scripts/generate-md3-*.mjs`) were removed; the port history lives in
  git, and the surviving design notes are in `src/vscode-mapping.js`.

## License

MIT, copyright Kai-Orion & Sandlada. See `LICENSE`.
