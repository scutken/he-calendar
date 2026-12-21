import type { ToneId } from './textures.js';

export type SeasonName = '春' | '夏' | '秋' | '冬';
export type ParticleType =
  | 'mist'
  | 'rain'
  | 'petal'
  | 'firefly'
  | 'leaf'
  | 'snow'
  | 'firework'
  | 'lantern'
  | 'mugwort'
  | 'osmanthus'
  | 'goldmist'
  | 'crackle';

export interface DualTrackModePalette {
  fill: string;
  ink: string;
  primaryBorder?: string;
  bgColor?: string;
}

export interface StaticPaletteDefinition {
  id: string;
  name: string;
  lightName?: string;
  darkName?: string;
  hueGroup?: string;
  tone?: ToneId;
  note?: string;
  phenology?: string;
  particle?: ParticleType | null;
  swatch: string;
  lightSwatch?: string;
  darkSwatch?: string;
  seal: string;
  deepDark?: boolean;
  dynamic?: false;
  isFestival?: boolean;
  isEaster?: boolean;
  light: DualTrackModePalette;
  dark: DualTrackModePalette;
}

export interface DynamicPaletteDefinition {
  id: 'auto';
  name: string;
  swatch: string;
  dynamic: true;
}

export type ThemeDefinition = StaticPaletteDefinition | DynamicPaletteDefinition;

export interface SolarTermThemeConfig {
  slug: string;
  season: SeasonName;
  tone: ToneId;
  name: string;
  phenology: string;
  particle: ParticleType;
  swatch: string;
  seal: string;
  light: DualTrackModePalette;
  dark: DualTrackModePalette;
}

export interface SolarPaletteItem {
  id: string;
  slug: string;
  term: string;
  season: SeasonName;
  tone: ToneId;
  name: string;
  note: string;
  phenology: string;
  particle: ParticleType;
  swatch: string;
  seal: string;
  isSolarTerm: true;
  light: DualTrackModePalette;
  dark: DualTrackModePalette;
}

export interface SolarSeasonGroup {
  season: SeasonName;
  items: SolarPaletteItem[];
}

export interface ResolvedPalette {
  id: string;
  cssId: string;
  solarTerm: string | null;
  season: SeasonName | null;
  tone: ToneId;
  note: string;
  phenology: string;
  particle: ParticleType | null;
  name: string;
  baseName: string;
  swatch: string;
  displaySwatch: string;
  fill: string;
  ink: string;
  seal: string;
  primaryBorder: string | null;
  deepDark: boolean;
  primaryColor: string;
  accentColor: string;
  bgColor: string | null;
  isDynamic: boolean;
  isSolarTerm: boolean;
  isFestival: boolean;
  isEaster: boolean;
}

export type ResolvedTheme = ResolvedPalette;

export const LEGACY_PALETTE_ALIASES: Record<string, string>;
export const SOLAR_TERM_THEMES: Record<string, SolarTermThemeConfig>;
export const SOLAR_PALETTES: SolarPaletteItem[];
export const SOLAR_PALETTES_BY_SEASON: SolarSeasonGroup[];
export const FESTIVAL_PALETTES: StaticPaletteDefinition[];
export const EASTER_PALETTES: StaticPaletteDefinition[];
export const ALL_SPECIAL_PALETTES: StaticPaletteDefinition[];
export const DEFAULT_DARK_BG: string;
export const STATIC_THEMES: StaticPaletteDefinition[];
export const STATIC_PALETTES: StaticPaletteDefinition[];
export const AUTO_SOLAR_THEME: DynamicPaletteDefinition;
export const AUTO_SOLAR_PALETTE: DynamicPaletteDefinition;
export const BUILTIN_THEMES: ThemeDefinition[];
export const BUILTIN_PALETTES: ThemeDefinition[];

export interface ResolvePaletteOptions {
  isDark?: boolean;
  palettes?: ThemeDefinition[];
  themes?: ThemeDefinition[];
  solarTermThemes?: Record<string, SolarTermThemeConfig>;
  resolveSolarTerm?: (date: Date) => string;
  date?: Date;
}

export function normalizePaletteId(input: string, solarTermThemes?: Record<string, SolarTermThemeConfig>): string;
export function resolvePaletteConfig(paletteId: string, options?: ResolvePaletteOptions): ResolvedPalette;
export const resolveThemeConfig: typeof resolvePaletteConfig;
