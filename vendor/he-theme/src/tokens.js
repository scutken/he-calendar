/**
 * 三轴 CSS Token 计算器：明暗（mode）× 质感（texture）× 色彩（palette）。
 * - 字体栈内置：界面与展示优先「霞鹜文楷 (LXGW WenKai)」，代码/数字优先「Maple Mono NF CN」；
 * - 锚点色（swatch / fill / ink / seal）来自手工 AA 校准表；
 * - 宣笺（paper）哑光纸托笺 + 纤维肌理；瓷釉（porcelain）半透毛玻璃 + 随色浮影；墨印（seal）0% 染色 + 实墨硬影。
 */

import { mixColors, mixColorsOklab, withAlpha, readableOn, compositeOver, ensureContrast } from './color.js';
import { resolveTextureConfig } from './textures.js';

export const BODY_FONT_STACK =
  '"LXGW WenKai", "霞鹜文楷", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export const DISPLAY_FONT_STACK =
  '"LXGW WenKai", "霞鹜文楷", "Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';

export const MONO_FONT_STACK =
  '"Maple Mono NF CN", "Maple Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export const NEUTRAL_TOKENS = {
  light: {
    text: '#231F1A',
    textSecondary: '#665F54',
    panelBg: '#FAF8F2',
    headerBg: '#F4EFE4',
    surfaceBg: '#FCFBF7',
    hoverBg: 'rgba(22, 22, 21, 0.045)',
    activeBg: 'rgba(22, 22, 21, 0.08)',
    border: 'rgba(54, 45, 32, 0.13)',
    borderStrong: 'rgba(54, 45, 32, 0.24)',
    scrollbarThumb: 'rgba(34, 32, 28, 0.16)',
    scrollbarThumbHover: 'rgba(34, 32, 28, 0.3)',
    error: '#B8382B',
    shadowSm: '0 1px 3px rgba(48, 38, 22, 0.06)',
    shadowMd: '0 4px 12px rgba(48, 38, 22, 0.08)',
    shadowLg: '0 10px 26px rgba(48, 38, 22, 0.11)',
  },
  dark: {
    text: '#EDE7DC',
    textSecondary: '#A39B8F',
    panelBg: '#231E18',
    headerBg: '#1E1A15',
    surfaceBg: '#27221C',
    hoverBg: 'rgba(255, 255, 255, 0.055)',
    activeBg: 'rgba(255, 255, 255, 0.095)',
    border: 'rgba(237, 231, 220, 0.11)',
    borderStrong: 'rgba(237, 231, 220, 0.21)',
    scrollbarThumb: 'rgba(255, 255, 255, 0.2)',
    scrollbarThumbHover: 'rgba(255, 255, 255, 0.34)',
    error: '#F07E72',
    shadowSm: '0 2px 4px rgba(0, 0, 0, 0.28)',
    shadowMd: '0 5px 16px rgba(0, 0, 0, 0.38)',
    shadowLg: '0 12px 28px rgba(0, 0, 0, 0.48)',
  },
};

/**
 * 暗色下在 OKLab 空间向中性明灰提亮，严格保留各色板原本的辅色色相（松绿仍是绿、群青仍是蓝、紫仍是紫）。
 */
function resolveSealColor(sealHex, isDark) {
  const base = sealHex || '#4B7D6A';
  const raw = isDark ? mixColorsOklab(base, '#F2F4F7', 0.32) : base;
  const onSeal = readableOn(raw, '#11100f', '#ffffff');
  return ensureContrast(raw, onSeal, 4.55, onSeal === '#ffffff' ? '#121110' : '#ffffff');
}

/** 轴 1：仅随明暗变化的基础交互极性 + 字体 Token */
export function computeModeTokens(isDark = false, varPrefix = 'he-') {
  const n = isDark ? NEUTRAL_TOKENS.dark : NEUTRAL_TOKENS.light;
  const p = (name) => `--${varPrefix}${name}`;
  return {
    [p('font-body')]: BODY_FONT_STACK,
    [p('font-display')]: DISPLAY_FONT_STACK,
    [p('font-mono')]: MONO_FONT_STACK,
    [p('hover-bg')]: n.hoverBg,
    [p('active-bg')]: n.activeBg,
    [p('scrollbar-thumb')]: n.scrollbarThumb,
    [p('scrollbar-thumb-hover')]: n.scrollbarThumbHover,
    [p('error')]: n.error,
  };
}

