# Dnarts Theme Control

Companion plugin for the [Dnarts Theme](https://github.com/Dnarts/dnarts-theme) in Obsidian.

Control all theme options directly from a compact **status bar widget**, the **Settings tab**, and the **Command Palette** — with zero external dependencies and no need for Style Settings.

## Features

- **Compact Status Bar Controls** *(auto-hidden when another theme is active)*
  - Quick palette button opening a menu for all **6 palettes**, **3 typography presets**, and **Hebrew fonts**.
  - **Text-only brightness slider (`30%`–`100%`)** — separately saved for **Light** and **Dark** modes. Double-click to reset to `100%`.
  - Adjusts **only text/ink brightness** using `color-mix()` — backgrounds, borders, images, and UI surfaces remain completely untouched.
- **HTML Viewer & Agent Client Sync**
  - Safely applies matching text-only brightness inside embedded HTML viewer `<webview>` tabs via `insertCSS` / `removeInsertedCSS` (without weakening CSP or sandboxing).
  - Keeps **Agent Client** chat text synchronized via `--dnarts-text-ink`.
- **Full Theme Settings**
  - **Color Palette**: `01 Bauhaus / Braun`, `02 Braun / Bauhaus`, `03 Mono`, `04 Blueprint`, `05 Cream`, `06 Coffee`.
  - **Typography Mode**: `Aa Grotesk`, `Aa Open Sans Flex`, `01 Mono`.
  - **Hebrew Font**: `Auto`, `Open Sans`, `Heebo`, `IBM Plex Sans Hebrew`.
  - **Hebrew Font Scale**: `0.5`–`1.5` (default `1.1`).
  - **Layout**: Rounded corners toggle, hide heading underlines toggle, reading line width (`600–1100px`).
- **Commands**
  - `Reset brightness to 100%`
  - `Toggle rounded corners`
  - `Toggle heading underlines`
  - `Cycle color palette`

## Companion Plugins & Theme

- [Dnarts Theme](https://github.com/Dnarts/dnarts-theme)
- [Personal File Markers](https://github.com/Dnarts/personal-file-markers)
- [Mobile Tab Switch](https://github.com/Dnarts/mobile-tab-switch)
- [Vault HTML Browser](https://github.com/Dnarts/vault-html-browser)

## Installation

1. Install and enable the **Dnarts** theme.
2. Download `main.js`, `styles.css`, and `manifest.json` from the latest release into `.obsidian/plugins/dnarts-theme-control/`.
3. Enable **Dnarts Theme Control** in **Settings → Community plugins**.

## Build

```bash
npm ci --ignore-scripts
npm run build
```
