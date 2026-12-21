export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type ColorInput = string | Partial<RgbaColor>;

export function parseColor(color: ColorInput): RgbaColor;
export function toRgba(color: RgbaColor): string;
export function toHex(color: ColorInput): string;
export function mixColors(color1: ColorInput, color2: ColorInput, weight?: number): string;
export function mixColorsOklab(colorA: ColorInput, colorB: ColorInput, t?: number): string;
export function withAlpha(color: ColorInput, alpha: number): string;
export function relativeLuminance(color: ColorInput): number;
export function contrastRatio(color1: ColorInput, color2: ColorInput): number;
export function compositeOver(fg: ColorInput, bg: ColorInput): string;
export function ensureContrast(
  fg: ColorInput,
  bg: ColorInput,
  minRatio?: number,
  goalColor?: ColorInput | null
): string;
export function readableOn(color: ColorInput, dark?: string, light?: string, threshold?: number | null): string;
