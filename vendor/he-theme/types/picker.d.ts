import type { ThemeManager } from './index.js';

export declare class HeThemePickerElement extends HTMLElement {
  manager: ThemeManager;
  open(): void;
  close(): void;
  toggle(): void;
}

export interface MountThemePickerOptions {
  manager?: ThemeManager;
  align?: 'left' | 'right';
  showMode?: boolean;
  showTexture?: boolean;
  showMotion?: boolean;
  showPalette?: boolean;
  showSolarTerms?: boolean;
  tagName?: string;
}

export function registerThemePicker(tagName?: string): void;
export function mountThemePicker(
  container: HTMLElement,
  options?: MountThemePickerOptions
): {
  element: HeThemePickerElement;
  destroy(): void;
};
