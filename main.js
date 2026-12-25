'use strict';

const { Plugin, PluginSettingTab, Setting, Menu, Notice, setIcon, Platform, Scope } = require('obsidian');

// Read only the lesson's CSS rules in its own renderer. Never interpolate
// document data into the script or modify the lesson's DOM or files.
function lessonForegroundRules() {
  const root = document.documentElement;
  if (!root.hasAttribute('data-qa-theme') ||
      !getComputedStyle(root).getPropertyValue('--paper').trim()) return '';
  const scoped = typeof CSSScopeRule !== 'undefined';
  const token = /var\(--[\w-]+\)|#[a-f\d]{3,8}\b|\brgb\([^()]+\)/gi;
  const mix = color => 'color-mix(in srgb, ' + color + ' var(--dnarts-lesson-level), var(--paper))';
  // Chromium serializes the remaining sides of a variable border as
  // empty longhands after a single edge is overridden. Recover only the
  // missing color using the lesson palette. Never rewrite widths or fills.
  function sideColor(selector) {
    if (/\.(correct|good)\b/.test(selector)) return '--green';
    if (/\.(wrong|miss)\b/.test(selector)) return '--red';
    if (/\[aria-pressed="true"\]|\.is-merge\b/.test(selector)) return '--blue';
    if (/:hover\b|\.(hero|vis-study|wip-card)\b|#qa-he-dictionary\b/.test(selector)) return '--rule';
    if (/\.qz-plate\b/.test(selector)) return '--qz-l';
    if (/#pgCover\b/.test(selector)) return '--swiss-rule';
    return '--line';
  }
  function mirror(rules) {
    let css = '';
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule) {
        const inner = mirror(rule.cssRules);
        if (inner) css += (rule instanceof CSSMediaRule ? '@media ' : '@supports ') +
          rule.conditionText + '{' + inner + '}';
        continue;
      }
      if (!(rule instanceof CSSStyleRule)) continue;
      let body = '';
      // CSSOM longhands are empty for shorthands containing var().
      for (const declaration of rule.style.cssText.split(';')) {
        const colon = declaration.indexOf(':');
        const prop = declaration.slice(0, colon).trim();
        if (!/^(?:color|border(?:-(?:left|right|top|bottom|block|inline)(?:-start|-end)?)?(?:-color)?|outline(?:-color)?|box-shadow|text-decoration-color|column-rule(?:-color)?)$/.test(prop)) continue;
        const value = declaration.slice(colon + 1).trim();
        if (/^border-(left|right|top|bottom)-color$/.test(prop) &&
            (!value || value === '!important')) {
          const color = 'var(' + sideColor(rule.selectorText) + ')';
          body += prop + ':' + mix(color) + (value ? ' !important' : '') + ';';
          continue;
        }
        if (!value || /[{}"'\\]|url\(|image\(/i.test(value)) continue;
        // Keep cascade resets, transparent borders and inherited currentColor.
        const dim = value.replace(token, mix);
        body += prop + ':' + dim + ';';
      }
      if (!body) continue;
      // In @scope a bare html ancestor would match only descendants of
      // the root. Mark it explicitly without changing specificity.
      const selector = scoped ? rule.selectorText.replace(
        /(^|,\s*)(html|:root)(?![\w-])/gi, '$1$2:where(:scope)'
      ) : rule.selectorText;
      css += selector + '{' + body + '}\n';
    }
    return css;
  }
  let css = '';
  for (const sheet of document.styleSheets) {
    if (sheet.disabled) continue;
    try {
      const rules = mirror(sheet.cssRules);
      css += sheet.media.mediaText ? '@media ' + sheet.media.mediaText + '{' + rules + '}' : rules;
    } catch { /* Cross-origin stylesheets are not readable. */ }
  }
  // Electron can place inserted sheets before the lesson. Scope proximity
  // breaks specificity ties without overriding more specific lesson states.
  return css && scoped ? '@scope (:root) {\n' + css + '}' : css;
}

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

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6];
const defaultPercent = level => level === 'title' ? 50 : 100;
function headingPercent(value, level) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(30, Math.min(200, Math.round(value)))
    : defaultPercent(level);
}
function headingSizes(saved) {
  return HEADING_LEVELS.map(level => headingPercent(saved?.[level - 1], level));
}

