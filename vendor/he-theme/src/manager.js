/**
 * 框架无关的三轴主题控制器：明暗（mode）× 质感（texture）× 色彩（palette）+ 动效分级（motion）。
 * 支持原生 JS / Vue 3 / Svelte 共用内核，内置：
 * - 明暗自动跟随系统（light / dark / auto）
 * - 三档正交质感（paper 笺纸 / porcelain 瓷釉 / seal 墨印）及宿主锁定
 * - 8 套静态传统色（含阴阳一体水墨）+ 24 节气动态与单色锁定 + 节日/彩蛋色板
 * - 悬停预览 + 临时连续插值帧（30s OKLab 动画）
 */

import {
  parseColor,
  toRgba,
  toHex,
  mixColors,
  mixColorsOklab,
  withAlpha,
  readableOn,
  relativeLuminance,
} from './color.js';
import { getSolarTerm } from './solar-term.js';
import {
  BUILTIN_PALETTES,
  SOLAR_TERM_THEMES,
  SOLAR_PALETTES,
  SOLAR_PALETTES_BY_SEASON,
  FESTIVAL_PALETTES,
  EASTER_PALETTES,
  normalizePaletteId,
  resolvePaletteConfig,
} from './presets.js';
import { BUILTIN_TEXTURES, TEXTURE_IDS, resolveTextureConfig } from './textures.js';
import { createAutoStorage } from './storage.js';
import { computeTokens, NEUTRAL_TOKENS } from './tokens.js';

const COLOR_UTILS = Object.freeze({
  parseColor,
  toRgba,
  toHex,
  mixColors,
  mixColorsOklab,
  withAlpha,
  readableOn,
  relativeLuminance,
});

const VALID_MODES = new Set(['light', 'dark', 'auto']);
const VALID_MOTIONS = new Set(['off', 'subtle', 'ambient']);

function isBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

