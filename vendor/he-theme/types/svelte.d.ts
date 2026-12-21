import type { ColorMode, TextureId, ThemeDefinition, ThemeManager, ThemeState } from './index.js';

export interface SvelteThemeStore {
  manager: ThemeManager;
  subscribe(run: (value: ThemeState) => void): () => void;
  getState(): ThemeState;
  init(): ThemeState;
  setMode(mode: ColorMode, opts?: { persist?: boolean }): ThemeState;
  toggleMode(): ThemeState;
  setTexture(texture: TextureId, opts?: { persist?: boolean }): ThemeState;
  setPalette(id: string, opts?: { persist?: boolean }): ThemeState;
  setPreview(id: string | null): ThemeState;
  clearPreview(): ThemeState;
  registerPalette(def: ThemeDefinition): ThemeState;
  destroy(): void;
  // 兼容旧方法
  setColorMode(mode: ColorMode, opts?: { persist?: boolean }): ThemeState;
  toggleColorMode(): ThemeState;
  setTheme(id: string, opts?: { persist?: boolean }): ThemeState;
  registerTheme(def: ThemeDefinition): ThemeState;
}

export function createThemeStore(explicitManager?: ThemeManager): SvelteThemeStore;
