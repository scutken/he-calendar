/**
 * 框架无关的三轴主题选择器 Web Component（<he-theme-picker>）。
 * 支持：
 * - 明暗切换（show-mode，默认开启）
 * - 质感切换：宣笺 / 瓷釉 / 墨印（show-texture，默认关闭，宿主可按需开启）
 * - 天象动效二态开关（show-motion，默认关闭，宿主可按需开启）
 * - 静态预设 + 四时流转（show-palette，默认开启）
 * - 24 节气按四季分组选定（show-solar-terms，默认开启，折叠收纳保持弹窗精巧）
 */

import { getDefaultThemeManager } from './manager.js';

const ICON_PALETTE = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`;
const ICON_SUN = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
const ICON_MOON = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
const ICON_MONITOR = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>`;

const PICKER_STYLES = `
:host {
  position: relative;
  display: inline-flex;
  align-items: center;
  font-family: var(--he-font-body, "LXGW WenKai", "PingFang SC", "Microsoft YaHei", sans-serif);
}

* {
  box-sizing: border-box;
}

.trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border-radius: var(--he-radius-sm, 8px);
  border: 1px solid transparent;
  background: transparent;
  color: var(--he-text, #1f2937);
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.trigger:hover,
.trigger.active {
  background-color: var(--he-hover-bg, rgba(0, 0, 0, 0.04));
  border-color: var(--he-primary, #A3D5E0);
}

.trigger:focus-visible,
.segment-btn:focus-visible,
.motion-row:focus-visible,
.option-item:focus-visible,
.solar-toggle:focus-visible,
.solar-btn:focus-visible {
  outline: 2px solid var(--he-ink, var(--he-primary, #2E6F7D));
  outline-offset: 2px;
}

.popover {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  width: min(232px, calc(100vw - 24px));
  max-height: min(80vh, 540px);
  overflow-y: auto;
  padding: 10px;
  border-radius: var(--he-radius-md, 12px);
  background: var(--he-panel-bg, #ffffff);
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  border: var(--he-border-width, 1px) solid var(--he-border, rgba(0, 0, 0, 0.08));
  box-shadow: var(--he-surface-highlight, 0 0 0 0 transparent), var(--he-shadow-md, 0 6px 18px rgba(0, 0, 0, 0.14));
  display: flex;
  flex-direction: column;
  gap: 6px;
  z-index: 1000;
}

.popover::-webkit-scrollbar {
  width: 4px;
}

.popover::-webkit-scrollbar-thumb {
  background: var(--he-scrollbar-thumb, rgba(0, 0, 0, 0.16));
  border-radius: 2px;
}

:host([align="left"]) .popover {
  right: auto;
  left: 0;
}

.popover[hidden] {
  display: none;
}

.segment-group {
  display: flex;
  gap: 3px;
  padding: 2px;
  border-radius: var(--he-radius-sm, 8px);
  background: var(--he-hover-bg, rgba(0, 0, 0, 0.04));
}

.segment-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 4px;
  border: none;
  border-radius: calc(var(--he-radius-sm, 8px) - 2px);
  background: transparent;
  color: var(--he-text-secondary, #6b7280);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
}

.segment-btn:hover {
  background: var(--he-active-bg, rgba(0, 0, 0, 0.06));
}

.segment-btn.active {
  background: var(--he-panel-bg, #ffffff);
  color: var(--he-ink, var(--he-accent-text, var(--he-primary, #2E6F7D)));
  font-weight: 600;
  box-shadow: var(--he-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.12));
}

.motion-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 5px 8px;
  border: none;
  border-radius: var(--he-radius-sm, 7px);
  background: transparent;
  color: var(--he-text, #1f2937);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.18s ease;
}

.motion-row:hover {
  background: var(--he-hover-bg, rgba(0, 0, 0, 0.04));
}

.motion-pill {
  position: relative;
  width: 32px;
  height: 18px;
  border-radius: 999px;
  background: var(--he-border-strong, rgba(0, 0, 0, 0.2));
  transition: background-color 0.2s ease;
  flex-shrink: 0;
}

.motion-pill::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--he-panel-bg, #ffffff);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transition: transform 0.2s ease;
}

.motion-row[aria-checked="true"] .motion-pill {
  background: var(--he-primary, #2E6F7D);
}

.motion-row[aria-checked="true"] .motion-pill::after {
  transform: translateX(14px);
}

.sep {
  height: 1px;
  background: var(--he-border, rgba(0, 0, 0, 0.08));
  margin: 2px 0;
}

.option-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.option-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 5px 8px;
  border: none;
  border-radius: var(--he-radius-sm, 7px);
  background: transparent;
  color: var(--he-text, #1f2937);
  font: inherit;
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.18s ease;
}

.option-item:hover {
  background: var(--he-hover-bg, rgba(0, 0, 0, 0.04));
}

.dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid transparent;
  flex-shrink: 0;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.option-item:hover .dot {
  transform: scale(1.1);
}

.dot.active {
  border-color: var(--he-panel-bg, #ffffff);
  box-shadow: 0 0 0 2px var(--he-ink, var(--he-saved-primary, var(--he-primary, #2E6F7D)));
}

.label {
  overflow: hidden;
  text-overflow: ellipsis;
}

.solar-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 5px 8px;
  border: none;
  border-radius: var(--he-radius-sm, 7px);
  background: transparent;
  color: var(--he-text-secondary, #6b7280);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.solar-toggle:hover {
  background: var(--he-hover-bg, rgba(0, 0, 0, 0.04));
  color: var(--he-text, #1f2937);
}

.solar-toggle-meta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--he-accent-text, var(--he-primary));
  font-weight: 500;
}

.solar-drawer[hidden] {
  display: none;
}

.solar-drawer {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 4px;
}

.season-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.season-label {
  font-size: 11px;
  color: var(--he-text-secondary, #6b7280);
  padding-left: 4px;
}

.season-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.solar-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 6px;
  border-radius: var(--he-radius-sm, 6px);
  border: 1px solid transparent;
  background: var(--he-hover-bg, rgba(0, 0, 0, 0.03));
  color: var(--he-text, #1f2937);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.solar-btn:hover {
  border-color: var(--he-primary);
}

.solar-btn.active {
  border-color: var(--he-saved-primary, var(--he-primary));
  background: var(--he-primary-soft, rgba(163, 213, 224, 0.15));
  font-weight: 600;
}

.mini-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
`;

