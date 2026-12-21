/**
 * Vue 3 适配层：三轴响应式状态（mode × texture × palette）+ createThemePlugin()。
 */

import { shallowRef, computed, inject, onScopeDispose } from 'vue';
import { createThemeManager, getDefaultThemeManager } from './manager.js';

export const HE_THEME_INJECTION_KEY = Symbol('he-theme-manager');

export function createThemePlugin(managerOrOptions) {
  const manager =
    managerOrOptions && typeof managerOrOptions.subscribe === 'function'
      ? managerOrOptions
      : createThemeManager(managerOrOptions);

  return {
    manager,
    install(app) {
      manager.init();
      app.provide(HE_THEME_INJECTION_KEY, manager);
    },
  };
}

export function useTheme(explicitManager) {
  let injected = null;
  try {
    injected = inject(HE_THEME_INJECTION_KEY, null);
  } catch {
    // 允许在 setup 之外安全调用
  }

  const manager = explicitManager || injected || getDefaultThemeManager();
  const state = shallowRef(manager.getState());

  const unsubscribe = manager.subscribe((next) => {
    state.value = next;
  });

  onScopeDispose(() => {
    unsubscribe();
  });

  const mode = computed(() => state.value.mode);
  const paletteId = computed(() => state.value.paletteId);
  const previewPaletteId = computed(() => state.value.previewPaletteId);
  const activePalette = computed(() => state.value.activePalette);
  const savedPalette = computed(() => state.value.savedPalette);
  const palettes = computed(() => state.value.palettes);

  return {
    manager,
    state,
    // 三轴标准字段
    mode,
    resolvedMode: computed(() => state.value.resolvedMode),
    isDark: computed(() => state.value.isDark),
    texture: computed(() => state.value.texture),
    textures: computed(() => state.value.textures),
    tone: computed(() => state.value.tone),
    paletteId,
    previewPaletteId,
    activePalette,
    savedPalette,
    palettes,
    solarPalettes: computed(() => state.value.solarPalettes),
    solarPalettesBySeason: computed(() => state.value.solarPalettesBySeason),
    solarTerm: computed(() => state.value.solarTerm),
    tokens: computed(() => state.value.tokens),
    setMode: (m, opts) => manager.setMode(m, opts),
    toggleMode: () => manager.toggleMode(),
    setTexture: (t, opts) => manager.setTexture(t, opts),
    setPalette: (id, opts) => manager.setPalette(id, opts),
    setPreview: (id) => manager.setPreview(id),
    clearPreview: () => manager.clearPreview(),
    registerPalette: (def) => manager.registerPalette(def),
    unsubscribe,
    // 兼容旧字段
    colorMode: mode,
    themeId: paletteId,
    previewThemeId: previewPaletteId,
    activeTheme: activePalette,
    savedTheme: savedPalette,
    themes: palettes,
    setColorMode: (m, opts) => manager.setMode(m, opts),
    toggleColorMode: () => manager.toggleMode(),
    setTheme: (id, opts) => manager.setPalette(id, opts),
    registerTheme: (def) => manager.registerPalette(def),
  };
}
