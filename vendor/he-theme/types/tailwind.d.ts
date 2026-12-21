export interface TailwindPresetOptions {
  prefix?: string;
  varPrefix?: string;
}

export function createTailwindPreset(options?: TailwindPresetOptions): Record<string, unknown>;
export const heThemePreset: Record<string, unknown>;