const BaseElement = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};

function parseBoolAttr(el, name, defaultValue) {
  if (!el.hasAttribute(name)) return defaultValue;
  const val = el.getAttribute(name);
  if (val === '' || val === 'true') return true;
  if (val === 'false') return false;
  return defaultValue;
}

export class HeThemePickerElement extends BaseElement {
  static get observedAttributes() {
    return ['align', 'show-mode', 'show-mode-switch', 'show-texture', 'show-motion', 'show-palette', 'show-solar-terms'];
  }

  constructor() {
    super();
    this._manager = null;
    this._unsubscribe = null;
    this._open = false;
    this._solarExpanded = false;
    this._renderedPaletteSig = '';
    this._renderedTextureSig = '';
    this._renderedSolar = false;
    this._onDocClick = this._handleDocumentClick.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);

    if (this.attachShadow) {
      this._root = this.attachShadow({ mode: 'open' });
      this._root.innerHTML = `
        <style>${PICKER_STYLES}</style>
        <button type="button" class="trigger" part="trigger" aria-haspopup="true" aria-expanded="false" title="主题与配色" aria-label="主题与配色">
          <slot name="trigger">${ICON_PALETTE}</slot>
        </button>
        <div class="popover" part="popover" role="dialog" aria-label="主题与配色" hidden>
          <div class="segment-group mode-switch" part="mode-switch">
            <button type="button" class="segment-btn" data-mode="light" title="日间模式" aria-label="日间模式">${ICON_SUN}</button>
            <button type="button" class="segment-btn" data-mode="dark" title="夜间模式" aria-label="夜间模式">${ICON_MOON}</button>
            <button type="button" class="segment-btn" data-mode="auto" title="跟随系统" aria-label="跟随系统">${ICON_MONITOR}</button>
          </div>
          <div class="segment-group texture-switch" part="texture-switch" hidden></div>
          <button type="button" class="motion-row" part="motion-switch" role="switch" aria-checked="true" hidden>
            <span>天象动效</span>
            <span class="motion-pill" aria-hidden="true"></span>
          </button>
          <div class="sep sep-top"></div>
          <div class="option-list" part="options"></div>
          <div class="sep sep-solar"></div>
          <div class="solar-section">
            <button type="button" class="solar-toggle" aria-expanded="false">
              <span>二十四节气选色</span>
              <span class="solar-toggle-meta">
                <span class="solar-selected-text"></span>
                <span class="solar-arrow">▾</span>
              </span>
            </button>
            <div class="solar-drawer" hidden></div>
          </div>
        </div>
      `;

      this._triggerEl = this._root.querySelector('.trigger');
      this._popoverEl = this._root.querySelector('.popover');
      this._modeSwitchEl = this._root.querySelector('.mode-switch');
      this._textureSwitchEl = this._root.querySelector('.texture-switch');
      this._motionSwitchEl = this._root.querySelector('.motion-row');
      this._sepTopEl = this._root.querySelector('.sep-top');
      this._listEl = this._root.querySelector('.option-list');
      this._sepSolarEl = this._root.querySelector('.sep-solar');
      this._solarSectionEl = this._root.querySelector('.solar-section');
      this._solarToggleEl = this._root.querySelector('.solar-toggle');
      this._solarSelectedEl = this._root.querySelector('.solar-selected-text');
      this._solarArrowEl = this._root.querySelector('.solar-arrow');
      this._solarDrawerEl = this._root.querySelector('.solar-drawer');

      this._triggerEl.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggle();
      });

      this._popoverEl.addEventListener('click', (e) => {
        e.stopPropagation();
      });

      this._modeSwitchEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-mode]');
        if (!btn) return;
        const mode = btn.getAttribute('data-mode');
        this.manager.setMode(mode);
        this.dispatchEvent(
          new CustomEvent('he-mode-change', { detail: { mode }, bubbles: true, composed: true })
        );
      });

      this._textureSwitchEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-texture]');
        if (!btn) return;
        const texture = btn.getAttribute('data-texture');
        this.manager.setTexture(texture);
        this.dispatchEvent(
          new CustomEvent('he-texture-change', { detail: { texture }, bubbles: true, composed: true })
        );
      });

      this._motionSwitchEl.addEventListener('click', () => {
        const next = this.manager.toggleMotion();
        this.dispatchEvent(
          new CustomEvent('he-motion-change', {
            detail: { motion: next.motion, enabled: next.motion !== 'off' },
            bubbles: true,
            composed: true,
          })
        );
      });

      const handlePaletteClick = (e) => {
        const btn = e.target.closest('[data-palette-id]');
        if (!btn) return;
        const id = btn.getAttribute('data-palette-id');
        if (!id) return;
        this.manager.setPalette(id);
        this.dispatchEvent(
          new CustomEvent('he-palette-change', { detail: { paletteId: id }, bubbles: true, composed: true })
        );
        this.dispatchEvent(
          new CustomEvent('he-theme-change', { detail: { themeId: id }, bubbles: true, composed: true })
        );
        this.close({ restoreFocus: true });
      };

      const handlePaletteHover = (e) => {
        const btn = e.target.closest('[data-palette-id]');
        if (!btn) return;
        const id = btn.getAttribute('data-palette-id');
        if (id) this.manager.setPreview(id);
      };

      const handlePaletteLeave = () => {
        this.manager.clearPreview();
      };

      this._listEl.addEventListener('click', handlePaletteClick);
      this._listEl.addEventListener('mouseover', handlePaletteHover);
      this._listEl.addEventListener('mouseleave', handlePaletteLeave);

      this._solarDrawerEl.addEventListener('click', handlePaletteClick);
      this._solarDrawerEl.addEventListener('mouseover', handlePaletteHover);
      this._solarDrawerEl.addEventListener('mouseleave', handlePaletteLeave);

      this._solarToggleEl.addEventListener('click', () => {
        this._solarExpanded = !this._solarExpanded;
        this._solarDrawerEl.hidden = !this._solarExpanded;
        this._solarToggleEl.setAttribute('aria-expanded', String(this._solarExpanded));
        this._solarArrowEl.textContent = this._solarExpanded ? '▴' : '▾';
        if (this._solarExpanded && typeof this._solarDrawerEl.scrollIntoView === 'function') {
          requestAnimationFrame(() => {
            this._solarToggleEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
          });
        }
      });
    }
  }

  get manager() {
    if (!this._manager) {
      this._manager = getDefaultThemeManager();
    }
    return this._manager;
  }

  set manager(nextManager) {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    this._manager = nextManager;
    if (this.isConnected && this._manager) {
      this._bindManager();
    }
  }

  connectedCallback() {
    this._bindManager();
    this._syncSectionVisibility(this.manager.getState());
    document.addEventListener('click', this._onDocClick);
    document.addEventListener('keydown', this._onKeyDown);
  }

  disconnectedCallback() {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    document.removeEventListener('click', this._onDocClick);
    document.removeEventListener('keydown', this._onKeyDown);
    if (this._open) {
      this._manager?.clearPreview();
    }
  }

  attributeChangedCallback() {
    if (this.isConnected) {
      this._syncSectionVisibility(this.manager.getState());
    }
  }

  _bindManager() {
    if (this._unsubscribe) this._unsubscribe();
    this._unsubscribe = this.manager.subscribe((state) => this._render(state), { immediate: true });
  }

  _syncSectionVisibility(state) {
    if (!this._root) return;
    const showMode =
      parseBoolAttr(this, 'show-mode', true) && parseBoolAttr(this, 'show-mode-switch', true);
    const showTexture =
      parseBoolAttr(this, 'show-texture', false) && (state?.textures?.length || 0) > 1;
    const showMotion = parseBoolAttr(this, 'show-motion', false);
    const showPalette = parseBoolAttr(this, 'show-palette', true);
    const showSolarTerms = showPalette && parseBoolAttr(this, 'show-solar-terms', true);

    this._modeSwitchEl.hidden = !showMode;
    this._textureSwitchEl.hidden = !showTexture;
    this._motionSwitchEl.hidden = !showMotion;
    this._sepTopEl.hidden = !(showMode || showTexture || showMotion) || !showPalette;
    this._listEl.hidden = !showPalette;
    this._sepSolarEl.hidden = !showSolarTerms;
    this._solarSectionEl.hidden = !showSolarTerms;
  }

  open() {
    if (this._open) return;
    this._open = true;
    this._popoverEl.hidden = false;
    this._triggerEl.classList.add('active');
    this._triggerEl.setAttribute('aria-expanded', 'true');
  }

  close({ restoreFocus = false } = {}) {
    if (!this._open) return;
    this._open = false;
    this._popoverEl.hidden = true;
    this._triggerEl.classList.remove('active');
    this._triggerEl.setAttribute('aria-expanded', 'false');
    this.manager.clearPreview();
    if (restoreFocus) {
      this._triggerEl?.focus();
    }
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  _handleDocumentClick(event) {
    if (!this._open) return;
    const path = event.composedPath ? event.composedPath() : [];
    if (!path.includes(this)) {
      this.close();
    }
  }

  _handleKeyDown(event) {
    if (this._open && event.key === 'Escape') {
      this.close({ restoreFocus: true });
    }
  }

  _render(state) {
    if (!this._root) return;
    this._syncSectionVisibility(state);

    // 1. 明暗三段开关
    for (const btn of this._modeSwitchEl.querySelectorAll('[data-mode]')) {
      const active = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    // 2. 质感三段开关
    const texSig = state.textures.map((t) => `${t.id}|${t.name}`).join(';');
    if (texSig !== this._renderedTextureSig) {
      this._renderedTextureSig = texSig;
      this._textureSwitchEl.innerHTML = '';
      for (const tex of state.textures) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'segment-btn';
        btn.setAttribute('data-texture', tex.id);
        btn.title = tex.subtitle || tex.name;
        btn.textContent = tex.name;
        this._textureSwitchEl.appendChild(btn);
      }
    }
    for (const btn of this._textureSwitchEl.querySelectorAll('[data-texture]')) {
      const active = btn.getAttribute('data-texture') === state.texture;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    // 2.5 天象动效二态开关
    const motionOn = state.motion !== 'off';
    this._motionSwitchEl.setAttribute('aria-checked', String(motionOn));

    // 3. 主色彩列表（四时流转 + 静态传统色）
    const palSig = state.palettes
      .map((t) => `${t.id}|${t.displayName || t.name}|${t.swatch || t.light?.fill || ''}`)
      .join(';');

    if (palSig !== this._renderedPaletteSig) {
      this._renderedPaletteSig = palSig;
      this._listEl.innerHTML = '';
      for (const item of state.palettes) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'option-item';
        btn.setAttribute('data-palette-id', item.id);

        const dot = document.createElement('span');
        dot.className = 'dot';
        dot.style.background = item.swatch || item.light?.fill || '#ccc';
        if (item.id === 'ink') {
          dot.style.borderColor = 'var(--he-border-strong, rgba(0, 0, 0, 0.2))';
        }

        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = item.displayName || item.name;

        btn.append(dot, label);
        this._listEl.appendChild(btn);
      }
    }

    for (const btn of this._listEl.querySelectorAll('[data-palette-id]')) {
      const active = btn.getAttribute('data-palette-id') === state.paletteId;
      const dot = btn.querySelector('.dot');
      if (dot) dot.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
    }

    // 4. 24 节气四季分组抽屉
    if (!this._renderedSolar && state.solarPalettesBySeason?.length) {
      this._renderedSolar = true;
      this._solarDrawerEl.innerHTML = '';
      for (const group of state.solarPalettesBySeason) {
        const block = document.createElement('div');
        block.className = 'season-block';

        const title = document.createElement('div');
        title.className = 'season-label';
        title.textContent = `${group.season}季`;

        const grid = document.createElement('div');
        grid.className = 'season-grid';

        for (const item of group.items) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'solar-btn';
          btn.setAttribute('data-palette-id', item.id);
          btn.title = `${item.name} · ${item.note}`;

          const dot = document.createElement('span');
          dot.className = 'mini-dot';
          dot.style.background = item.swatch;

          const text = document.createElement('span');
          text.textContent = item.term;

          btn.append(dot, text);
          grid.appendChild(btn);
        }

        block.append(title, grid);
        this._solarDrawerEl.appendChild(block);
      }
    }

    const isLockedSolar = state.paletteId.startsWith('solar-');
    this._solarSelectedEl.textContent = isLockedSolar
      ? state.savedPalette.solarTerm || state.savedPalette.term || ''
      : '';

    for (const btn of this._solarDrawerEl.querySelectorAll('[data-palette-id]')) {
      const active = btn.getAttribute('data-palette-id') === state.paletteId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
    }
  }
}

export function registerThemePicker(tagName = 'he-theme-picker') {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get(tagName)) {
    customElements.define(tagName, HeThemePickerElement);
  }
}

export function mountThemePicker(container, options = {}) {
  const {
    manager = getDefaultThemeManager(),
    align = 'right',
    showMode = true,
    showTexture = false,
    showMotion = false,
    showPalette = true,
    showSolarTerms = true,
    tagName = 'he-theme-picker',
  } = options;
  registerThemePicker(tagName);
  const el = document.createElement(tagName);
  el.setAttribute('align', align);
  el.setAttribute('show-mode', String(showMode));
  el.setAttribute('show-texture', String(showTexture));
  el.setAttribute('show-motion', String(showMotion));
  el.setAttribute('show-palette', String(showPalette));
  el.setAttribute('show-solar-terms', String(showSolarTerms));
  el.manager = manager;
  container.appendChild(el);
  return {
    element: el,
    destroy() {
      el.remove();
    },
  };
}

registerThemePicker();
