import type { ThemeManager } from './index.js';
import type { ResolvedPalette } from './presets.js';

export type AtmosphereSceneId =
  | 'jingzhe'
  | 'qingming'
  | 'dashu'
  | 'hanlu'
  | 'daxue'
  | 'spring'
  | 'lantern'
  | 'dragon'
  | 'midautumn'
  | 'qianli'
  | 'ruyao';

export const CURATED_ATMOSPHERE_MAP: Record<string, AtmosphereSceneId>;

export function resolveAtmosphereScene(
  paletteOrId: ResolvedPalette | string | null | undefined
): AtmosphereSceneId | null;

export interface AtmosphereController {
  setScene(paletteOrScene: ResolvedPalette | AtmosphereSceneId | string | null, isDark?: boolean): void;
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  burst(kind?: 'easter' | 'festival'): void;
  getScene(): AtmosphereSceneId | null;
  destroy(): void;
}

export interface AtmosphereOptions {
  enabled?: boolean;
  respectReducedMotion?: boolean;
}

export function createAtmosphere(
  canvas: HTMLCanvasElement | null,
  options?: AtmosphereOptions
): AtmosphereController;

export function bindAtmosphere(
  manager: ThemeManager,
  canvas: HTMLCanvasElement | null,
  options?: AtmosphereOptions
): {
  controller: AtmosphereController;
  destroy(): void;
};
