/**
 * Tailwind CSS Preset（三轴联动：双轨色彩 + 点睛印色 + 质感圆角 + 阴影 + 暗色模式）。
 */

export function createTailwindPreset(options = {}) {
  const { prefix = 'he', varPrefix = 'he-' } = options;
  const v = (name) => `var(--${varPrefix}${name})`;

  return {
    darkMode: 'class',
    theme: {
      extend: {
        colors: {
          [prefix]: {
            swatch: v('swatch'),
            primary: v('primary'),
            'on-primary': v('on-primary'),
            'primary-border': v('primary-border'),
            'primary-soft': v('primary-soft'),
            'primary-soft-hover': v('primary-soft-hover'),
            'primary-tint': v('primary-tint'),
            ink: v('ink'),
            accent: v('accent'),
            'on-accent': v('on-accent'),
            'accent-line': v('accent-line'),
            'accent-soft-line': v('accent-soft-line'),
            'accent-tint': v('accent-tint'),
            'accent-board': v('accent-board-bg'),
            'accent-text': v('accent-text'),
            'accent-text-soft': v('accent-text-soft'),
            seal: v('seal'),
            'seal-text': v('seal-text'),
            'on-seal': v('on-seal'),
            'seal-soft': v('seal-soft'),
            aura: v('aura'),
            bg: v('bg'),
            ground: v('ground-bg'),
            panel: v('panel-bg'),
            header: v('header-bg'),
            surface: v('surface-bg'),
            'card-tinted': v('card-tinted-bg'),
            hover: v('hover-bg'),
            active: v('active-bg'),
            border: v('border'),
            'border-strong': v('border-strong'),
            text: v('text'),
            'text-secondary': v('text-secondary'),
            error: v('error'),
          },
        },
        borderRadius: {
          [`${prefix}-sm`]: v('radius-sm'),
          [`${prefix}-md`]: v('radius-md'),
          [`${prefix}-lg`]: v('radius-lg'),
          [`${prefix}-badge`]: v('radius-badge'),
        },
        boxShadow: {
          [`${prefix}-sm`]: v('shadow-sm'),
          [`${prefix}-md`]: v('shadow-md'),
          [`${prefix}-lg`]: v('shadow-lg'),
        },
        fontFamily: {
          [`${prefix}-body`]: v('font-body'),
          [`${prefix}-display`]: v('font-display'),
          [`${prefix}-mono`]: v('font-mono'),
        },
      },
    },
  };
}

export const heThemePreset = createTailwindPreset();
