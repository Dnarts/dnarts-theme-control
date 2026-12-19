'use strict';

const { Plugin, PluginSettingTab, Setting, Menu, Notice, setIcon } = require('obsidian');

const PALETTES = [
  ['dnarts-bauhaus', '01 · Bauhaus (Dark) / Braun (Light)', 'Bauhaus', 'Braun'],
  ['dnarts-braun', '02 · Braun (Dark) / Bauhaus (Light)', 'Braun', 'Bauhaus'],
  ['dnarts-mono', '03 · Mono (Swiss Monochrome)', 'Mono', 'Mono'],
  ['dnarts-blueprint', '04 · Blueprint (Isotype Atlas)', 'Blueprint', 'Blueprint'],
  ['dnarts-cream', '05 · Cream (Archival Ivory)', 'Cream', 'Cream'],
  ['dnarts-coffee', '06 · Coffee (Espresso & Terracotta)', 'Coffee', 'Coffee'],
];

const TYPOGRAPHY = [
  ['dnarts-type-grotesk', 'Aa Grotesk'],
  ['dnarts-type-opensans', 'Aa Open Sans Flex'],
  ['dnarts-type-mono', '01 Mono'],
];

const HEBREW_FONTS = [
  ['dnarts-he-font-auto', 'Auto (match preset)'],
  ['dnarts-he-font-opensans', 'Open Sans'],
  ['dnarts-he-font-heebo', 'Heebo'],
  ['dnarts-he-font-plex', 'IBM Plex Sans Hebrew'],
];

const HEBREW_SCALES = [
  ['dnarts-he-scale-50', '0.5 (50%)'],
  ['dnarts-he-scale-60', '0.6 (60%)'],
  ['dnarts-he-scale-70', '0.7 (70%)'],
  ['dnarts-he-scale-80', '0.8 (80%)'],
  ['dnarts-he-scale-90', '0.9 (90%)'],
  ['dnarts-he-scale-100', '1.0 (100% — original)'],
  ['dnarts-he-scale-110', '1.1 (110%)'],
  ['dnarts-he-scale-120', '1.2 (120%)'],
  ['dnarts-he-scale-130', '1.3 (130%)'],
  ['dnarts-he-scale-140', '1.4 (140%)'],
  ['dnarts-he-scale-150', '1.5 (150%)'],
];

const DEFAULT_SETTINGS = {
  palette: 'dnarts-bauhaus',
  typography: 'dnarts-type-grotesk',
  hebrewFont: 'dnarts-he-font-auto',
  hebrewScale: 'dnarts-he-scale-110',
  rounded: false,
  noHeadingRules: false,
  lineWidth: 780,
  brightnessLight: 100,
  brightnessDark: 100,
  showStatusBar: true,
  pinchFocus: true,
  dblclickFocus: true,
  focusWidth: 500,
  focusWidthHtml: 800,
};

const ALL_CLASSES = [
  ...PALETTES.map(([cls]) => cls),
  ...TYPOGRAPHY.map(([cls]) => cls),
  ...HEBREW_FONTS.map(([cls]) => cls),
  ...HEBREW_SCALES.map(([cls]) => cls),
  'dnarts-rounded',
  'dnarts-no-heading-rules',
];

const clampBrightness = (v) =>
  Number.isFinite(Number(v)) ? Math.max(30, Math.min(100, Math.round(Number(v)))) : 100;

const clampLineWidth = (v) =>
  Number.isFinite(Number(v)) ? Math.max(600, Math.min(1100, Math.round(Number(v) / 20) * 20)) : 780;

const clampFocusWidth = (v) =>
  Number.isFinite(Number(v)) ? Math.max(400, Math.min(1000, Math.round(Number(v) / 100) * 100)) : 500;

class DnartsControlSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName('Palette & Typography').setHeading();

    new Setting(containerEl)
      .setName('Color Palette')
      .setDesc('6 palettes for both Light and Dark modes (12 combinations).')
      .addDropdown((dd) => {
        for (const [val, label] of PALETTES) dd.addOption(val, label);
        dd.setValue(this.plugin.settings.palette).onChange(async (value) => {
          this.plugin.settings.palette = value;
          await this.plugin.saveAndApply();
        });
      });

    new Setting(containerEl)
      .setName('Typography Mode')
      .setDesc('Switch between the 3 font presets.')
      .addDropdown((dd) => {
        for (const [val, label] of TYPOGRAPHY) dd.addOption(val, label);
        dd.setValue(this.plugin.settings.typography).onChange(async (value) => {
          this.plugin.settings.typography = value;
          await this.plugin.saveAndApply();
        });
      });

    new Setting(containerEl)
      .setName('Hebrew Font')
      .setDesc('Choose the Hebrew font independently of the main typography preset.')
      .addDropdown((dd) => {
        for (const [val, label] of HEBREW_FONTS) dd.addOption(val, label);
        dd.setValue(this.plugin.settings.hebrewFont).onChange(async (value) => {
          this.plugin.settings.hebrewFont = value;
          await this.plugin.saveAndApply();
        });
      });

    new Setting(containerEl)
      .setName('Hebrew Font Scale')
      .setDesc('Applies to all Hebrew text across Live Preview, Reading Mode, Canvas, tables, and headings.')
      .addDropdown((dd) => {
        for (const [val, label] of HEBREW_SCALES) dd.addOption(val, label);
        dd.setValue(this.plugin.settings.hebrewScale).onChange(async (value) => {
          this.plugin.settings.hebrewScale = value;
          await this.plugin.saveAndApply();
        });
      });

    new Setting(containerEl).setName('Brightness').setHeading();

    const addBrightness = (mode, name, desc) => {
      const key = mode === 'light' ? 'brightnessLight' : 'brightnessDark';
      const setting = new Setting(containerEl).setName(name).setDesc(desc);
      const valueEl = setting.controlEl.createSpan({ cls: 'dnarts-control-value' });
      valueEl.textContent = this.plugin.settings[key] + '%';
      setting.addSlider((sl) => {
        sl.setLimits(30, 100, 1)
          .setValue(this.plugin.settings[key])
          .onChange(async (value) => {
            this.plugin.settings[key] = clampBrightness(value);
            valueEl.textContent = this.plugin.settings[key] + '%';
            this.plugin.apply();
            await this.plugin.saveData(this.plugin.settings);
          });
      });
      setting.addExtraButton((btn) => {
        btn.setIcon('reset').setTooltip('Reset to 100%').onClick(async () => {
          this.plugin.settings[key] = 100;
          await this.plugin.saveAndApply();
          this.display();
        });
      });
    };

    addBrightness('light', 'Text Brightness (Light Mode)', 'Adjust font brightness/contrast in Light mode (30%–100%). Backgrounds stay unchanged.');
    addBrightness('dark', 'Text Brightness (Dark Mode)', 'Adjust font brightness/contrast in Dark mode (30%–100%). Backgrounds stay unchanged.');

    new Setting(containerEl).setName('Layout & Status Bar').setHeading();

    new Setting(containerEl)
      .setName('Show Status Bar Controls')
      .setDesc('Show palette switcher and brightness slider in the status bar when Dnarts theme is active.')
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.showStatusBar).onChange(async (value) => {
          this.plugin.settings.showStatusBar = value;
          await this.plugin.saveAndApply();
        });
      });

    new Setting(containerEl)
      .setName('Rounded Corners')
      .setDesc('Use soft rounded corners instead of sharp Swiss corners (0px).')
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.rounded).onChange(async (value) => {
          this.plugin.settings.rounded = value;
          await this.plugin.saveAndApply();
        });
      });

    new Setting(containerEl)
      .setName('Hide Heading Underlines')
      .setDesc('Removes bottom border rules from inline titles, H1, and H2.')
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.noHeadingRules).onChange(async (value) => {
          this.plugin.settings.noHeadingRules = value;
          await this.plugin.saveAndApply();
        });
      });

    const widthSetting = new Setting(containerEl)
      .setName('Reading Line Width (px)')
      .setDesc('Maximum line width for notes (600–1100px).');
    const widthVal = widthSetting.controlEl.createSpan({ cls: 'dnarts-control-value' });
    widthVal.textContent = this.plugin.settings.lineWidth + 'px';
    widthSetting.addSlider((sl) => {
      sl.setLimits(600, 1100, 20)
        .setValue(this.plugin.settings.lineWidth)
        .onChange(async (value) => {
          this.plugin.settings.lineWidth = clampLineWidth(value);
          widthVal.textContent = this.plugin.settings.lineWidth + 'px';
          this.plugin.apply();
          await this.plugin.saveData(this.plugin.settings);
        });
    });

    new Setting(containerEl).setName('Focus Mode').setHeading();

    new Setting(containerEl)
      .setName('Double-click Tab to Focus Pane')
      .setDesc('Double-click any tab header to expand its pane full screen or restore all panes.')
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.dblclickFocus).onChange(async (value) => {
          this.plugin.settings.dblclickFocus = value;
          await this.plugin.saveData(this.plugin.settings);
        });
      });

    const focusWidthSetting = new Setting(containerEl)
      .setName('Focus Mode Width — Notes (px)')
      .setDesc('Centered reading column width in Focus Mode for Markdown notes and Agent Client (400–1000px, default 500px).');
    const focusWidthVal = focusWidthSetting.controlEl.createSpan({ cls: 'dnarts-control-value' });
    focusWidthVal.textContent = this.plugin.settings.focusWidth + 'px';
    focusWidthSetting.addSlider((sl) => {
      sl.setLimits(400, 1000, 100)
        .setValue(this.plugin.settings.focusWidth)
        .onChange(async (value) => {
          this.plugin.settings.focusWidth = clampFocusWidth(value);
          focusWidthVal.textContent = this.plugin.settings.focusWidth + 'px';
          this.plugin.apply();
          await this.plugin.saveData(this.plugin.settings);
        });
    });

    const focusHtmlWidthSetting = new Setting(containerEl)
      .setName('Focus Mode Width — HTML (px)')
      .setDesc('Centered content width in Focus Mode for HTML viewer tabs (400–1000px, default 800px).');
    const focusHtmlWidthVal = focusHtmlWidthSetting.controlEl.createSpan({ cls: 'dnarts-control-value' });
    focusHtmlWidthVal.textContent = this.plugin.settings.focusWidthHtml + 'px';
    focusHtmlWidthSetting.addSlider((sl) => {
      sl.setLimits(400, 1000, 100)
        .setValue(this.plugin.settings.focusWidthHtml)
        .onChange(async (value) => {
          this.plugin.settings.focusWidthHtml = clampFocusWidth(value);
          focusHtmlWidthVal.textContent = this.plugin.settings.focusWidthHtml + 'px';
          document.body.style.setProperty('--dnarts-focus-width-html', `${this.plugin.settings.focusWidthHtml}px`);
          this.plugin.scheduleWebviews();
          await this.plugin.saveData(this.plugin.settings);
        });
    });

    new Setting(containerEl)
      .setName('Pinch to Focus Pane (Trackpad)')
      .setDesc('On desktop trackpad, spread two fingers out over any pane (note, HTML, or sidebar) to expand it full screen; pinch in or press Esc to restore.')
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.pinchFocus).onChange(async (value) => {
          this.plugin.settings.pinchFocus = value;
          await this.plugin.saveData(this.plugin.settings);
        });
      });

    new Setting(containerEl).setName('Companion Plugins & Theme').setHeading();
    const links = [
      ['Dnarts Theme', 'Swiss / Bauhaus theme with embedded Hebrew fonts and live scaling.', 'https://github.com/Dnarts/dnarts-theme'],
      ['Personal File Markers', 'Status indicators and dated companion notes in the file explorer.', 'https://github.com/Dnarts/personal-file-markers'],
      ['Mobile Tab Switch', 'Swipe between open tabs on mobile with smooth gestures.', 'https://github.com/Dnarts/mobile-tab-switch'],
      ['Vault HTML Browser', 'Open and annotate local HTML files directly inside Obsidian.', 'https://github.com/Dnarts/vault-html-browser'],
    ];
    for (const [name, desc, url] of links) {
      new Setting(containerEl)
        .setName(name)
        .setDesc(desc)
        .addExtraButton((btn) => {
          btn.setIcon('external-link').setTooltip('Open on GitHub').onClick(() => {
            window.open(url, '_blank', 'noopener,noreferrer');
          });
        });
    }
  }
}

