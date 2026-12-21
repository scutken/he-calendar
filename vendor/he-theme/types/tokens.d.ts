import type { ResolvedPalette } from './presets.js';
import type { TextureId, ToneId } from './textures.js';

export interface NeutralTokenSet {
  text: string;
  textSecondary: string;
  panelBg: string;
  headerBg: string;
  surfaceBg: string;
  hoverBg: string;
  activeBg: string;
  border: string;
  borderStrong: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;
  error: string;
  shadowSm: string;
  shadowMd: string;
  shadowLg: string;
}

export const BODY_FONT_STACK: string;
export const DISPLAY_FONT_STACK: string;
export const MONO_FONT_STACK: string;

export const NEUTRAL_TOKENS: {
  light: NeutralTokenSet;
  dark: NeutralTokenSet;
};

export interface ComputeTokensOptions {
  isDark?: boolean;
  texture?: TextureId;
  tone?: ToneId;
  savedPalette?: ResolvedPalette;
  savedTheme?: ResolvedPalette;
  varPrefix?: string;
}

export function computeModeTokens(isDark?: boolean, varPrefix?: string): Record<string, string>;
export function computeTextureTokens(
  textureId?: TextureId,
  isDark?: boolean,
  tone?: ToneId,
  varPrefix?: string
): Record<string, string>;
export function computePaletteTokens(
  palette: ResolvedPalette,
  isDark?: boolean,
  options?: {
    savedPalette?: ResolvedPalette;
    varPrefix?: string;
    panelBgOverride?: string;
    borderOverride?: string;
  }
): Record<string, string>;
export function computeTokens(
  palette: ResolvedPalette,
  options?: ComputeTokensOptions
): Record<string, string>;
export function interpolatePalettes(
  paletteA: ResolvedPalette,
  paletteB: ResolvedPalette,
  t: number
): ResolvedPalette;
