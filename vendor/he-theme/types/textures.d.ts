export type TextureId = 'paper' | 'porcelain' | 'seal';
export type ToneId = 'warm' | 'cool' | 'neutral';

export interface TextureSurfaceTone {
  groundBg: string;
  panelBg: string;
  headerBg: string;
  surfaceBg: string;
}

export interface TextureModeSpec {
  highlight: string;
  text: string;
  textWarm?: string;
  textSecondary: string;
  textSecondaryWarm?: string;
  border: string;
  borderStrong: string;
  shadowSm: string;
  shadowMd: string;
  shadowLg: string;
  deepDark?: TextureSurfaceTone;
  tones: Record<ToneId, TextureSurfaceTone>;
}

export interface TextureDefinition {
  id: TextureId;
  name: string;
  subtitle: string;
  absorbsTone: boolean;
  bgMix: { light: number; dark: number };
  surfaceMix: { light: number; dark: number };
  surfaceAlpha: { light: number; dark: number };
  backdrop: string;
  paperGrain: number;
  radii: { sm: string; md: string; lg: string; badge: string };
  borderWidth: string;
  ribbonHeight: string;
  coloredShadow: boolean;
  pressTransform: string;
  light: TextureModeSpec;
  dark: TextureModeSpec;
}

export const TEXTURE_IDS: TextureId[];
export const TONE_IDS: ToneId[];
export const TEXTURE_PRESETS: Record<TextureId, TextureDefinition>;
export const BUILTIN_TEXTURES: TextureDefinition[];

export function resolveTextureConfig(textureId?: TextureId | string): TextureDefinition;
