import { SolarDay } from 'tyme4ts';
import {
  SOLAR_TERM_THEMES,
  FESTIVAL_PALETTES,
  createThemeManager,
} from '@heshe/theme';
import { createThemePlugin } from '@heshe/theme/vue';

const AUTO_FESTIVAL_DEFS = [
  { key: '岁朝', id: 'fest-spring', slug: 'fest-spring' },
  { key: '上元', id: 'fest-lantern', slug: 'fest-lantern' },
  { key: '端午', id: 'fest-dragon', slug: 'fest-dragon' },
  { key: '中秋', id: 'fest-midautumn', slug: 'fest-midautumn' },
];

const FESTIVAL_PALETTE_BY_ID = Object.fromEntries(
  FESTIVAL_PALETTES.map((item) => [item.id, item]),
);

const AUTO_FESTIVAL_KEY_SET = new Set(AUTO_FESTIVAL_DEFS.map((item) => item.key));

const AUTO_FESTIVAL_CSS_ID_MAP = Object.fromEntries(
  AUTO_FESTIVAL_DEFS.map((item) => [`solar-${item.slug}`, item.id]),
);

export const CALENDAR_AUTO_THEMES = {
  ...SOLAR_TERM_THEMES,
  ...Object.fromEntries(
    AUTO_FESTIVAL_DEFS.map(({ key, id, slug }) => [
      key,
      { ...FESTIVAL_PALETTE_BY_ID[id], slug },
    ]),
  ),
};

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

/**
 * 判定当日是否命中四时流转的四大岁时节令：
 * - 岁朝（fest-spring）：除夕（腊月最后一天）与正月初一
 * - 上元（fest-lantern）：正月十五
 * - 端午（fest-dragon）：五月初五
 * - 中秋（fest-midautumn）：八月十五
 */
export function resolveCalendarFestivalKey(date = new Date()) {
  const solarDay = SolarDay.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const lunarDay = solarDay.getLunarDay();
  const lunarMonth = lunarDay.getLunarMonth();

  const nextLunarDay = lunarDay.next(1);
  const nextLunarMonth = nextLunarDay.getLunarMonth();
  if (!nextLunarMonth.isLeap() && nextLunarMonth.getMonth() === 1 && nextLunarDay.getDay() === 1) {
    return '岁朝';
  }

  if (lunarMonth.isLeap()) return null;

  const month = lunarMonth.getMonth();
  const day = lunarDay.getDay();
  if (month === 1 && day === 1) return '岁朝';
  if (month === 1 && day === 15) return '上元';
  if (month === 5 && day === 5) return '端午';
  if (month === 8 && day === 15) return '中秋';
  return null;
}

/**
 * 四时流转解析：岁时节令优先于二十四节气。
 */
export function resolveCalendarAutoThemeKey(date = new Date()) {
  return resolveCalendarFestivalKey(date) || resolveCalendarSolarTerm(date);
}

function normalizeAutoFestivalPalette(palette) {
  if (!palette) return palette;
  const festivalCssId = AUTO_FESTIVAL_CSS_ID_MAP[palette.cssId];
  if (!festivalCssId) return palette;
  return Object.freeze({
    ...palette,
    cssId: festivalCssId,
    isSolarTerm: false,
    isFestival: true,
    solarTerm: null,
  });
}

function normalizeManagerState(rawState, getDate) {
  if (!rawState) return rawState;
  const activePalette = normalizeAutoFestivalPalette(rawState.activePalette);
  const savedPalette = normalizeAutoFestivalPalette(rawState.savedPalette);
  const needsSolarTermFix = AUTO_FESTIVAL_KEY_SET.has(rawState.solarTerm);

  if (activePalette === rawState.activePalette && savedPalette === rawState.savedPalette && !needsSolarTermFix) {
    return rawState;
  }

  const realSolarTerm = needsSolarTermFix ? resolveCalendarSolarTerm(getDate()) : rawState.solarTerm;

  return Object.freeze({
    ...rawState,
    solarTerm: realSolarTerm,
    activePalette,
    savedPalette,
    activeTheme: activePalette,
    savedTheme: savedPalette,
  });
}

