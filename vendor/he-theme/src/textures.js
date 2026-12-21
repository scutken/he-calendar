/**
 * 第二轴：质感（texture）定义 — 三档中国风材质工艺：
 * 1. paper（宣笺）：哑光温润宣纸，纸托笺明显层次 + 轻纤维肌理 + 柔和圆角；
 * 2. porcelain（瓷釉）：半透清润釉面，毛玻璃通透感 + 顶边亮釉高光 + 随色柔影 + 饱满大圆角；
 * 3. seal（墨印）：雕版落印极简，0% 染色纯灰 + 清晰 1.5px 实墨框 + 锐直棱角 + 落印硬边轻影 + 顶丝点睛。
 *
 * - 质感无 auto，由宿主应用设默认值并按需开放切换；
 * - paper / porcelain 会随色彩 tone（warm / cool / neutral）切换基底，并在 OKLab/OKLCH 空间微染本色 swatch；
 * - seal 始终 0% 染色、锁死纯净中性灰阶。
 */

export const TEXTURE_IDS = ['paper', 'porcelain', 'seal'];
export const TONE_IDS = ['warm', 'cool', 'neutral'];

export const TEXTURE_PRESETS = {
  paper: {
    id: 'paper',
    name: '宣笺',
    subtitle: '哑光宣纸 · 纸托笺温润层次',
    absorbsTone: true,
    bgMix: { light: 0.11, dark: 0.095 },
    surfaceMix: { light: 0.02, dark: 0.055 },
    surfaceAlpha: { light: 1, dark: 1 },
    backdrop: 'none',
    paperGrain: 0.055,
    radii: { sm: '8px', md: '12px', lg: '16px', badge: '999px' },
    borderWidth: '1px',
    ribbonHeight: '0px',
    coloredShadow: false,
    pressTransform: 'scale(0.98)',
    light: {
      highlight: 'inset 0 0 0 1px rgba(255, 255, 255, 0.55)',
      text: '#231F1A',
      textSecondary: '#665F54',
      border: 'rgba(54, 45, 32, 0.13)',
      borderStrong: 'rgba(54, 45, 32, 0.24)',
      shadowSm: '0 1px 3px rgba(48, 38, 22, 0.06)',
      shadowMd: '0 4px 12px rgba(48, 38, 22, 0.08)',
      shadowLg: '0 10px 26px rgba(48, 38, 22, 0.11)',
      tones: {
        warm: { groundBg: '#EFE7D8', panelBg: '#FAF8F2', headerBg: '#F4EFE4', surfaceBg: '#FCFBF7' },
        cool: { groundBg: '#E6EEEA', panelBg: '#F8FAF8', headerBg: '#EFF4F1', surfaceBg: '#FBFDFB' },
        neutral: { groundBg: '#ECEAE3', panelBg: '#FAF9F5', headerBg: '#F3F1EB', surfaceBg: '#FCFCF9' },
      },
    },
    dark: {
      highlight: 'inset 0 0 0 1px rgba(255, 248, 236, 0.04)',
      text: '#EDE7DC',
      textSecondary: '#A39B8F',
      border: 'rgba(237, 231, 220, 0.11)',
      borderStrong: 'rgba(237, 231, 220, 0.21)',
      shadowSm: '0 2px 4px rgba(0, 0, 0, 0.28)',
      shadowMd: '0 5px 16px rgba(0, 0, 0, 0.38)',
      shadowLg: '0 12px 28px rgba(0, 0, 0, 0.48)',
      deepDark: { groundBg: '#0C0D0F', panelBg: '#141619', headerBg: '#111316', surfaceBg: '#16181C' },
      tones: {
        warm: { groundBg: '#181410', panelBg: '#231E18', headerBg: '#1E1A15', surfaceBg: '#27221C' },
        cool: { groundBg: '#121618', panelBg: '#1C2225', headerBg: '#171D20', surfaceBg: '#20272B' },
        neutral: { groundBg: '#151514', panelBg: '#1F1F1D', headerBg: '#1A1A19', surfaceBg: '#242321' },
      },
    },
  },
  porcelain: {
    id: 'porcelain',
    name: '瓷釉',
    subtitle: '半透釉面 · 润泽浮光大圆角',
    absorbsTone: true,
    bgMix: { light: 0.14, dark: 0.13 },
    surfaceMix: { light: 0.045, dark: 0.1 },
    surfaceAlpha: { light: 0.74, dark: 0.72 },
    backdrop: 'blur(14px) saturate(1.18)',
    paperGrain: 0,
    radii: { sm: '12px', md: '18px', lg: '24px', badge: '999px' },
    borderWidth: '1px',
    ribbonHeight: '0px',
    coloredShadow: true,
    pressTransform: 'scale(0.97)',
    light: {
      highlight: 'inset 0 1.5px 0 rgba(255, 255, 255, 0.94), inset 0 -1px 0 rgba(255, 255, 255, 0.4)',
      text: '#192425',
      textWarm: '#241E1A',
      textSecondary: '#546769',
      textSecondaryWarm: '#6B5C52',
      border: 'rgba(255, 255, 255, 0.72)',
      borderStrong: 'rgba(25, 36, 37, 0.18)',
      shadowSm: '0 4px 14px -2px rgba(24, 52, 66, 0.1)',
      shadowMd: '0 14px 34px -8px rgba(24, 52, 66, 0.15)',
      shadowLg: '0 24px 52px -12px rgba(24, 52, 66, 0.2)',
      tones: {
        warm: { groundBg: '#F2ECE4', panelBg: '#FDFBF8', headerBg: '#FAF7F2', surfaceBg: '#FEFCFA' },
        cool: { groundBg: '#E7F0F0', panelBg: '#F9FDFD', headerBg: '#F2F8F8', surfaceBg: '#FBFEFE' },
        neutral: { groundBg: '#ECEFF1', panelBg: '#FAFBFD', headerBg: '#F4F7F9', surfaceBg: '#FCFDFE' },
      },
    },
    dark: {
      highlight: 'inset 0 1.5px 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 rgba(255, 255, 255, 0.04)',
      text: '#E9F1F3',
      textWarm: '#F2ECE7',
      textSecondary: '#94AAB0',
      textSecondaryWarm: '#AA9E96',
      border: 'rgba(232, 244, 248, 0.16)',
      borderStrong: 'rgba(232, 244, 248, 0.28)',
      shadowSm: '0 4px 16px -2px rgba(0, 0, 0, 0.42)',
      shadowMd: '0 14px 36px -8px rgba(0, 0, 0, 0.56)',
      shadowLg: '0 24px 54px -12px rgba(0, 0, 0, 0.68)',
      deepDark: { groundBg: '#0C0D0F', panelBg: '#141619', headerBg: '#111316', surfaceBg: '#171A1F' },
      tones: {
        warm: { groundBg: '#141110', panelBg: '#201B19', headerBg: '#1B1715', surfaceBg: '#251F1D' },
        cool: { groundBg: '#0E1418', panelBg: '#172127', headerBg: '#131C21', surfaceBg: '#1B272E' },
        neutral: { groundBg: '#111417', panelBg: '#1A2026', headerBg: '#151A1F', surfaceBg: '#1F262D' },
      },
    },
  },
  seal: {
    id: 'seal',
    name: '墨印',
    subtitle: '雕版极简 · 纯灰实框落印锐角',
    absorbsTone: false,
    bgMix: { light: 0, dark: 0 },
    surfaceMix: { light: 0, dark: 0 },
    surfaceAlpha: { light: 1, dark: 1 },
    backdrop: 'none',
    paperGrain: 0,
    radii: { sm: '2px', md: '3px', lg: '4px', badge: '2px' },
    borderWidth: '2px',
    ribbonHeight: '3px',
    coloredShadow: false,
    pressTransform: 'translate(1.5px, 1.5px)',
    light: {
      highlight: '0 0 0 0 transparent',
      text: '#141413',
      textSecondary: '#5A5A55',
      border: 'rgba(20, 20, 19, 0.28)',
      borderStrong: 'rgba(20, 20, 19, 0.5)',
      shadowSm: '2px 2px 0 rgba(20, 20, 19, 0.16)',
      shadowMd: '3px 3px 0 rgba(20, 20, 19, 0.2)',
      shadowLg: '5px 5px 0 rgba(20, 20, 19, 0.24)',
      tones: {
        warm: { groundBg: '#F4F4F2', panelBg: '#FFFFFF', headerBg: '#FFFFFF', surfaceBg: '#FFFFFF' },
        cool: { groundBg: '#F4F4F2', panelBg: '#FFFFFF', headerBg: '#FFFFFF', surfaceBg: '#FFFFFF' },
        neutral: { groundBg: '#F4F4F2', panelBg: '#FFFFFF', headerBg: '#FFFFFF', surfaceBg: '#FFFFFF' },
      },
    },
    dark: {
      highlight: '0 0 0 0 transparent',
      text: '#F0F1F3',
      textSecondary: '#9499A3',
      border: 'rgba(240, 241, 243, 0.26)',
      borderStrong: 'rgba(240, 241, 243, 0.46)',
      shadowSm: '2px 2px 0 rgba(0, 0, 0, 0.65)',
      shadowMd: '3px 3px 0 rgba(0, 0, 0, 0.78)',
      shadowLg: '5px 5px 0 rgba(0, 0, 0, 0.88)',
      deepDark: { groundBg: '#0C0D0F', panelBg: '#141619', headerBg: '#111316', surfaceBg: '#141619' },
      tones: {
        warm: { groundBg: '#111214', panelBg: '#181A1D', headerBg: '#15171A', surfaceBg: '#181A1D' },
        cool: { groundBg: '#111214', panelBg: '#181A1D', headerBg: '#15171A', surfaceBg: '#181A1D' },
        neutral: { groundBg: '#111214', panelBg: '#181A1D', headerBg: '#15171A', surfaceBg: '#181A1D' },
      },
    },
  },
};

export const BUILTIN_TEXTURES = TEXTURE_IDS.map((id) => TEXTURE_PRESETS[id]);

export function resolveTextureConfig(textureId = 'paper') {
  return TEXTURE_PRESETS[textureId] || TEXTURE_PRESETS.paper;
}