module.exports = class DnartsThemeControl extends Plugin {
  async onload() {
    const saved = (await this.loadData()) || {};
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...saved,
      brightnessLight: clampBrightness(saved.brightnessLight ?? DEFAULT_SETTINGS.brightnessLight),
      brightnessDark: clampBrightness(saved.brightnessDark ?? DEFAULT_SETTINGS.brightnessDark),
      lineWidth: clampLineWidth(saved.lineWidth ?? DEFAULT_SETTINGS.lineWidth),
      focusWidth: clampFocusWidth(saved.focusWidth ?? DEFAULT_SETTINGS.focusWidth),
      focusWidthHtml: Number.isFinite(Number(saved.focusWidthHtml))
        ? Math.max(400, Math.min(1000, Math.round(Number(saved.focusWidthHtml) / 100) * 100))
        : DEFAULT_SETTINGS.focusWidthHtml,
    };

    this.webviewCssKeys = new WeakMap();
    this.watchedWebviews = new WeakSet();
    this.webviewRaf = 0;
    this.focusedTabGroup = null;
    this.pinchCooldown = 0;
    this.pinchAccum = 0;

    this.addSettingTab(new DnartsControlSettingTab(this.app, this));
    this.buildStatusBar();
    this.registerCommands();
    this.registerFocusGestures();

    this.registerEvent(this.app.workspace.on('css-change', () => this.sync()));
    this.registerEvent(this.app.workspace.on('layout-change', () => this.scheduleWebviews()));
    const observer = new MutationObserver(() => this.syncVisibilityAndSlider());
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    this.register(() => observer.disconnect());

    this.sync();
  }

  buildStatusBar() {
    this.item = this.addStatusBarItem();
    this.item.addClass('dnarts-control');

    // Quick palette & typography menu button
    this.paletteBtn = this.item.createEl('button', {
      cls: 'dnarts-control-palette-btn',
      attr: { type: 'button', 'aria-label': 'Switch Dnarts palette' },
    });
    this.paletteBtn.createSpan({ cls: 'dnarts-control-dot', attr: { 'aria-hidden': 'true' } });
    this.paletteLabel = this.paletteBtn.createSpan({ cls: 'dnarts-control-palette-label' });
    this.registerDomEvent(this.paletteBtn, 'click', (evt) => this.openQuickMenu(evt));

    // Focus mode toggle button (expand active pane / restore split)
    this.focusBtn = this.item.createEl('button', {
      cls: 'dnarts-control-focus-btn',
      attr: { type: 'button', 'aria-label': 'Toggle focus mode (expand active pane)', title: 'Focus active pane (or pinch out on trackpad)' },
    });
    setIcon(this.focusBtn, 'maximize-2');
    this.registerDomEvent(this.focusBtn, 'click', () => this.toggleFocusPane());

    // Brightness slider group (separate values for Light & Dark)
    this.brightnessWrap = this.item.createSpan({ cls: 'dnarts-control-brightness' });
    const icon = this.brightnessWrap.createSpan({ cls: 'dnarts-control-icon' });
    setIcon(icon, 'sun');

    this.slider = this.brightnessWrap.createEl('input', {
      type: 'range',
      attr: {
        min: '30',
        max: '100',
        step: '1',
        'aria-label': 'Dnarts theme brightness',
      },
    });
    this.valueLabel = this.brightnessWrap.createSpan({ cls: 'dnarts-control-value' });

    this.registerDomEvent(this.slider, 'input', () => {
      const key = this.mode === 'light' ? 'brightnessLight' : 'brightnessDark';
      this.settings[key] = clampBrightness(this.slider.value);
      this.applyBrightness();
    });
    this.registerDomEvent(this.slider, 'change', () => {
      this.saveData(this.settings);
    });
    this.registerDomEvent(this.brightnessWrap, 'dblclick', async () => {
      const key = this.mode === 'light' ? 'brightnessLight' : 'brightnessDark';
      this.settings[key] = 100;
      this.slider.value = '100';
      this.applyBrightness();
      await this.saveData(this.settings);
      new Notice(`Dnarts brightness reset to 100% (${this.mode})`);
    });
  }

  registerCommands() {
    this.addCommand({
      id: 'reset-brightness',
      name: 'Reset brightness to 100%',
      callback: async () => {
        const key = this.mode === 'light' ? 'brightnessLight' : 'brightnessDark';
        this.settings[key] = 100;
        await this.saveAndApply();
        new Notice(`Dnarts brightness reset to 100% (${this.mode})`);
      },
    });
    this.addCommand({
      id: 'toggle-rounded',
      name: 'Toggle rounded corners',
      callback: async () => {
        this.settings.rounded = !this.settings.rounded;
        await this.saveAndApply();
      },
    });
    this.addCommand({
      id: 'toggle-heading-rules',
      name: 'Toggle heading underlines',
      callback: async () => {
        this.settings.noHeadingRules = !this.settings.noHeadingRules;
        await this.saveAndApply();
      },
    });
    this.addCommand({
      id: 'cycle-palette',
      name: 'Cycle color palette',
      callback: async () => {
        const idx = PALETTES.findIndex(([cls]) => cls === this.settings.palette);
        const next = PALETTES[(idx + 1) % PALETTES.length];
        this.settings.palette = next[0];
        await this.saveAndApply();
        new Notice(`Dnarts palette: ${this.mode === 'light' ? next[3] : next[2]}`);
      },
    });
    this.addCommand({
      id: 'toggle-focus-pane',
      name: 'Toggle focus mode (expand active pane)',
      callback: () => this.toggleFocusPane(),
    });
  }

  handlePinch(deltaY, tabGroup) {
    if (!this.settings.pinchFocus) return false;
    if (document.querySelector('.modal-container, .menu')) return false;
    const dy = Number(deltaY);
    if (!Number.isFinite(dy)) return false;

    const now = Date.now();
    if (now < this.pinchCooldown) return true;

    this.pinchAccum += dy;
    if (this.pinchAccum < -35) {
      this.pinchAccum = 0;
      if (!this.focusedTabGroup && tabGroup) {
        this.setFocusPane(tabGroup);
        this.pinchCooldown = now + 450;
        return true;
      }
    } else if (this.pinchAccum > 35) {
      this.pinchAccum = 0;
      if (this.focusedTabGroup) {
        this.exitFocusMode();
        this.pinchCooldown = now + 450;
        return true;
      }
    }
    return false;
  }

  registerFocusGestures() {
    // Trackpad pinch-out (ctrlKey + deltaY < 0) expands pane under cursor;
    // pinch-in (ctrlKey + deltaY > 0) restores all panes.
    this.registerDomEvent(window, 'wheel', (evt) => {
      if (!this.settings.pinchFocus || !evt.ctrlKey) return;
      const tabGroup = evt.target instanceof Element ? evt.target.closest('.workspace-tabs') : null;
      if (this.handlePinch(evt.deltaY, tabGroup)) {
        evt.preventDefault();
      }
    }, { passive: false, capture: true });

    // Double-click on a tab header toggles Focus Mode for that pane
    this.registerDomEvent(window, 'dblclick', (evt) => {
      if (!this.settings.dblclickFocus) return;
      if (!(evt.target instanceof Element)) return;
      if (evt.target.closest('.workspace-tab-header-inner-close-button, .modal-container, .menu')) return;
      const tabHeader = evt.target.closest('.workspace-tab-header');
      if (!tabHeader) return;
      const tabGroup = tabHeader.closest('.workspace-tabs');
      if (!tabGroup) return;
      evt.preventDefault();
      if (this.focusedTabGroup === tabGroup) {
        this.exitFocusMode();
      } else {
        this.setFocusPane(tabGroup);
      }
    }, { capture: true });

    // Escape exits focus mode cleanly when no modal/menu is open
    this.registerDomEvent(window, 'keydown', (evt) => {
      if (evt.key === 'Escape' && this.focusedTabGroup && !document.querySelector('.modal-container, .menu')) {
        this.exitFocusMode();
      }
    });
  }

  setFocusPane(tabGroup) {
    if (!tabGroup) return;
    if (this.focusedTabGroup && this.focusedTabGroup !== tabGroup) {
      this.focusedTabGroup.classList.remove('dnarts-focus-pane');
    }
    this.focusedTabGroup = tabGroup;
    tabGroup.classList.add('dnarts-focus-pane');
    document.body.classList.add('dnarts-focus-mode');
    document.body.style.setProperty('--dnarts-focus-width', `${this.settings.focusWidth}px`);
    if (this.focusBtn) {
      this.focusBtn.classList.add('is-active');
      this.focusBtn.empty();
      setIcon(this.focusBtn, 'minimize-2');
      this.focusBtn.title = 'Restore all panes (Esc or pinch in)';
    }
    this.scheduleWebviews();
  }

  exitFocusMode() {
    if (this.focusedTabGroup) {
      this.focusedTabGroup.classList.remove('dnarts-focus-pane');
      this.focusedTabGroup = null;
    }
    document.body.querySelectorAll('.dnarts-focus-pane').forEach((el) => el.classList.remove('dnarts-focus-pane'));
    document.body.classList.remove('dnarts-focus-mode');
    if (this.focusBtn) {
      this.focusBtn.classList.remove('is-active');
      this.focusBtn.empty();
      setIcon(this.focusBtn, 'maximize-2');
      this.focusBtn.title = 'Focus active pane (or pinch out on trackpad)';
    }
    this.scheduleWebviews();
  }

  toggleFocusPane() {
    if (this.focusedTabGroup) {
      this.exitFocusMode();
      return;
    }
    const activeLeaf = this.app.workspace.activeLeaf;
    const el = activeLeaf?.view?.containerEl?.closest('.workspace-tabs')
      || document.querySelector('.workspace-tabs.mod-active')
      || document.querySelector('.workspace-tabs');
    if (el) this.setFocusPane(el);
  }

  openQuickMenu(evt) {
    const menu = new Menu();
    for (const [val, label] of PALETTES) {
      menu.addItem((item) => {
        item
          .setTitle(label)
          .setChecked(this.settings.palette === val)
          .onClick(async () => {
            this.settings.palette = val;
            await this.saveAndApply();
          });
      });
    }
    menu.addSeparator();
    for (const [val, label] of TYPOGRAPHY) {
      menu.addItem((item) => {
        item
          .setTitle(label)
          .setChecked(this.settings.typography === val)
          .onClick(async () => {
            this.settings.typography = val;
            await this.saveAndApply();
          });
      });
    }
    menu.addSeparator();
    for (const [val, label] of HEBREW_FONTS) {
      menu.addItem((item) => {
        item
          .setTitle(`Hebrew: ${label}`)
          .setChecked(this.settings.hebrewFont === val)
          .onClick(async () => {
            this.settings.hebrewFont = val;
            await this.saveAndApply();
          });
      });
    }
    menu.addSeparator();
    menu.addItem((item) => {
      item.setTitle('Open Dnarts Theme Control settings').setIcon('settings').onClick(() => {
        this.app.setting.open();
        this.app.setting.openTabById(this.manifest.id);
      });
    });
    menu.showAtMouseEvent(evt);
  }

  isDnartsActive() {
    return this.app.vault.getConfig('cssTheme') === 'Dnarts';
  }

  sync() {
    this.mode = document.body.classList.contains('theme-light') ? 'light' : 'dark';
    this.apply();
    this.syncVisibilityAndSlider();
  }

  syncVisibilityAndSlider() {
    this.mode = document.body.classList.contains('theme-light') ? 'light' : 'dark';
    const active = this.isDnartsActive() && this.settings.showStatusBar;
    this.item.style.display = active ? '' : 'none';

    const entry = PALETTES.find(([cls]) => cls === this.settings.palette) || PALETTES[0];
    this.paletteLabel.textContent = this.mode === 'light' ? entry[3] : entry[2];

    const value = this.mode === 'light' ? this.settings.brightnessLight : this.settings.brightnessDark;
    this.slider.value = String(value);
    this.valueLabel.textContent = value + '%';
    this.slider.setAttribute('aria-valuetext', value + '%');
    this.brightnessWrap.title = `Dnarts brightness (${this.mode}): ${value}%. Double-click to reset.`;
  }

  applyBrightness() {
    const body = document.body;
    const isLight = this.mode === 'light';
    const value = isLight ? this.settings.brightnessLight : this.settings.brightnessDark;

    let inkExpr;
    let midExpr;
    if (value >= 100) {
      inkExpr = 'var(--dnarts-ink)';
      midExpr = 'var(--dnarts-mid)';
    } else {
      inkExpr = `color-mix(in srgb, var(--dnarts-ink) ${value}%, var(--dnarts-paper))`;
      midExpr = `color-mix(in srgb, var(--dnarts-mid) ${value}%, var(--dnarts-paper))`;
    }

    body.style.setProperty('--dnarts-text-ink', inkExpr);
    body.style.setProperty('--dnarts-text-mid', midExpr);
    body.style.removeProperty('--dnarts-brightness-light');
    body.style.removeProperty('--dnarts-brightness-dark');

    this.valueLabel.textContent = value + '%';
    this.slider.setAttribute('aria-valuetext', value + '%');
    this.brightnessWrap.title = `Dnarts text brightness (${this.mode}): ${value}%. Double-click to reset.`;
    this.scheduleWebviews();
  }

  resolveCssColor(expr) {
    const probe = document.createElement('span');
    probe.style.display = 'none';
    probe.style.color = expr;
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }

  buildWebviewBrightnessCSS() {
    const parts = [];
    const isLight = this.mode === 'light';
    const value = isLight ? this.settings.brightnessLight : this.settings.brightnessDark;
    if (this.isDnartsActive() && value !== 100) {
      const ink = this.resolveCssColor(document.body.style.getPropertyValue('--dnarts-text-ink') || 'var(--dnarts-ink)');
      const mid = this.resolveCssColor(document.body.style.getPropertyValue('--dnarts-text-mid') || 'var(--dnarts-mid)');
      if (ink && mid) {
        parts.push(`
html {
  --ink: ${ink} !important;
  --mid: ${mid} !important;
}
body,
p:not(.hero *):not(#game *):not(#play *),
li:not(#game *):not(#play *),
td:not(#game *):not(#play *),
th:not(#game *):not(#play *),
blockquote:not(#game *):not(#play *),
figcaption:not(#game *):not(#play *),
h1:not(.hero *):not(#game *):not(#play *),
h2:not(.hero *):not(#game *):not(#play *),
h3:not(.hero *):not(#game *):not(#play *),
h4:not(.hero *):not(#game *):not(#play *),
h5:not(.hero *):not(#game *):not(#play *),
h6:not(.hero *):not(#game *):not(#play *) {
  color: ${ink} !important;
}
small:not(.hero *):not(#game *):not(#play *),
.small:not(.hero *):not(#game *):not(#play *) {
  color: ${mid} !important;
}`);
      }
    }
    if (this.focusedTabGroup) {
      const w = Number.isFinite(Number(this.settings.focusWidthHtml))
        ? Math.max(400, Math.min(1000, Math.round(Number(this.settings.focusWidthHtml) / 100) * 100))
        : 800;
      parts.push(`
main {
  width: min(${w}px, 96%) !important;
  max-width: ${w}px !important;
  margin-inline: auto !important;
}`);
    }
    return parts.join('\n').trim();
  }

  scheduleWebviews() {
    if (this.webviewRaf) return;
    this.webviewRaf = requestAnimationFrame(() => {
      this.webviewRaf = 0;
      this.syncWebviews();
    });
  }

  syncWebviews() {
    const css = this.buildWebviewBrightnessCSS();
    const webviews = document.querySelectorAll('webview');
    for (const wv of webviews) {
      if (!this.watchedWebviews.has(wv)) {
        this.watchedWebviews.add(wv);
        const reapply = () => this.applyCssToWebview(wv, this.buildWebviewBrightnessCSS());
        this.registerDomEvent(wv, 'dom-ready', reapply);
        this.registerDomEvent(wv, 'did-finish-load', reapply);
        this.registerDomEvent(wv, 'ipc-message', (evt) => {
          if (evt.channel !== 'dnarts:pinch') return;
          const tabGroup = wv.closest('.workspace-tabs');
          this.handlePinch(evt.args?.[0], tabGroup);
        });
      }
      this.applyCssToWebview(wv, css);
    }
  }

  async applyCssToWebview(wv, css) {
    if (!wv || typeof wv.insertCSS !== 'function' || typeof wv.removeInsertedCSS !== 'function') return;
    const prevKey = this.webviewCssKeys.get(wv);
    if (prevKey) {
      this.webviewCssKeys.delete(wv);
      try {
        await wv.removeInsertedCSS(prevKey);
      } catch {}
    }
    if (!css) return;
    try {
      const key = await wv.insertCSS(css);
      if (key) this.webviewCssKeys.set(wv, key);
    } catch {}
  }

  clearAllWebviews() {
    if (this.webviewRaf) {
      cancelAnimationFrame(this.webviewRaf);
      this.webviewRaf = 0;
    }
    for (const wv of document.querySelectorAll('webview')) {
      const prevKey = this.webviewCssKeys.get(wv);
      if (prevKey && typeof wv.removeInsertedCSS === 'function') {
        this.webviewCssKeys.delete(wv);
        try {
          wv.removeInsertedCSS(prevKey);
        } catch {}
      }
    }
  }

  apply() {
    const body = document.body;
    const active = this.isDnartsActive();

    for (const cls of ALL_CLASSES) body.classList.remove(cls);

    if (!active) {
      body.style.removeProperty('--dnarts-line-width');
      body.style.removeProperty('--dnarts-text-ink');
      body.style.removeProperty('--dnarts-text-mid');
      body.style.removeProperty('--dnarts-brightness-light');
      body.style.removeProperty('--dnarts-brightness-dark');
      return;
    }

    body.classList.add(
      this.settings.palette,
      this.settings.typography,
      this.settings.hebrewFont,
      this.settings.hebrewScale
    );
    if (this.settings.rounded) body.classList.add('dnarts-rounded');
    if (this.settings.noHeadingRules) body.classList.add('dnarts-no-heading-rules');
    body.style.setProperty('--dnarts-line-width', `${this.settings.lineWidth}px`);
    body.style.setProperty('--dnarts-focus-width', `${this.settings.focusWidth}px`);
    body.style.setProperty('--dnarts-focus-width-html', `${this.settings.focusWidthHtml}px`);
    this.applyBrightness();
  }

  async saveAndApply() {
    await this.saveData(this.settings);
    this.sync();
  }

  onunload() {
    this.exitFocusMode();
    this.clearAllWebviews();
    const body = document.body;
    for (const cls of ALL_CLASSES) body.classList.remove(cls);
    body.style.removeProperty('--dnarts-line-width');
    body.style.removeProperty('--dnarts-focus-width');
    body.style.removeProperty('--dnarts-focus-width-html');
    body.style.removeProperty('--dnarts-text-ink');
    body.style.removeProperty('--dnarts-text-mid');
    body.style.removeProperty('--dnarts-brightness-light');
    body.style.removeProperty('--dnarts-brightness-dark');
  }
};
