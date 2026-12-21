# Dnarts Theme Control

**Trackpad gestures for Obsidian — Pinch Focus Mode & Two-finger Swipe between panes**, plus compact status bar controls for the [Dnarts Theme](https://github.com/Dnarts/dnarts-theme).

## Trackpad Focus Mode & Spatial Navigation

- **Pinch out (2 fingers)** over any pane — Markdown note, HTML viewer, or sidebar (like Agent Client) — to isolate it full screen in a centered reading column (**zero webview reload**, scroll and cursor stay intact).
- **Pinch in (2 fingers)** or press **`Esc`** to return to your multi-pane overview.
- **Two-finger horizontal swipe** while in Focus Mode to cycle smoothly left/right between your open panes in their **fixed spatial order** (`left ↔ center ↔ right`), with rubber-band feedback, flick assist, and a configurable **Swipe Deadzone (`10–120px`, default `40px`)** so vertical reading scrolls are never hijacked.
- **Works inside HTML viewer (`<webview>`) tabs** via [Vault HTML Browser](https://github.com/Dnarts/vault-html-browser) (`dnarts:pinch` & `dnarts:hswipe` preload bridge).
- **Double-click any tab header** to toggle Focus Mode, or click the compact status bar button (`⤢`/`⤡`) and pane indicator dots.
- **Separate Focus Mode widths**: `Notes / Markdown` (`400–1000px`, default `500px`) and `HTML / Agent Client` (`400–1000px`, default `800px`).

## Other Features

- **Text & Media Brightness Slider (`30%`–`100%`)** in the status bar — saved separately for **Light** and **Dark** modes (double-click resets to `100%`).
  - Adjusts text via `color-mix()` and smoothly dims **images, diagrams, videos, canvases, and SVGs** alongside it.
  - In Vault HTML Browser lessons marked with `data-qa-theme` and `--paper`, reads available stylesheet rules to adjust text, arrows, borders, outlines and shadows. The original background declarations and lesson files remain unchanged. Inline styles and inaccessible stylesheets may retain their own colors. Other webviews keep the existing text and media controls.
  - Synchronizes with **HTML viewer `<webview>` tabs** (via `insertCSS` / `removeInsertedCSS`) and **Agent Client** chat text.
- **Full Dnarts Theme Settings** (no Style Settings required):
  - **6 Color Palettes** (12 Light/Dark combinations): `01 Bauhaus / Braun`, `02 Braun / Bauhaus`, `03 Mono`, `04 Blueprint`, `05 Cream`, `06 Coffee`.
  - **3 Typography Modes**: `Aa Grotesk`, `Aa Open Sans Flex`, `01 Mono`.
  - **Independent Hebrew Font Selector**: `Auto`, `Open Sans`, `Heebo`, `IBM Plex Sans Hebrew`.
  - **Live Hebrew Font Scale**: `0.5`–`1.5` (default `1.1`).
  - **Layout**: Rounded corners toggle, hide heading underlines toggle, reading line width (`600–1100px`).
- **Command Palette Actions**:
  - `Toggle focus mode (expand active pane)`
  - `Focus Mode: Next pane (right)` / `Previous pane (left)`
  - `Reset brightness to 100%`
  - `Toggle rounded corners` / `Toggle heading underlines`
  - `Cycle color palette`

## Companion Plugins & Theme

- [Dnarts Theme](https://github.com/Dnarts/dnarts-theme)
- [Vault HTML Browser](https://github.com/Dnarts/vault-html-browser)
- [Personal File Markers](https://github.com/Dnarts/personal-file-markers)
- [Mobile Tab Switch](https://github.com/Dnarts/mobile-tab-switch)

## Installation

1. Install and enable the **Dnarts** theme.
2. Download `main.js`, `styles.css`, and `manifest.json` from the latest release into `.obsidian/plugins/dnarts-theme-control/`.
3. Enable **Dnarts Theme Control** in **Settings → Community plugins**.

## Build

```bash
npm ci --ignore-scripts
npm run build
```
