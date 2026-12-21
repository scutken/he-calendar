/**
 * 零配置自动初始化 & 三轴声明式 HTML 属性绑定。
 * 支持属性：
 *   data-he-set-mode="light|dark|auto"    切换明暗
 *   data-he-toggle-mode                   切换日间/夜间
 *   data-he-set-texture="paper|porcelain|seal" 切换质感
 *   data-he-toggle-motion                 二态切换天象动效（开/关）
 *   data-he-set-motion="on|off"           设置动效状态
 *   data-he-set-palette="red|auto|solar-qingming"（兼容 data-he-set-theme）切换色彩
 *   data-he-preview-palette="..."（兼容 data-he-preview-theme）悬停预览色彩
 */

import { createThemeManager, getDefaultThemeManager, setDefaultThemeManager } from './manager.js';

let boundCleanup = null;

export function bindDeclarativeControls(manager, root = typeof document !== 'undefined' ? document : null) {
  if (!root) return () => {};

  const onClick = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const paletteEl = target.closest('[data-he-set-palette], [data-he-set-theme]');
    if (paletteEl) {
      const id =
        paletteEl.getAttribute('data-he-set-palette') ||
        paletteEl.getAttribute('data-he-set-theme');
      if (id) manager.setPalette(id);
      return;
    }

    const textureEl = target.closest('[data-he-set-texture]');
    if (textureEl) {
      const tex = textureEl.getAttribute('data-he-set-texture');
      if (tex) manager.setTexture(tex);
      return;
    }

    const modeEl = target.closest('[data-he-set-mode]');
    if (modeEl) {
      const mode = modeEl.getAttribute('data-he-set-mode');
      if (mode) manager.setMode(mode);
      return;
    }

    const toggleEl = target.closest('[data-he-toggle-mode]');
    if (toggleEl) {
      manager.toggleMode();
      return;
    }

    const motionEl = target.closest('[data-he-set-motion]');
    if (motionEl) {
      const m = motionEl.getAttribute('data-he-set-motion');
      if (m) manager.setMotion(m);
      return;
    }

    const toggleMotionEl = target.closest('[data-he-toggle-motion]');
    if (toggleMotionEl) {
      manager.toggleMotion();
    }
  };

  const onPointerOver = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const previewEl = target?.closest('[data-he-preview-palette], [data-he-preview-theme]');
    if (previewEl) {
      const id =
        previewEl.getAttribute('data-he-preview-palette') ||
        previewEl.getAttribute('data-he-preview-theme');
      if (id) manager.setPreview(id);
    }
  };

  const onPointerOut = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const previewEl = target?.closest('[data-he-preview-palette], [data-he-preview-theme]');
    if (!previewEl) return;
    const related = event.relatedTarget instanceof Element ? event.relatedTarget : null;
    if (related && previewEl.contains(related)) return;
    manager.clearPreview();
  };

  root.addEventListener('click', onClick);
  root.addEventListener('pointerover', onPointerOver);
  root.addEventListener('pointerout', onPointerOut);

  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerover', onPointerOver);
    root.removeEventListener('pointerout', onPointerOut);
  };
}

export function initAutoTheme(options) {
  if (boundCleanup) {
    boundCleanup();
    boundCleanup = null;
  }

  const manager = options
    ? setDefaultThemeManager(createThemeManager(options))
    : getDefaultThemeManager();
  manager.init();
  boundCleanup = bindDeclarativeControls(manager);
  return manager;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  initAutoTheme();
}
