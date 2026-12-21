export * from './color.js';
export * from './solar-term.js';
export * from './textures.js';
export * from './presets.js';
export * from './storage.js';
export * from './tokens.js';

import type { ColorInput, RgbaColor } from './color.js';
import type {
  ResolvedPalette,
  SolarPaletteItem,
  SolarSeasonGroup,
  SolarTermThemeConfig,
  StaticPaletteDefinition,
  ThemeDefinition,
} from './presets.js';
import type { ThemeStorage } from './storage.js';
import type { TextureDefinition, TextureId, ToneId } from './textures.js';
import type { NeutralTokenSet } from './tokens.js';

export type ColorMode = 'light' | 'dark' | 'auto';
export type ResolvedColorMode = 'light' | 'dark';
export type MotionLevel = 'off' | 'subtle' | 'ambient';

export interface ColorUtils {
  parseColor(color: ColorInput): RgbaColor;
  toRgba(color: RgbaColor): string;
  toHex(color: ColorInput): string;
  mixColors(color1: ColorInput, color2: ColorInput, weight?: number): string;
  mixColorsOklab(colorA: ColorInput, colorB: ColorInput, t?: number): string;
  withAlpha(color: ColorInput, alpha: number): string;
  relativeLuminance(color: ColorInput): number;
  readableOn(color: ColorInput, dark?: string, light?: string, threshold?: number): string;
}

export interface DeriveTokensContext {
  mode: ResolvedColorMode;
  isDark: boolean;
  texture: TextureId;
  textureConfig: TextureDefinition;
  tone: ToneId;
  palette: ResolvedPalette;
  savedPalette: ResolvedPalette;
  theme: ResolvedPalette;
  savedTheme: ResolvedPalette;
  neutral: NeutralTokenSet;
  tokens: Record<string, string>;
  utils: ColorUtils;
}

export type DisplayPaletteItem = ThemeDefinition & {
  displayName: string;
  solarTerm?: string;
};

export interface ThemeState {
  readonly mode: ColorMode;
  readonly resolvedMode: ResolvedColorMode;
  readonly isDark: boolean;
  readonly texture: TextureId;
  readonly textureConfig: TextureDefinition;
  readonly textures: readonly TextureDefinition[];
  readonly motion: MotionLevel;
  readonly paletteId: string;
  readonly previewPaletteId: string | null;
  readonly isTransient: boolean;
  readonly tone: ToneId;
  readonly activePalette: Readonly<ResolvedPalette>;
  readonly savedPalette: Readonly<ResolvedPalette>;
  readonly solarTerm: string;
  readonly palettes: readonly DisplayPaletteItem[];
  readonly solarPalettes: readonly SolarPaletteItem[];
  readonly solarPalettesBySeason: readonly SolarSeasonGroup[];
  readonly festivalPalettes: readonly StaticPaletteDefinition[];
  readonly easterPalettes: readonly StaticPaletteDefinition[];
  readonly tokens: Readonly<Record<string, string>>;
  // 兼容旧字段
  readonly colorMode: ColorMode;
  readonly themeId: string;
  readonly previewThemeId: string | null;
  readonly activeTheme: Readonly<ResolvedPalette>;
  readonly savedTheme: Readonly<ResolvedPalette>;
  readonly themes: readonly DisplayPaletteItem[];
}

export interface ThemeManagerOptions {
  palettes?: ThemeDefinition[];
  themes?: ThemeDefinition[];
  solarTermThemes?: Record<string, SolarTermThemeConfig>;
  defaultMode?: ColorMode;
  defaultColorMode?: ColorMode;
  defaultTexture?: TextureId;
  allowedTextures?: TextureId[];
  defaultPalette?: string;
  defaultTheme?: string;
  defaultMotion?: MotionLevel;
  storage?: ThemeStorage;
  storageKeys?: {
    mode?: string;
    colorMode?: string;
    texture?: string;
    palette?: string;
    theme?: string;
    motion?: string;
  };
  target?: HTMLElement | null;
  varPrefix?: string;
  aliases?: Record<string, string> | null;
  injectCssVars?: boolean;
  syncDarkClass?: boolean;
  resolveSolarTerm?: (date: Date) => string;
  deriveTokens?: ((ctx: DeriveTokensContext) => Record<string, string> | null | undefined) | null;
  getDate?: () => Date;
}

export interface ThemeManager {
  init(): ThemeState;
  getState(): ThemeState;
  setMode(mode: ColorMode, options?: { persist?: boolean }): ThemeState;
  toggleMode(): ThemeState;
  setTexture(texture: TextureId, options?: { persist?: boolean }): ThemeState;
  setMotion(motion: MotionLevel | boolean | 'on', options?: { persist?: boolean }): ThemeState;
  toggleMotion(): ThemeState;
  setPalette(paletteId: string, options?: { persist?: boolean }): ThemeState;
  setPreview(paletteId: string | null): ThemeState;
  clearPreview(): ThemeState;
  setTransientPalette(resolvedPalette: ResolvedPalette | null, options?: { notify?: boolean }): ThemeState;
  clearTransientPalette(): ThemeState;
  registerPalette(paletteDef: ThemeDefinition): ThemeState;
  subscribe(listener: (state: ThemeState) => void, options?: { immediate?: boolean }): () => void;
  refresh(): ThemeState;
  destroy(): void;
  // 兼容旧方法
  setColorMode(mode: ColorMode, options?: { persist?: boolean }): ThemeState;
  toggleColorMode(): ThemeState;
  setTheme(themeId: string, options?: { persist?: boolean }): ThemeState;
  registerTheme(themeDef: ThemeDefinition): ThemeState;
}

export function createThemeManager(options?: ThemeManagerOptions): ThemeManager;
export function getDefaultThemeManager(options?: ThemeManagerOptions): ThemeManager;
export function setDefaultThemeManager(manager: ThemeManager): ThemeManager;