function syncNormalizedDomAndSnapshot(state, { target, bootSnapshotKey }) {
  const realCssId = state?.activePalette?.cssId;
  if (!realCssId || !FESTIVAL_PALETTE_BY_ID[realCssId]) return;

  const el = target || (typeof document !== 'undefined' ? document.documentElement : null);
  if (el && typeof el.setAttribute === 'function') {
    el.setAttribute('data-he-palette', realCssId);
    el.setAttribute('data-he-theme', realCssId);
  }

  if (
    bootSnapshotKey &&
    !state.previewPaletteId &&
    !state.isTransient &&
    typeof localStorage !== 'undefined'
  ) {
    try {
      const raw = localStorage.getItem(bootSnapshotKey);
      if (raw) {
        const snapshot = JSON.parse(raw);
        if (snapshot && snapshot.p !== realCssId) {
          snapshot.p = realCssId;
          localStorage.setItem(bootSnapshotKey, JSON.stringify(snapshot));
        }
      }
    } catch {
      // 忽略隐私模式或存储异常
    }
  }
}

export function createCalendarThemeManager(overrides = {}) {
  const getDate = overrides.getDate || (() => new Date());
  const bootSnapshotKey =
    overrides.bootSnapshotKey !== undefined ? overrides.bootSnapshotKey : 'calendar-theme-boot';

  const baseManager = createThemeManager({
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
    bootSnapshotKey,
    solarTermThemes: CALENDAR_AUTO_THEMES,
    resolveSolarTerm: resolveCalendarAutoThemeKey,
    getDate,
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
        '--event-card-bg': mixColors(primary, panelBase, isDark ? 0.1 : 0.055),
        '--event-card-hover-bg': mixColors(primary, panelBase, isDark ? 0.16 : 0.095),
        '--event-card-border': mixColors(primary, border, isDark ? 0.36 : 0.28),
        '--event-badge-bg': withAlpha(primary, isDark ? 0.22 : 0.12),
        '--event-modal-backdrop': isDark ? 'rgba(0, 0, 0, 0.56)' : 'rgba(15, 23, 42, 0.34)',
      };
    },
    ...overrides,
  });

  const externalListeners = new Set();
  let cachedState = null;

  const handleStateUpdate = (rawState) => {
    const normalized = normalizeManagerState(rawState, getDate);
    cachedState = normalized;
    syncNormalizedDomAndSnapshot(normalized, {
      target: overrides.target || null,
      bootSnapshotKey,
    });
    return normalized;
  };

  baseManager.subscribe((rawState) => {
    const normalized = handleStateUpdate(rawState);
    for (const listener of externalListeners) {
      listener(normalized);
    }
  });

  const wrap = (method) => (...args) => handleStateUpdate(baseManager[method](...args));

  return {
    init: wrap('init'),
    getState: () => cachedState || normalizeManagerState(baseManager.getState(), getDate),
    setMode: wrap('setMode'),
    toggleMode: wrap('toggleMode'),
    setTexture: wrap('setTexture'),
    setMotion: wrap('setMotion'),
    toggleMotion: wrap('toggleMotion'),
    setPalette: wrap('setPalette'),
    setPreview: wrap('setPreview'),
    clearPreview: wrap('clearPreview'),
    setTransientPalette: wrap('setTransientPalette'),
    clearTransientPalette: wrap('clearTransientPalette'),
    registerPalette: wrap('registerPalette'),
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      externalListeners.add(listener);
      return () => externalListeners.delete(listener);
    },
    refresh: wrap('refresh'),
    destroy() {
      externalListeners.clear();
      cachedState = null;
      baseManager.destroy();
    },
    setColorMode: wrap('setColorMode'),
    toggleColorMode: wrap('toggleColorMode'),
    setTheme: wrap('setTheme'),
    registerTheme: wrap('registerTheme'),
  };
}

export const calendarThemeManager = createCalendarThemeManager();
export const calendarThemePlugin = createThemePlugin(calendarThemeManager);