export function createThemeManager(options = {}) {
  const {
    palettes: initialPalettes = options.themes || BUILTIN_PALETTES,
    solarTermThemes = SOLAR_TERM_THEMES,
    defaultMode = options.defaultColorMode || 'auto',
    defaultTexture = 'paper',
    allowedTextures = TEXTURE_IDS,
    defaultPalette = options.defaultTheme || 'auto',
    defaultMotion = 'subtle',
    storage = createAutoStorage(),
    storageKeys = {},
    target: explicitTarget = null,
    varPrefix = 'he-',
    aliases = null,
    injectCssVars = true,
    syncDarkClass = true,
    resolveSolarTerm = getSolarTerm,
    deriveTokens = null,
    getDate = () => new Date(),
  } = options;

  const validTextures = allowedTextures.filter((id) => TEXTURE_IDS.includes(id));
  const textureWhitelist = validTextures.length > 0 ? validTextures : TEXTURE_IDS;
  const safeDefaultTexture = textureWhitelist.includes(defaultTexture)
    ? defaultTexture
    : textureWhitelist[0];

  const keys = {
    mode: storageKeys.mode || storageKeys.colorMode || 'he-mode',
    texture: storageKeys.texture || 'he-texture',
    palette: storageKeys.palette || storageKeys.theme || 'he-palette',
    motion: storageKeys.motion || 'he-motion',
  };

  let paletteList = [...initialPalettes];
  let mode = VALID_MODES.has(defaultMode) ? defaultMode : 'auto';
  let texture = safeDefaultTexture;
  let paletteId = normalizePaletteId(defaultPalette, solarTermThemes);
  let motion = VALID_MOTIONS.has(defaultMotion) ? defaultMotion : 'subtle';
  let previewPaletteId = null;
  let transientPalette = null;
  let systemDark = false;
  let initialized = false;
  let mediaQuery = null;
  let appliedCustomKeys = new Set();
  let cachedState = null;

  const listeners = new Set();

  function getTarget() {
    if (explicitTarget) return explicitTarget;
    return isBrowser() ? document.documentElement : null;
  }

  function detectSystemDark() {
    if (!isBrowser() || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function resolveIsDark() {
    if (mode === 'auto') return systemDark;
    return mode === 'dark';
  }

  function buildState() {
    const now = getDate();
    const isDark = resolveIsDark();
    const resolvedMode = isDark ? 'dark' : 'light';
    const resolveOpts = {
      isDark,
      palettes: paletteList,
      solarTermThemes,
      resolveSolarTerm,
      date: now,
    };

    const savedPalette = resolvePaletteConfig(paletteId, resolveOpts);
    const activePalette =
      transientPalette ||
      (previewPaletteId ? resolvePaletteConfig(previewPaletteId, resolveOpts) : savedPalette);

    const textureConfig = resolveTextureConfig(texture);
    const effectiveTone = textureConfig.absorbsTone ? activePalette.tone || 'neutral' : 'neutral';

    const currentSolarTerm = resolveSolarTerm(now);
    const dynamicTermMeta = solarTermThemes[currentSolarTerm] || solarTermThemes['立春'];

    const displayPalettes = paletteList.map((p) => {
      if (p.dynamic) {
        return {
          ...p,
          displayName: dynamicTermMeta?.name || p.name,
          solarTerm: currentSolarTerm,
        };
      }
      const modeName = isDark ? p.darkName || p.name : p.lightName || p.name;
      return { ...p, displayName: modeName };
    });

    const availableTextures = BUILTIN_TEXTURES.filter((t) => textureWhitelist.includes(t.id));

    const tokens = computeTokens(activePalette, {
      isDark,
      texture,
      tone: activePalette.tone || 'neutral',
      savedPalette,
      varPrefix,
    });

    const neutral = isDark ? NEUTRAL_TOKENS.dark : NEUTRAL_TOKENS.light;
    const extraTokens =
      typeof deriveTokens === 'function'
        ? deriveTokens({
            mode: resolvedMode,
            isDark,
            texture,
            textureConfig,
            tone: effectiveTone,
            motion,
            palette: activePalette,
            savedPalette,
            theme: activePalette,
            savedTheme: savedPalette,
            neutral,
            tokens,
            utils: COLOR_UTILS,
          }) || {}
        : {};

    const mergedTokens = { ...tokens, ...extraTokens };

    if (aliases && typeof aliases === 'object') {
      for (const [aliasVar, sourceVar] of Object.entries(aliases)) {
        if (mergedTokens[sourceVar] !== undefined) {
          mergedTokens[aliasVar] = mergedTokens[sourceVar];
        }
      }
    }

    const frozenActive = Object.freeze(activePalette);
    const frozenSaved = Object.freeze(savedPalette);
    const frozenPalettes = Object.freeze(displayPalettes);

    return Object.freeze({
      mode,
      resolvedMode,
      isDark,
      texture,
      textureConfig,
      textures: Object.freeze(availableTextures),
      motion,
      paletteId,
      previewPaletteId,
      isTransient: Boolean(transientPalette),
      tone: effectiveTone,
      activePalette: frozenActive,
      savedPalette: frozenSaved,
      solarTerm: currentSolarTerm,
      palettes: frozenPalettes,
      solarPalettes: SOLAR_PALETTES,
      solarPalettesBySeason: SOLAR_PALETTES_BY_SEASON,
      festivalPalettes: FESTIVAL_PALETTES,
      easterPalettes: EASTER_PALETTES,
      tokens: Object.freeze(mergedTokens),

      // 兼容旧命名
      colorMode: mode,
      themeId: paletteId,
      previewThemeId: previewPaletteId,
      activeTheme: frozenActive,
      savedTheme: frozenSaved,
      themes: frozenPalettes,
    });
  }

  function applyToDom(state) {
    const el = getTarget();
    if (!el) return;

    el.setAttribute('data-he-mode', state.resolvedMode);
    el.setAttribute('data-he-color-mode', state.mode);
    el.setAttribute('data-he-texture', state.texture);
    el.setAttribute('data-he-tone', state.tone);
    el.setAttribute('data-he-motion', state.motion);
    el.setAttribute('data-he-palette', state.activePalette.cssId);
    el.setAttribute('data-he-palette-setting', state.paletteId);
    el.setAttribute('data-he-theme', state.activePalette.cssId);
    el.setAttribute('data-he-theme-setting', state.paletteId);

    if (state.isDark && state.activePalette.deepDark) {
      el.setAttribute('data-he-deep-dark', 'true');
    } else {
      el.removeAttribute('data-he-deep-dark');
    }

    if (state.previewPaletteId) {
      el.setAttribute('data-he-preview', state.previewPaletteId);
    } else {
      el.removeAttribute('data-he-preview');
    }

    if (syncDarkClass && el.classList) {
      el.classList.toggle('dark', state.isDark);
      el.classList.toggle('light', !state.isDark);
    }

    if (el.style) {
      el.style.colorScheme = state.resolvedMode;

      if (injectCssVars) {
        const nextKeys = new Set(Object.keys(state.tokens));
        for (const oldKey of appliedCustomKeys) {
          if (!nextKeys.has(oldKey)) {
            el.style.removeProperty(oldKey);
          }
        }
        for (const [k, v] of Object.entries(state.tokens)) {
          el.style.setProperty(k, v);
        }
        appliedCustomKeys = nextKeys;
      }
    }
  }

  function refresh(notify = true) {
    cachedState = buildState();
    applyToDom(cachedState);
    if (notify) {
      for (const fn of listeners) {
        fn(cachedState);
      }
    }
    return cachedState;
  }

  function handleMediaChange(event) {
    systemDark = Boolean(event.matches);
    if (mode === 'auto') {
      refresh(true);
    }
  }

  function init() {
    const savedMode = storage.get(keys.mode, defaultMode);
    const savedTexture = storage.get(keys.texture, safeDefaultTexture);
    const savedPalette = storage.get(keys.palette, defaultPalette);
    const savedMotion = storage.get(keys.motion, defaultMotion);

    if (VALID_MODES.has(savedMode)) {
      mode = savedMode;
    }
    if (savedTexture && textureWhitelist.includes(savedTexture)) {
      texture = savedTexture;
    }
    if (savedPalette) {
      paletteId = normalizePaletteId(savedPalette, solarTermThemes);
    }
    if (VALID_MOTIONS.has(savedMotion)) {
      motion = savedMotion;
    }

    systemDark = detectSystemDark();

    if (!initialized && isBrowser() && typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleMediaChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handleMediaChange);
      }
    }

    initialized = true;
    return refresh(true);
  }

  function getState() {
    if (!cachedState) {
      cachedState = buildState();
    }
    return cachedState;
  }

  function setMode(nextMode, { persist = true } = {}) {
    if (!VALID_MODES.has(nextMode)) return getState();
    mode = nextMode;
    if (persist) {
      storage.set(keys.mode, nextMode);
    }
    return refresh(true);
  }

  function toggleMode() {
    return setMode(resolveIsDark() ? 'light' : 'dark');
  }

  function setTexture(nextTexture, { persist = true } = {}) {
    if (!textureWhitelist.includes(nextTexture)) return getState();
    texture = nextTexture;
    if (persist) {
      storage.set(keys.texture, nextTexture);
    }
    return refresh(true);
  }

  function setMotion(nextMotion, { persist = true } = {}) {
    const normalized = nextMotion === true || nextMotion === 'on' ? 'ambient' : nextMotion === false ? 'off' : nextMotion;
    if (!VALID_MOTIONS.has(normalized)) return getState();
    motion = normalized;
    if (persist) {
      storage.set(keys.motion, normalized);
    }
    return refresh(true);
  }

  function toggleMotion() {
    return setMotion(motion === 'off' ? 'ambient' : 'off');
  }

  function setPalette(nextPaletteId, { persist = true } = {}) {
    const normalized = normalizePaletteId(nextPaletteId, solarTermThemes);
    paletteId = normalized;
    previewPaletteId = null;
    transientPalette = null;
    if (persist) {
      storage.set(keys.palette, normalized);
    }
    return refresh(true);
  }

  function setPreview(nextPreviewId) {
    const normalized = nextPreviewId ? normalizePaletteId(nextPreviewId, solarTermThemes) : null;
    if (previewPaletteId === normalized) return getState();
    previewPaletteId = normalized;
    return refresh(true);
  }

  function clearPreview() {
    return setPreview(null);
  }

  function setTransientPalette(resolvedPalette, { notify = false } = {}) {
    transientPalette = resolvedPalette || null;
    return refresh(notify);
  }

  function clearTransientPalette() {
    if (!transientPalette) return getState();
    transientPalette = null;
    return refresh(true);
  }

  function registerPalette(paletteDef) {
    if (!paletteDef || !paletteDef.id) {
      throw new Error('[he-theme] registerPalette requires an object with an `id`.');
    }
    const idx = paletteList.findIndex((item) => item.id === paletteDef.id);
    if (idx >= 0) {
      paletteList[idx] = paletteDef;
    } else {
      paletteList.push(paletteDef);
    }
    return refresh(true);
  }

  function subscribe(listener, { immediate = false } = {}) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    if (immediate) {
      listener(getState());
    }
    return () => {
      listeners.delete(listener);
    };
  }

  function destroy() {
    if (mediaQuery) {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleMediaChange);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(handleMediaChange);
      }
      mediaQuery = null;
    }
    listeners.clear();
    initialized = false;
  }

  return {
    init,
    getState,
    setMode,
    toggleMode,
    setTexture,
    setMotion,
    toggleMotion,
    setPalette,
    setPreview,
    clearPreview,
    setTransientPalette,
    clearTransientPalette,
    registerPalette,
    subscribe,
    refresh: () => refresh(true),
    destroy,
    // 兼容旧命名
    setColorMode: setMode,
    toggleColorMode: toggleMode,
    setTheme: setPalette,
    registerTheme: registerPalette,
  };
}

let defaultManager = null;

export function getDefaultThemeManager(options) {
  if (!defaultManager) {
    defaultManager = createThemeManager(options);
  }
  return defaultManager;
}

export function setDefaultThemeManager(manager) {
  defaultManager = manager;
  return manager;
}
