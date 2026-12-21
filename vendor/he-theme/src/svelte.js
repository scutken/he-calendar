/**
 * Svelte 适配层（兼容 Svelte 4 与 Svelte 5，零额外依赖）。
 * 遵循标准 Svelte Store 协议 ({ subscribe })，支持三轴读写与 $theme 语法。
 */

import { getDefaultThemeManager } from './manager.js';

export function createThemeStore(explicitManager) {
  const manager = explicitManager || getDefaultThemeManager();

  return {
    manager,
    subscribe(run) {
      return manager.subscribe(run, { immediate: true });
    },
    getState: () => manager.getState(),
    init: () => manager.init(),
    // 三轴标准方法
    setMode: (mode, opts) => manager.setMode(mode, opts),
    toggleMode: () => manager.toggleMode(),
    setTexture: (texture, opts) => manager.setTexture(texture, opts),
    setPalette: (id, opts) => manager.setPalette(id, opts),
    setPreview: (id) => manager.setPreview(id),
    clearPreview: () => manager.clearPreview(),
    registerPalette: (def) => manager.registerPalette(def),
    destroy: () => manager.destroy(),
    // 兼容旧方法名
    setColorMode: (mode, opts) => manager.setMode(mode, opts),
    toggleColorMode: () => manager.toggleMode(),
    setTheme: (id, opts) => manager.setPalette(id, opts),
    registerTheme: (def) => manager.registerPalette(def),
  };
}