/** 轴 2：质感 × 明暗 × 色温（掌控基底、透明度、毛玻璃、纸纹、圆角、边框宽度、高光与阴影） */
export function computeTextureTokens(
  textureId = 'paper',
  isDark = false,
  tone = 'neutral',
  varPrefix = 'he-'
) {
  const tex = resolveTextureConfig(textureId);
  const modeSpec = isDark ? tex.dark : tex.light;
  const toneKey = tex.absorbsTone && modeSpec.tones[tone] ? tone : 'neutral';
  const surface = modeSpec.tones[toneKey];
  const isWarm = toneKey === 'warm';
  const text = (isWarm && modeSpec.textWarm) || modeSpec.text;
  const textSecondary = (isWarm && modeSpec.textSecondaryWarm) || modeSpec.textSecondary;
  const bgMix = isDark ? tex.bgMix.dark : tex.bgMix.light;
  const surfaceMix = isDark ? tex.surfaceMix.dark : tex.surfaceMix.light;
  const surfaceAlpha = isDark ? tex.surfaceAlpha.dark : tex.surfaceAlpha.light;
  const p = (name) => `--${varPrefix}${name}`;

  const fallbackPanel = surfaceAlpha < 1 ? withAlpha(surface.panelBg, surfaceAlpha) : surface.panelBg;
  const fallbackSurface = surfaceAlpha < 1 ? withAlpha(surface.surfaceBg, surfaceAlpha) : surface.surfaceBg;
  const fallbackHeader =
    surfaceAlpha < 1 ? withAlpha(surface.headerBg, Math.min(0.92, surfaceAlpha + 0.08)) : surface.headerBg;

  return {
    [p('radius-sm')]: tex.radii.sm,
    [p('radius-md')]: tex.radii.md,
    [p('radius-lg')]: tex.radii.lg,
    [p('radius-badge')]: tex.radii.badge,
    [p('border-width')]: tex.borderWidth,
    [p('ribbon-height')]: tex.ribbonHeight,
    [p('backdrop')]: tex.backdrop,
    [p('paper-grain')]: String(tex.paperGrain),
    [p('press-transform')]: tex.pressTransform,
    [p('surface-highlight')]: modeSpec.highlight,
    [p('text')]: text,
    [p('text-secondary')]: textSecondary,
    [p('border')]: modeSpec.border,
    [p('border-strong')]: modeSpec.borderStrong,
    [p('shadow-sm')]: modeSpec.shadowSm,
    [p('shadow-md')]: modeSpec.shadowMd,
    [p('shadow-lg')]: modeSpec.shadowLg,
    [p('bg-mix')]: `${Number((bgMix * 100).toFixed(2))}%`,
    [p('surface-mix')]: `${Number((surfaceMix * 100).toFixed(2))}%`,
    [p('surface-alpha')]: `${Math.round(surfaceAlpha * 100)}%`,
    [p('ground-bg')]: surface.groundBg,
    [p('panel-base-bg')]: surface.panelBg,
    [p('header-base-bg')]: surface.headerBg,
    [p('surface-base-bg')]: surface.surfaceBg,
    // 静态回退值（纯 CSS 中由 @supports color-mix(in oklch) 叠加微染与半透釉感）
    [p('bg')]: surface.groundBg,
    [p('panel-bg')]: fallbackPanel,
    [p('header-bg')]: fallbackHeader,
    [p('surface-bg')]: fallbackSurface,
    [p('card-tinted-bg')]:
      surfaceMix > 0 ? `var(${p('accent-board-bg')}, ${fallbackSurface})` : fallbackSurface,
  };
}

