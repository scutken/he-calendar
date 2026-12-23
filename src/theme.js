import { SolarDay } from 'tyme4ts';
import { createThemePlugin } from '@heshe/theme/vue';

/**
 * 使用 tyme4ts 计算当日所处节气，确保主题色与日历格网的节气完全一致。
 */
export function resolveCalendarSolarTerm(date = new Date()) {
  const solarDay = SolarDay.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const term = solarDay.getTerm();
  if (term) {
    return term.getName();
  }
  return solarDay.getTermDay().getSolarTerm().getName();
}

export const calendarThemePlugin = createThemePlugin({
  defaultMode: 'auto',
  defaultTexture: 'paper',
  defaultPalette: 'auto',
  defaultMotion: 'ambient',
  storageKeys: {
    mode: 'calendar-color-mode',
    texture: 'calendar-texture',
    palette: 'calendar-theme',
    motion: 'calendar-motion',
  },
  bootSnapshotKey: 'calendar-theme-boot',
  resolveSolarTerm: resolveCalendarSolarTerm,
  aliases: {
    '--primary-color': '--he-primary',
    '--on-primary': '--he-on-primary',
    '--bg-color': '--he-bg',
    '--accent-color': '--he-ink',
    '--saved-primary-color': '--he-saved-primary',
    '--header-bg': '--he-header-bg',
    '--cell-bg': '--he-surface-bg',
    '--panel-bg': '--he-panel-bg',
    '--text-color': '--he-text',
    '--secondary-text': '--he-text-secondary',
    '--border-color': '--he-border',
    '--hover-bg': '--he-hover-bg',
    '--scrollbar-thumb': '--he-scrollbar-thumb',
    '--scrollbar-thumb-hover': '--he-scrollbar-thumb-hover',
    '--error-color': '--he-error',
  },
  /**
   * 全部黄历与节日派生色均在 JS 中预计算，零运行时 color-mix()，完全兼容 uTools WebView。
   */
  deriveTokens({ isDark, tokens, utils }) {
    const { mixColors, withAlpha } = utils;
    const ink = tokens['--he-ink'];
    const primary = tokens['--he-primary'];
    const border = tokens['--he-border'];
    const text = tokens['--he-text'];
    const secondaryText = tokens['--he-text-secondary'];
    const panelBase = tokens['--he-panel-base-bg'] || tokens['--he-panel-bg'];

    const almanacLine = mixColors(ink, border, 0.22);
    const almanacSoftLine = mixColors(ink, border, 0.1);

    return {
      '--almanac-line': almanacLine,
      '--almanac-soft-line': almanacSoftLine,
      '--almanac-soft-divider': withAlpha(almanacSoftLine, 0.72),
      '--almanac-tint': mixColors(primary, panelBase, 0.045),
      '--almanac-strong-tint': mixColors(ink, panelBase, 0.065),
      '--almanac-gold': mixColors(ink, text, 0.72),
      '--almanac-gold-soft': mixColors(ink, secondaryText, 0.42),
      '--almanac-shadow-color': withAlpha(ink, 0.03),
      '--almanac-text-shadow-color': withAlpha(ink, 0.12),
      '--almanac-board-bg': mixColors(ink, panelBase, 0.02),
      '--almanac-ganzhi-bg': withAlpha(ink, 0.03),
      '--almanac-shichen-grid': withAlpha(almanacSoftLine, 0.48),
      '--almanac-shichen-ji-bg': mixColors(ink, panelBase, 0.08),
      '--almanac-shichen-active-ji-bg': mixColors(ink, panelBase, 0.15),
      '--almanac-shichen-current-bg': mixColors(ink, panelBase, 0.12),
      '--almanac-shichen-active-xiong-bg': isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.045)',
      '--almanac-detail-bg': mixColors(ink, panelBase, 0.025),
      '--almanac-luck-ji-bg': withAlpha(ink, 0.075),
      '--almanac-luck-xiong-bg': withAlpha(ink, 0.035),
      '--festival-item-bg': tokens['--he-primary-soft'],
      '--festival-item-hover-bg': tokens['--he-primary-soft-hover'],
      '--festival-item-type-bg': withAlpha(ink, isDark ? 0.22 : 0.14),
      '--festival-card-type-bg': withAlpha(ink, isDark ? 0.22 : 0.14),
    };
  },
});
