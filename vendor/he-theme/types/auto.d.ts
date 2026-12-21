import type { ThemeManager, ThemeManagerOptions } from './index.js';

export function bindDeclarativeControls(manager: ThemeManager, root?: Document | HTMLElement | null): () => void;
export function initAutoTheme(options?: ThemeManagerOptions): ThemeManager;