/** 轴 3：色彩 × 明暗（双轨锚点 swatch / fill / ink / seal + 预计算派生色） */
export function computePaletteTokens(palette, isDark = false, options = {}) {
  const { savedPalette = palette, varPrefix = 'he-', panelBgOverride, borderOverride } = options;
  const neutral = isDark ? NEUTRAL_TOKENS.dark : NEUTRAL_TOKENS.light;
  const panelBg = panelBgOverride || neutral.panelBg;
  const border = borderOverride || neutral.border;

  const swatch = palette.swatch || palette.fill || palette.primaryColor;
  const fill = palette.fill || palette.primaryColor;
  const ink = palette.ink || palette.accentColor || fill;
  const seal = resolveSealColor(palette.seal, isDark);
  const sealSoft = withAlpha(seal, isDark ? 0.2 : 0.12);
  const sealSoftBg = compositeOver(sealSoft, panelBg);
  const sealTextBase = ensureContrast(seal, panelBg, 4.6);
  const sealText = ensureContrast(sealTextBase, sealSoftBg, 4.6);
  const savedFill = savedPalette?.fill || savedPalette?.primaryColor || fill;
  const primaryBorder = palette.primaryBorder || fill;
  const p = (name) => `--${varPrefix}${name}`;

  return {
    [p('swatch')]: swatch,
    [p('primary')]: fill,
    [p('on-primary')]: readableOn(fill, '#1c1917', '#ffffff'),
    [p('primary-border')]: primaryBorder,
    [p('ink')]: ink,
    [p('accent')]: ink,
    [p('on-accent')]: readableOn(ink, '#1c1917', '#ffffff'),
    [p('seal')]: seal,
    [p('seal-text')]: sealText,
    [p('on-seal')]: readableOn(seal, '#11100f', '#ffffff'),
    [p('seal-soft')]: sealSoft,
    [p('aura')]: withAlpha(swatch, isDark ? 0.19 : 0.18),
    [p('saved-primary')]: savedFill,
    [p('primary-soft')]: withAlpha(swatch, isDark ? 0.2 : 0.14),
    [p('primary-soft-hover')]: withAlpha(swatch, isDark ? 0.3 : 0.23),
    [p('primary-tint')]: mixColors(swatch, panelBg, isDark ? 0.09 : 0.05),
    [p('accent-line')]: mixColors(swatch, border, isDark ? 0.28 : 0.24),
    [p('accent-soft-line')]: mixColors(swatch, border, isDark ? 0.16 : 0.14),
    [p('accent-tint')]: mixColors(swatch, panelBg, isDark ? 0.11 : 0.065),
    [p('accent-board-bg')]: mixColors(swatch, panelBg, isDark ? 0.085 : 0.04),
    [p('accent-text')]: ink,
    [p('accent-text-soft')]: mixColors(ink, neutral.textSecondary, 0.55),
  };
}

/**
 * 合并计算完整三轴 Token（运行时在 OKLab 空间直接算出实值，无延迟且 60fps 友好）。
 */