const DEFAULT_SETTINGS = {
  headingSizes: headingSizes(),
  inlineTitleSize: defaultPercent('title'),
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
  agentDocuments: true,
  pinchFocus: true,
  dblclickFocus: true,
  swipeFocus: true,
  swipeDeadzone: 40,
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

const clampDeadzone = (v) =>
  Number.isFinite(Number(v)) ? Math.max(10, Math.min(120, Math.round(Number(v) / 5) * 5)) : 40;

class DnartsControlSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  renderHeadingSizes(container) {
    const plugin = this.plugin;
    const controls = [];
    new Setting(container).setName('Heading sizes').setHeading();
    const all = new Setting(container)
      .setName('File name and Markdown headings')
      .setDesc('The file name above a note defaults to 50%. H1–H6 keep their original sizes.');
    const update = async (percent, only) => {
      for (const { level, slider, label } of controls) {
        if (only !== undefined && level !== only) continue;
        const value = headingPercent(percent, level);
        if (level === 'title') plugin.settings.inlineTitleSize = value;
        else plugin.settings.headingSizes[level - 1] = value;
        if (slider.getValue() !== value) slider.setValue(value);
        if (label) label.textContent = value + '%';
        slider.sliderEl.setAttribute('aria-valuetext', value + '%');
      }
      plugin.applyHeadingSizes(plugin.isDnartsActive());
      await plugin.saveData(plugin.settings);
    };
    all.addButton(button => button.setButtonText('Defaults')
      .setTooltip('Reset the file name to 50% and H1–H6 to 100%')
      .onClick(() => update()));
    all.addButton(button => button.setButtonText('100%')
      .setTooltip('Restore all original Dnarts sizes including the file name')
      .onClick(() => update(100)));
    for (const level of ['title', ...HEADING_LEVELS]) {
      const name = level === 'title' ? 'File name' : 'H' + level;
      const value = level === 'title' ? plugin.settings.inlineTitleSize : plugin.settings.headingSizes[level - 1];
      const row = new Setting(container).setName(name);
      row.settingEl.addClass('dnarts-heading-control');
      row.addSlider(slider => {
        // Newer versions of Obsidian already render the numeric slider value.
        let label;
        if (!row.controlEl.querySelector('.slider-value')) {
          label = row.controlEl.createSpan({ cls: 'dnarts-control-value', text: value + '%' });
          row.controlEl.prepend(label);
        }
        slider.setLimits(30, 200, 1).setValue(value);
        slider.sliderEl.setAttribute('aria-label', name + ' size');
        slider.sliderEl.setAttribute('aria-valuetext', value + '%');
        slider.onChange(percent => update(percent, level));
        controls.push({ level, slider, label });
      });
      row.addExtraButton(button => button.setIcon('rotate-ccw')
        .setTooltip('Reset ' + name + ' to ' + defaultPercent(level) + '%')
        .onClick(() => update(undefined, level)));
    }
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

    addBrightness('light', 'Text Brightness (Light Mode)', 'Adjust text, media and lesson line brightness in Light mode (30%–100%). Backgrounds stay unchanged.');
    addBrightness('dark', 'Text Brightness (Dark Mode)', 'Adjust text, media and lesson line brightness in Dark mode (30%–100%). Backgrounds stay unchanged.');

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

    this.renderHeadingSizes(containerEl);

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

    new Setting(containerEl)
      .setName('Two-finger Swipe to Switch Panes')
      .setDesc('While in Focus Mode, swipe horizontally with two fingers to move left/right between isolated panes in fixed spatial order.')
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.swipeFocus).onChange(async (value) => {
          this.plugin.settings.swipeFocus = value;
          await this.plugin.saveData(this.plugin.settings);
        });
      });

    const deadzoneSetting = new Setting(containerEl)
      .setName('Swipe Deadzone (px)')
      .setDesc('Horizontal distance ignored before a two-finger swipe starts moving or switching panes (10–120px, default 40px). Higher = less accidental switching.');
    const deadzoneVal = deadzoneSetting.controlEl.createSpan({ cls: 'dnarts-control-value' });
    deadzoneVal.textContent = this.plugin.settings.swipeDeadzone + 'px';
    deadzoneSetting.addSlider((sl) => {
      sl.setLimits(10, 120, 5)
        .setValue(this.plugin.settings.swipeDeadzone)
        .onChange(async (value) => {
          this.plugin.settings.swipeDeadzone = clampDeadzone(value);
          deadzoneVal.textContent = this.plugin.settings.swipeDeadzone + 'px';
          await this.plugin.saveData(this.plugin.settings);
        });
    });

    if (Platform.isDesktopApp) {
      new Setting(containerEl).setName('Agent Client').setHeading();
      new Setting(containerEl)
        .setName('HTML and PDF attachments and quotes')
        .setDesc('Use @ to attach files. Hold Cmd or Ctrl to select several. Quote selected text from Vault HTML Browser or a PDF in your chat draft.')
        .addToggle(toggle => toggle.setValue(this.plugin.settings.agentDocuments).onChange(async enabled => {
          this.plugin.settings.agentDocuments = enabled;
          this.plugin.agentDocuments?.refresh();
          await this.plugin.saveData(this.plugin.settings);
        }));
    }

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
      headingSizes: headingSizes(saved.headingSizes),
      inlineTitleSize: headingPercent(saved.inlineTitleSize, 'title'),
      brightnessLight: clampBrightness(saved.brightnessLight ?? DEFAULT_SETTINGS.brightnessLight),
      brightnessDark: clampBrightness(saved.brightnessDark ?? DEFAULT_SETTINGS.brightnessDark),
      lineWidth: clampLineWidth(saved.lineWidth ?? DEFAULT_SETTINGS.lineWidth),
      focusWidth: clampFocusWidth(saved.focusWidth ?? DEFAULT_SETTINGS.focusWidth),
      swipeDeadzone: clampDeadzone(saved.swipeDeadzone ?? DEFAULT_SETTINGS.swipeDeadzone),
      focusWidthHtml: Number.isFinite(Number(saved.focusWidthHtml))
        ? Math.max(400, Math.min(1000, Math.round(Number(saved.focusWidthHtml) / 100) * 100))
        : DEFAULT_SETTINGS.focusWidthHtml,
    };

    this.webviewCssKeys = new WeakMap();
    this.lessonRules = new WeakMap();
    this.pendingStyles = new WeakMap();
    this.watchedWebviews = new WeakSet();
    this.webviewTimer = 0;
    this.focusedTabGroup = null;
    this.focusParents = new Set();
    this.focusPanesOrder = [];
    this.pinchCooldown = 0;
    this.pinchAccum = 0;
    this.swipeAccumX = 0;
    this.swipeCooldown = 0;
    this.swipeResetTimer = 0;
    this.swipeLocked = false;
    this.swipeUnlockTimer = 0;

    this.addSettingTab(new DnartsControlSettingTab(this.app, this));
    this.buildStatusBar();
    this.registerCommands();
    this.registerFocusGestures();
    if (Platform.isDesktopApp) this.agentDocuments = new AgentDocuments(this);

    this.registerEvent(this.app.workspace.on('css-change', () => this.sync()));
    this.registerEvent(this.app.workspace.on('layout-change', () => {
      if (this.focusedTabGroup) {
        if (!this.focusedTabGroup.isConnected) this.exitFocusMode();
        else this.updateFocusParents(this.focusedTabGroup);
      }
      this.scheduleWebviews();
    }));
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

    // Spatial pane indicator dots (shown only during Focus Mode)
    this.dotsWrap = this.item.createSpan({ cls: 'dnarts-control-dots' });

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
    this.addCommand({
      id: 'focus-next-pane',
      name: 'Focus Mode: Next pane (right)',
      callback: () => this.stepFocusPane(1),
    });
    this.addCommand({
      id: 'focus-prev-pane',
      name: 'Focus Mode: Previous pane (left)',
      callback: () => this.stepFocusPane(-1),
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

  hasHorizontalScroll(target) {
    let el = target instanceof Element ? target : null;
    while (el && el !== document.body) {
      if (el.scrollWidth > el.clientWidth + 4) {
        const overflowX = getComputedStyle(el).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  resetSwipeOffset() {
    this.swipeAccumX = 0;
    document.body.classList.remove('dnarts-swiping');
    document.body.style.setProperty('--dnarts-swipe-x', '0px');
  }

  handleHorizontalSwipe(deltaX, deltaY, target) {
    if (!this.settings.swipeFocus || !this.focusedTabGroup) return false;
    if (this.focusPanesOrder.length < 2) return false;
    if (document.querySelector('.modal-container, .menu')) return false;
    if (target && this.hasHorizontalScroll(target)) return false;

    const dx = Number(deltaX);
    const dy = Number(deltaY);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;

    const now = Date.now();
    // Gesture latch: after switching, ignore the rest of this flick's momentum
    // until horizontal wheel events pause for 160ms.
    if (this.swipeLocked) {
      clearTimeout(this.swipeUnlockTimer);
      this.swipeUnlockTimer = setTimeout(() => {
        this.swipeLocked = false;
      }, 160);
      return true;
    }
    if (now < this.swipeCooldown) return true;

    // Strict horizontal dominance so vertical/diagonal reading scroll is never hijacked
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (absY > absX * 0.38) {
      if (this.swipeAccumX !== 0) {
        clearTimeout(this.swipeResetTimer);
        this.resetSwipeOffset();
      }
      return false;
    }
    if (absX < 8 || absX < absY * 2.6) return false;

    // Reset accumulated distance if user reverses horizontal direction mid-gesture
    if (this.swipeAccumX !== 0 && Math.sign(dx) !== Math.sign(this.swipeAccumX)) {
      this.swipeAccumX = 0;
    }
    this.swipeAccumX += dx;

    // Configurable deadzone: stay completely still until horizontal movement crosses DEADZONE
    const DEADZONE = clampDeadzone(this.settings.swipeDeadzone);
    const snapThreshold = DEADZONE + 75;
    const flickDelta = Math.max(25, Math.round(DEADZONE * 0.9));
    const flickMinAccum = DEADZONE + 35;
    const absAccum = Math.abs(this.swipeAccumX);
    if (absAccum > DEADZONE) {
      const effective = Math.sign(this.swipeAccumX) * (absAccum - DEADZONE);
      const previewOffset = Math.max(-72, Math.min(72, -effective * 0.85));
      document.body.classList.add('dnarts-swiping');
      document.body.style.setProperty('--dnarts-swipe-x', `${previewOffset.toFixed(1)}px`);
    }

    clearTimeout(this.swipeResetTimer);
    this.swipeResetTimer = setTimeout(() => {
      this.resetSwipeOffset();
    }, 170);

    // Snap on either deliberate horizontal travel or strong flick
    const flickRight = dx >= flickDelta && this.swipeAccumX >= flickMinAccum;
    const flickLeft = dx <= -flickDelta && this.swipeAccumX <= -flickMinAccum;
    if (this.swipeAccumX >= snapThreshold || flickRight) {
      clearTimeout(this.swipeResetTimer);
      this.swipeCooldown = now + 650;
      this.swipeLocked = true;
      clearTimeout(this.swipeUnlockTimer);
      this.swipeUnlockTimer = setTimeout(() => {
        this.swipeLocked = false;
      }, 160);
      this.stepFocusPane(1, true);
      return true;
    }
    if (this.swipeAccumX <= -snapThreshold || flickLeft) {
      clearTimeout(this.swipeResetTimer);
      this.swipeCooldown = now + 650;
      this.swipeLocked = true;
      clearTimeout(this.swipeUnlockTimer);
      this.swipeUnlockTimer = setTimeout(() => {
        this.swipeLocked = false;
      }, 160);
      this.stepFocusPane(-1, true);
      return true;
    }
    return absAccum > DEADZONE;
  }

  stepFocusPane(dir, animate = false) {
    if (!this.focusedTabGroup) return;
    if (this.focusPanesOrder.length < 2) return;
    const idx = this.focusPanesOrder.indexOf(this.focusedTabGroup);
    if (idx < 0) return;
    const len = this.focusPanesOrder.length;
    const nextIdx = (idx + dir + len) % len;
    if (nextIdx === idx) {
      this.resetSwipeOffset();
      return;
    }
    const nextPane = this.focusPanesOrder[nextIdx];
    if (nextPane && nextPane.isConnected) {
      this.swipeAccumX = 0;
      if (animate) {
        // Place incoming pane slightly off-center in the swipe direction, then ease smoothly to 0px
        document.body.classList.add('dnarts-swiping');
        document.body.style.setProperty('--dnarts-swipe-x', `${dir > 0 ? 44 : -44}px`);
        this.setFocusPane(nextPane);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            document.body.classList.remove('dnarts-swiping');
            document.body.style.setProperty('--dnarts-swipe-x', '0px');
          });
        });
      } else {
        this.resetSwipeOffset();
        this.setFocusPane(nextPane);
      }
    }
  }

  renderPaneDots() {
    if (!this.dotsWrap) return;
    this.dotsWrap.empty();
    if (!this.focusedTabGroup || this.focusPanesOrder.length < 2) return;
    this.focusPanesOrder.forEach((pane, idx) => {
      const dot = this.dotsWrap.createEl('button', {
        cls: 'dnarts-control-pane-dot' + (pane === this.focusedTabGroup ? ' is-active' : ''),
        attr: {
          type: 'button',
          'aria-label': `Switch to pane ${idx + 1}`,
          title: `Pane ${idx + 1} of ${this.focusPanesOrder.length}`,
        },
      });
      dot.addEventListener('click', () => {
        if (pane.isConnected) this.setFocusPane(pane);
      });
    });
  }

  registerFocusGestures() {
    // Trackpad pinch-out (ctrlKey + deltaY < 0) expands pane under cursor;
    // pinch-in (ctrlKey + deltaY > 0) restores all panes.
    // Two-finger horizontal swipe while in Focus Mode switches between panes in fixed left-to-right order.
    this.registerDomEvent(window, 'wheel', (evt) => {
      if (evt.ctrlKey) {
        if (!this.settings.pinchFocus) return;
        const tabGroup = evt.target instanceof Element ? evt.target.closest('.workspace-tabs') : null;
        if (this.handlePinch(evt.deltaY, tabGroup)) {
          evt.preventDefault();
        }
        return;
      }
      if (this.focusedTabGroup && this.settings.swipeFocus) {
        if (this.handleHorizontalSwipe(evt.deltaX, evt.deltaY, evt.target)) {
          evt.preventDefault();
        }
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

  // Only the path to the selected tab group affects the focus layout.
  // Track it on pane changes, including when a split is moved or removed.
  updateFocusParents(pane) {
    const parents = new Set();
    for (let el = pane?.parentElement; el; el = el.parentElement) {
      if (el.matches('.workspace-split, .workspace-tabs')) parents.add(el);
    }
    for (const el of this.focusParents) {
      if (!parents.has(el)) el.classList.remove('dnarts-focus-parent');
    }
    for (const el of parents) {
      if (!this.focusParents.has(el)) el.classList.add('dnarts-focus-parent');
    }
    this.focusParents = parents;
  }

  setFocusPane(tabGroup) {
    if (!tabGroup) return;
    if (!this.focusedTabGroup) {
      // Snapshot currently visible tab groups left-to-right so spatial order never shifts
      const visible = [...document.querySelectorAll('.workspace-tabs')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 40;
        })
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      this.focusPanesOrder = visible.includes(tabGroup) ? visible : [tabGroup];
    } else if (!this.focusPanesOrder.includes(tabGroup)) {
      this.focusPanesOrder.push(tabGroup);
    }

    if (this.focusedTabGroup && this.focusedTabGroup !== tabGroup) {
      this.focusedTabGroup.classList.remove('dnarts-focus-pane');
    }
    this.focusedTabGroup = tabGroup;
    this.updateFocusParents(tabGroup);
    tabGroup.classList.add('dnarts-focus-pane');
    document.body.classList.add('dnarts-focus-mode');
    document.body.style.setProperty('--dnarts-focus-width', `${this.settings.focusWidth}px`);
    document.body.style.setProperty('--dnarts-focus-width-html', `${this.settings.focusWidthHtml}px`);
    if (this.focusBtn) {
      this.focusBtn.classList.add('is-active');
      this.focusBtn.empty();
      setIcon(this.focusBtn, 'minimize-2');
      this.focusBtn.title = 'Restore all panes (Esc or pinch in)';
    }
    this.renderPaneDots();
    this.scheduleWebviews();
  }

  exitFocusMode() {
    clearTimeout(this.swipeResetTimer);
    clearTimeout(this.swipeUnlockTimer);
    this.swipeLocked = false;
    this.resetSwipeOffset();
    if (this.focusedTabGroup) {
      this.focusedTabGroup.classList.remove('dnarts-focus-pane');
      this.focusedTabGroup = null;
    }
    this.focusPanesOrder = [];
    this.updateFocusParents(null);
    document.body.querySelectorAll('.dnarts-focus-pane').forEach((el) => el.classList.remove('dnarts-focus-pane'));
    document.body.classList.remove('dnarts-focus-mode');
    if (this.focusBtn) {
      this.focusBtn.classList.remove('is-active');
      this.focusBtn.empty();
      setIcon(this.focusBtn, 'maximize-2');
      this.focusBtn.title = 'Focus active pane (or pinch out on trackpad)';
    }
    this.renderPaneDots();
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
    body.style.setProperty('--dnarts-media-brightness', String(value / 100));
    body.classList.toggle('dnarts-media-dim', value < 100);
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

  buildWebviewBrightnessCSS(rules = '') {
    const parts = [];
    const isLight = this.mode === 'light';
    const value = isLight ? this.settings.brightnessLight : this.settings.brightnessDark;
    if (this.isDnartsActive() && value !== 100) {
      const ink = this.resolveCssColor(document.body.style.getPropertyValue('--dnarts-text-ink') || 'var(--dnarts-ink)');
      const mid = this.resolveCssColor(document.body.style.getPropertyValue('--dnarts-text-mid') || 'var(--dnarts-mid)');
      const mediaRatio = (value / 100).toFixed(2);
      if (ink && mid) {
        if (rules) {
          parts.push(':root { --dnarts-lesson-level: ' + value + '%; }\n' + rules);
        } else {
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
        parts.push(`
img,
svg,
canvas,
video,
object,
embed {
  filter: brightness(${mediaRatio}) !important;
}
button svg,
.sb-btn svg {
  filter: none !important;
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
    if (this.webviewTimer) return;
    // Animation frames pause when Obsidian is hidden during a plugin reload.
    this.webviewTimer = setTimeout(() => {
      this.webviewTimer = 0;
      this.syncWebviews();
    }, 16);
  }

  syncWebviews() {
    const css = this.buildWebviewBrightnessCSS();
    const webviews = document.querySelectorAll('webview');
    for (const wv of webviews) {
      if (!this.watchedWebviews.has(wv)) {
        this.watchedWebviews.add(wv);
        const reapply = () => {
          this.lessonRules.delete(wv);
          this.applyCssToWebview(wv, this.buildWebviewBrightnessCSS());
        };
        this.registerDomEvent(wv, 'dom-ready', reapply);
        this.registerDomEvent(wv, 'did-finish-load', reapply);
        this.registerDomEvent(wv, 'ipc-message', (evt) => {
          if (evt.channel === 'dnarts:pinch') {
            const tabGroup = wv.closest('.workspace-tabs');
            this.handlePinch(evt.args?.[0], tabGroup);
          } else if (evt.channel === 'dnarts:hswipe') {
            this.handleHorizontalSwipe(evt.args?.[0], evt.args?.[1], null);
          }
        });
      }
      this.applyCssToWebview(wv, css);
    }
  }

  async applyCssToWebview(wv, css) {
    if (!wv || typeof wv.insertCSS !== 'function' || typeof wv.removeInsertedCSS !== 'function') return;
    const ticket = {};
    this.pendingStyles.set(wv, ticket);
    const current = () => this.pendingStyles.get(wv) === ticket;
    try {
      const url = wv.getURL?.() || '';
      if (css && css.includes("--ink:") && /^https:\/\/v-[a-f0-9]+\.invalid\//i.test(url) && wv.executeJavaScript) {
        let entry = this.lessonRules.get(wv);
        if (!entry || entry.url !== url) {
          const read = wv.executeJavaScript('(' + lessonForegroundRules.toString() + ')()');
          entry = { url, rules: Promise.race([
            read.catch(() => ''),
            new Promise(resolve => setTimeout(() => resolve(''), 2500))
          ]) };
          this.lessonRules.set(wv, entry);
        }
        const rules = await entry.rules;
        if (!current() || wv.getURL() !== url) return;
        if (typeof rules === 'string' && rules) css = this.buildWebviewBrightnessCSS(rules);
      }
    } catch { /* Keep the existing text and media fallback. */ }
    if (!current()) return;
    const previous = this.webviewCssKeys.get(wv);
    try {
      const key = css ? await wv.insertCSS(css) : null;
      if (!current()) {
        if (key) await wv.removeInsertedCSS(key);
        return;
      }
      if (key) this.webviewCssKeys.set(wv, key);
      else this.webviewCssKeys.delete(wv);
      if (previous) await wv.removeInsertedCSS(previous);
    } catch { /* A closing webview no longer accepts CSS. */ }
  }

  clearAllWebviews() {
    this.pendingStyles = new WeakMap();
    if (this.webviewTimer) {
      clearTimeout(this.webviewTimer);
      this.webviewTimer = 0;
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

  applyHeadingSizes(active) {
    const { body } = document;
    body.classList.toggle('dnarts-heading-sizes', active);
    if (active) body.style.setProperty('--dnarts-title-scale', String(this.settings.inlineTitleSize / 100));
    else body.style.removeProperty('--dnarts-title-scale');
    for (const level of HEADING_LEVELS) {
      const key = '--dnarts-h' + level + '-scale';
      if (active) body.style.setProperty(key, String(this.settings.headingSizes[level - 1] / 100));
      else body.style.removeProperty(key);
    }
  }

  apply() {
    const body = document.body;
    const active = this.isDnartsActive();
    this.applyHeadingSizes(active);

    for (const cls of ALL_CLASSES) body.classList.remove(cls);

    if (!active) {
      body.classList.remove('dnarts-media-dim');
      body.style.removeProperty('--dnarts-line-width');
      body.style.removeProperty('--dnarts-focus-width');
      body.style.removeProperty('--dnarts-focus-width-html');
      body.style.removeProperty('--dnarts-text-ink');
      body.style.removeProperty('--dnarts-text-mid');
      body.style.removeProperty('--dnarts-media-brightness');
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
    this.applyHeadingSizes(false);
    this.agentDocuments?.destroy();
    this.exitFocusMode();
    this.clearAllWebviews();
    const body = document.body;
    body.classList.remove('dnarts-media-dim');
    for (const cls of ALL_CLASSES) body.classList.remove(cls);
    body.style.removeProperty('--dnarts-line-width');
    body.style.removeProperty('--dnarts-focus-width');
    body.style.removeProperty('--dnarts-focus-width-html');
    body.style.removeProperty('--dnarts-text-ink');
    body.style.removeProperty('--dnarts-text-mid');
    body.style.removeProperty('--dnarts-media-brightness');
    body.style.removeProperty('--dnarts-brightness-light');
    body.style.removeProperty('--dnarts-brightness-dark');
  }
};

// Desktop-only Agent Client integration. Bundled alongside the theme controls.
const HTML = 'vault-html-browser-view';
const TITLE = 'Добавить выделение в черновик Agent Client';
const docFile = f => /^(?:html?|pdf)$/i.test(f?.extension || '');
const inputSelector = 'textarea.agent-client-chat-input-textarea';
const itemSelector = '.agent-client-mention-dropdown-item';
const notify = msg => new Notice(msg);

// Shared by the connected sidebars. Do not inspect paths until the first search,
// and keep only HTML/PDF file references (no contents or persistent index).
function documentIndex(vault) {
  let files;
  const refs = [];
  function update(file, deleted = false) {
    if (!files) return;
    // A single folder event can represent an entire subtree.
    if (Array.isArray(file.children)) { files = undefined; return; }
    if (!deleted && docFile(file)) files.add(file);
    else files.delete(file);
  }
  return {
    list() {
      if (!files) {
        files = new Set(vault.getFiles().filter(docFile));
        if (!refs.length) {
          refs.push(vault.on('create', file => update(file)));
          refs.push(vault.on('rename', file => update(file)));
          refs.push(vault.on('delete', file => update(file, true)));
        }
      }
      return files;
    },
    clear() {
      for (const ref of refs) vault.offref(ref);
      refs.length = 0;
      files = undefined;
    }
  };
}

// Limit the extra search results to the picker. Agent Client's separate resolver
// for @[[note]] must keep its Markdown-only index, especially for binary PDFs.
function searchWithDocuments(service, documents) {
  const search = service.searchNotes;
  const original = Object.getOwnPropertyDescriptor(service, 'searchNotes');
  let active = true;
  const wrapper = function (query) {
    // Another extension may wrap this method after us and restore it later.
    if (!active) return search.call(this, query);
    const copy = Object.create(service);
    copy.files = [...service.getAllFiles(), ...documents.list()];
    copy.convertToMetadata = file => {
      const meta = service.convertToMetadata(file);
      return docFile(file) ? { ...meta, name: file.name } : meta;
    };
    return search.call(copy, query);
  };
  service.searchNotes = wrapper;
  return () => {
    active = false;
    if (service.searchNotes !== wrapper) return;
    if (original) Object.defineProperty(service, 'searchNotes', original);
    else delete service.searchNotes;
  };
}

function chooseFile(event, row, view, vault) {
  if (!row) return;
  const path = row.querySelector('.agent-client-mention-dropdown-item-path')?.textContent;
  if (!path || !/\.(?:html?|pdf)$/i.test(path)) return;
  const name = row.querySelector('.agent-client-mention-dropdown-item-name')?.textContent;
  if (name !== path.split('/').pop()) return;
  const input = row.closest('.agent-client-chat-input-container')?.querySelector(inputSelector);
  if (!input) return;
  const end = input.selectionStart, before = input.value.slice(0, end);
  const match = /@(?:\[\[[^\]\n@]*|[^\s@\[\]]*)$/.exec(before);
  if (!match) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const file = vault.getFileByPath(path);
  if (!docFile(file) || file.name !== name) return notify('Файл перемещён. Повторите поиск.');
  const draft = view.getInputState();
  if (!draft || !Array.isArray(draft.files) || draft.text !== input.value) {
    return notify('Черновик изменился. Повторите выбор.');
  }
  const full = vault.adapter.getFullPath?.(file.path);
  if (!full) return notify('Не удалось получить локальный путь.');
  const files = draft.files.slice();
  if (!files.some(f => f.kind === 'file' && f.path === full)) {
    if (files.length >= 10) return notify('В Agent Client можно прикрепить до 10 файлов.');
    files.push({
      id: crypto.randomUUID(), kind: 'file', name: file.name,
      path: full, size: file.stat.size,
      mimeType: /^pdf$/i.test(file.extension) ? 'application/pdf' : 'text/html'
    });
  }
  // With Cmd/Ctrl-click the same native list stays open for the next pick.
  if (event.type === 'click' && (event.metaKey || event.ctrlKey)) {
    view.setInputState({ ...draft, files });
    input.focus({ preventScroll: true });
    input.setSelectionRange(end, end);
    return;
  }
  const text = before.slice(0, match.index) + input.value.slice(end);
  // Let the native picker handle closing and keep its keyboard scope in sync.
  const win = input.ownerDocument.defaultView;
  const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(input, text);
  input.setSelectionRange(match.index, match.index);
  input.dispatchEvent(new win.Event('input', { bubbles: true }));
  view.setInputState({ ...draft, text, files });
  input.focus({ preventScroll: true });
  input.setSelectionRange(match.index, match.index);
}

function connect(view, vault, keymap, documents) {
  const service = view.vaultService;
  const root = view.getContainerEl?.();
  if (!root || !service?.searchNotes || !service.getAllFiles || !service.convertToMetadata ||
      !view.getInputState || !view.setInputState) return null;
  const win = root.ownerDocument?.defaultView;
  if (!win || !vault.getFileByPath || !vault.adapter?.getFullPath) return null;
  const restore = searchWithDocuments(service, documents);
  const click = e => {
    const row = e.target?.closest?.(itemSelector);
    if (row && root.contains(row)) chooseFile(e, row, view, vault);
  };
  let enterPicked = false;
  const key = e => {
    if (e.isComposing || !['Enter','Tab'].includes(e.key) ||
        !e.target?.matches?.(inputSelector) || !root.contains(e.target)) return;
    if (!e.repeat) enterPicked = false;
    if (enterPicked && e.repeat && e.key === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const box = e.target.closest('.agent-client-chat-input-container');
    chooseFile(e, box?.querySelector(itemSelector + '.agent-client-selected'), view, vault);
    if (e.key === 'Enter' && e.defaultPrevented) enterPicked = true;
  };
  // Obsidian dispatches the picker's key bindings before DOM listeners.
  // Only nest a scope while this input and its native menu are both active.
  let scope, input, box;
  const pop = () => {
    if (scope) keymap.popScope(scope);
    scope = null;
  };
  const sync = () => {
    if (!box?.querySelector('.agent-client-mention-dropdown') ||
        input !== root.ownerDocument.activeElement || !keymap?.getActiveScope || !Scope) {
      pop();
      return;
    }
    if (scope) return;
    scope = new Scope(keymap.getActiveScope());
    scope.register(null, null, e => {
      if (e.target !== input || !['Enter', 'Tab'].includes(e.key)) return;
      key(e);
      if (e.defaultPrevented) return false;
    });
    keymap.pushScope(scope);
  };
  const observer = new win.MutationObserver(sync);
  const blur = () => {
    observer.disconnect();
    pop();
    input = box = null;
  };
  const focus = () => {
    blur();
    const el = root.ownerDocument.activeElement;
    if (!root.contains(el) || !el?.matches?.(inputSelector)) return;
    input = el;
    box = input.closest('.agent-client-chat-input-container');
    if (!box) return;
    observer.observe(box, {childList: true});
    sync();
  };
  root.addEventListener('focusin', focus);
  root.addEventListener('focusout', blur);
  focus();
  win.addEventListener('click', click, true);
  win.addEventListener('keydown', key, true);
  return () => {
    root.removeEventListener('focusin', focus);
    root.removeEventListener('focusout', blur);
    blur();
    win.removeEventListener('click', click, true);
    win.removeEventListener('keydown', key, true);
    restore();
  };
}

function pdfSelection(view) {
  const root = view.contentEl;
  const s = root.ownerDocument.getSelection();
  if (!s?.rangeCount || s.isCollapsed) return;
  const r = s.getRangeAt(0);
  const page = node => {
    if (!root.contains(node)) return;
    const el = node.nodeType === 1 ? node : node.parentElement;
    return Number(el?.closest('.page[data-page-number]')?.dataset.pageNumber);
  };
  const first = page(r.startContainer), last = page(r.endContainer);
  if (!(first > 0 && last >= first)) return;
  return { text: s.toString(), pages: first === last ? String(first) : first + '–' + last };
}

async function htmlSelection(view) {
  const guest = view.guest, file = view.file;
  if (!guest?.isConnected || !view.ready) return;
  const url = new URL(guest.getURL());
  if (url.origin !== view.plugin.session?.origin) return;
  let path = decodeURIComponent(url.pathname.slice(1)).normalize('NFC');
  if (path.endsWith('/')) path += 'index.html';
  if (path !== file.path.normalize('NFC')) return;
  const text = await guest.executeJavaScript('window.getSelection()?.toString() || ""');
  if (guest === view.guest && file === view.file && guest.getURL() === url.href &&
      typeof text === 'string') return { text };
}

class AgentDocuments {
  constructor(owner) {
    this.owner = owner;
    this.app = owner.app;
    this.chats = new Map();
    this.documents = documentIndex(this.app.vault);
    this.actions = new Map();
    this.alive = true;
    const refresh = () => this.refresh();
    this.api = { version: 1, quote: (view, text) => this.quote(view, text) };
    owner.registerEvent(this.app.workspace.on('dnarts:agent-documents-api-v1', accept => {
      if (this.getRegistry()) accept(this.api);
    }));
    owner.addCommand({
      id: 'quote-selection', name: TITLE,
      checkCallback: checking => {
        const v = this.app.workspace.activeLeaf?.view;
        if (!this.getRegistry() || ![HTML, 'pdf'].includes(v?.getViewType())) return false;
        if (!checking) void this.quote(v);
        return true;
      }
    });
    owner.registerEvent(this.app.workspace.on('layout-change', refresh));
    owner.registerEvent(this.app.workspace.on('active-leaf-change', refresh));
    if (this.app.plugins?.on) owner.registerEvent(this.app.plugins.on('changed', refresh));
    this.app.workspace.onLayoutReady(refresh);
  }

  getRegistry() {
    const plugins = this.app.plugins?.plugins;
    // If the earlier standalone extension is enabled it owns these controls.
    if (!this.alive || !this.owner.settings.agentDocuments || plugins?.['agent-client-documents']) return;
    return plugins?.['agent-client']?.viewRegistry;
  }

  refresh() {
    if (!this.alive) return;
    const ws = this.app.workspace;
    const reg = this.getRegistry();
    if (reg !== this.registry) {
      this.unsubscribe?.();
      this.registry = reg;
      this.unsubscribe = reg?.subscribe?.(() => this.refresh());
      ws.trigger('dnarts:agent-documents-availability');
    }
    const chats = new Set((reg?.getAll?.() || []).filter(v => v.viewType === 'sidebar'));
    for (const [v, undo] of this.chats) {
      if (!chats.has(v)) { undo(); this.chats.delete(v); }
    }
    for (const v of chats) {
      if (this.chats.has(v)) continue;
      const undo = connect(v, this.app.vault, this.app.keymap, this.documents);
      if (undo) this.chats.set(v, undo);
    }
    if (!this.chats.size) this.documents.clear();
    const views = new Set(reg ? ws.getLeavesOfType('pdf').map(l => l.view) : []);
    for (const [v, button] of this.actions) {
      if (!views.has(v) || !button.parentNode) { button.remove(); this.actions.delete(v); }
    }
    for (const v of views) {
      if (this.actions.has(v) || !v.addAction) continue;
      const button = v.addAction('circle-help', TITLE, () => void this.quote(v));
      button.classList.add('dnarts-agent-quote');
      button.addEventListener('mousedown', e => e.preventDefault());
      this.actions.set(v, button);
    }
  }

  async quote(view, selection) {
    try {
      const file = view.file;
      if (!docFile(file) || !this.getRegistry()) return;
      const reg = this.getRegistry();
      const panes = () => reg.getAll().filter(v => v.viewType === 'sidebar');
      const pick = () => {
        const list = panes();
        return list.length === 1 ? list[0] : list.find(v => v === reg.getFocused?.());
      };
      let target = pick();
      let session = target?.getSessionId?.();
      const data = view.getViewType() === HTML
        ? (typeof selection === 'string' ? { text: selection } : await htmlSelection(view))
        : pdfSelection(view);
      if (reg !== this.getRegistry() || file !== view.file) return;
      if (!data?.text?.trim()) return notify(data?.pages || view.getViewType() === HTML
        ? 'Сначала выделите текст в документе.'
        : 'Выделите текст PDF. Если это скан, прикрепите файл через @.');
      // Capture the selection before opening a pane can move focus or collapse it.
      if (!target && !panes().length) {
        await this.app.plugins.plugins['agent-client'].activateView();
        for (let i=0; i<40 && this.getRegistry()===reg && !pick()?.getInputState?.(); i++)
          await new Promise(resolve => setTimeout(resolve, 50));
        if (this.getRegistry()!==reg || file!==view.file) return;
        target = pick();
        session = target?.getSessionId?.();
      }
      if (!target) return notify('Сначала выберите обычный чат Agent Client.');
      if (target.getSessionId?.() !== session || pick() !== target) {
        return notify('Чат изменился. Повторите выбор.');
      }
      const draft = target.getInputState();
      if (!draft) return notify('Чат ещё загружается.');
      // Prevent quoted @[[...]] literals from silently attaching additional notes.
      const source = file.path + (data.pages ? ', с. ' + data.pages : '');
      const quote = (source + '\n' + data.text.trim()).replace(/@\[\[/g, '@\u200b[[')
        .split(/\r?\n/).map(line => '> ' + line).join('\n');
      const text = draft.text + (draft.text ? '\n\n' : '') + quote + '\n\n';
      target.setInputState({ ...draft, text });
      const group = target.getContainerEl?.()?.closest('.workspace-tabs');
      if (this.owner.focusedTabGroup && group && group !== this.owner.focusedTabGroup)
        this.owner.setFocusPane(group);
      target.focus?.();
    } catch {
      notify('Не удалось добавить выделение. Проверьте просмотрщик и чат.');
    }
  }

  destroy() {
    this.alive = false;
    this.app.workspace.trigger('dnarts:agent-documents-availability');
    this.unsubscribe?.();
    this.registry = undefined;
    for (const undo of this.chats.values()) undo();
    for (const button of this.actions.values()) button.remove();
    this.chats.clear();
    this.documents.clear();
    this.actions.clear();
  }
}

/* nosourcemap */