export function computeTokens(palette, options = {}) {
  const {
    isDark = false,
    texture = 'paper',
    tone = palette.tone || 'neutral',
    savedPalette = options.savedTheme || palette,
    varPrefix = 'he-',
  } = options;

  const tex = resolveTextureConfig(texture);
  const modeSpec = isDark ? tex.dark : tex.light;
  const toneKey = tex.absorbsTone && modeSpec.tones[tone] ? tone : 'neutral';
  const useDeepDark = Boolean(isDark && palette.deepDark && modeSpec.deepDark);
  const surface = useDeepDark ? modeSpec.deepDark : modeSpec.tones[toneKey];

  const swatch = palette.swatch || palette.fill || palette.primaryColor;
  const bgMix = useDeepDark ? 0 : isDark ? tex.bgMix.dark : tex.bgMix.light;
  const surfaceMix = useDeepDark ? 0 : isDark ? tex.surfaceMix.dark : tex.surfaceMix.light;
  const surfaceAlpha = isDark ? tex.surfaceAlpha.dark : tex.surfaceAlpha.light;

  const resolvedBg = bgMix > 0 ? mixColorsOklab(surface.groundBg, swatch, bgMix) : surface.groundBg;
  const opaquePanel =
    surfaceMix > 0 ? mixColorsOklab(surface.panelBg, swatch, surfaceMix) : surface.panelBg;
  const opaqueSurface =
    surfaceMix > 0 ? mixColorsOklab(surface.surfaceBg, swatch, surfaceMix) : surface.surfaceBg;
  const opaqueHeader =
    surfaceMix > 0
      ? mixColorsOklab(surface.headerBg, swatch, Math.min(0.14, surfaceMix * 1.15))
      : surface.headerBg;

  const resolvedPanel = surfaceAlpha < 1 ? withAlpha(opaquePanel, surfaceAlpha) : opaquePanel;
  const resolvedSurface = surfaceAlpha < 1 ? withAlpha(opaqueSurface, surfaceAlpha) : opaqueSurface;
  const resolvedHeader =
    surfaceAlpha < 1
      ? withAlpha(opaqueHeader, Math.min(0.92, surfaceAlpha + 0.08))
      : opaqueHeader;

  // 瓷釉半透表面的真实合成底色，用于 AA 对比度校准
  const effectivePanelBg = surfaceAlpha < 1 ? compositeOver(resolvedPanel, resolvedBg) : opaquePanel;

  const p = (name) => `--${varPrefix}${name}`;
  const modeTokens = computeModeTokens(isDark, varPrefix);
  const textureTokens = computeTextureTokens(texture, isDark, tone, varPrefix);
  const paletteTokens = computePaletteTokens(palette, isDark, {
    savedPalette,
    varPrefix,
    panelBgOverride: effectivePanelBg,
    borderOverride: modeSpec.border,
  });

  // 瓷釉模式下为阴影混入当前主题色光，摆脱生硬灰影
  const coloredShadows = tex.coloredShadow
    ? {
        [p('shadow-sm')]: isDark
          ? `0 4px 16px -2px rgba(0, 0, 0, 0.44), 0 0 18px -6px ${withAlpha(swatch, 0.22)}`
          : `0 4px 14px -2px ${withAlpha(swatch, 0.2)}, 0 2px 6px rgba(15, 23, 42, 0.05)`,
        [p('shadow-md')]: isDark
          ? `0 14px 36px -8px rgba(0, 0, 0, 0.58), 0 0 28px -8px ${withAlpha(swatch, 0.26)}`
          : `0 14px 34px -8px ${withAlpha(swatch, 0.26)}, 0 4px 12px rgba(15, 23, 42, 0.06)`,
        [p('shadow-lg')]: isDark
          ? `0 24px 54px -12px rgba(0, 0, 0, 0.7), 0 0 40px -10px ${withAlpha(swatch, 0.3)}`
          : `0 24px 52px -12px ${withAlpha(swatch, 0.32)}, 0 8px 20px rgba(15, 23, 42, 0.08)`,
      }
    : {};

  const resolvedTintedBg =
    surfaceMix > 0
      ? surfaceAlpha < 1
        ? withAlpha(paletteTokens[p('accent-board-bg')], Math.min(0.86, surfaceAlpha + 0.08))
        : paletteTokens[p('accent-board-bg')]
      : resolvedSurface;

  return {
    ...modeTokens,
    ...textureTokens,
    ...paletteTokens,
    ...coloredShadows,
    [p('ground-bg')]: surface.groundBg,
    [p('bg')]: resolvedBg,
    [p('panel-bg')]: resolvedPanel,
    [p('header-bg')]: resolvedHeader,
    [p('surface-bg')]: resolvedSurface,
    [p('card-tinted-bg')]: resolvedTintedBg,
  };
}

/**
 * 在 OKLab 感知空间中平滑插值两个已解析双轨色板（用于 24 节气自然流转动画）。
 */
export function interpolatePalettes(paletteA, paletteB, t) {
  const k = Math.max(0, Math.min(1, t));
  const anchor = k < 0.5 ? paletteA : paletteB;
  const swatch = mixColorsOklab(paletteA.swatch, paletteB.swatch, k);
  const fill = mixColorsOklab(paletteA.fill, paletteB.fill, k);
  const ink = mixColorsOklab(paletteA.ink, paletteB.ink, k);
  const seal = mixColorsOklab(paletteA.seal, paletteB.seal, k);

  return {
    ...anchor,
    swatch,
    fill,
    ink,
    seal,
    primaryColor: fill,
    accentColor: ink,
  };
}
