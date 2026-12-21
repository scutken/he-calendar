/**
 * 第三轴：色彩（palette）单一数据源 — 严格按 docs/visual-spec.md 定稿落位。
 * 包含：
 * - 8 套静态传统色（七彩 + 阴阳一体水墨，兼容 he-calendar 旧 ID：default/red/gold/cyan/ink）
 * - 24 节气「四时物候色卷」（双轨亮/暗 AA 校准 + 专属点睛印色 seal + 七十二候短签 + 粒子类型）
 * - 可选扩展：4 套传统节日限定色（FESTIVAL_PALETTES）与 2 套隐藏雅色（EASTER_PALETTES）
 */

import { getSolarTerm, getSolarTermSlug, SOLAR_TERMS } from './solar-term.js';

/** 兼容 he-calendar 与早期版本的旧 ID 映射 */
export const LEGACY_PALETTE_ALIASES = {
  default: 'tianqing',
  red: 'zhusha',
  gold: 'liujin',
  cyan: 'dailan',
  ink: 'ink',
};

/** 8 套静态经典传统色（7 彩色 + 1 阴阳一体水墨） */
export const STATIC_PALETTES = [
  {
    id: 'zhusha',
    name: '朱砂',
    hueGroup: '赤',
    tone: 'warm',
    note: '宫墙朱砂点绛',
    swatch: '#C24136',
    seal: '#3B6E5C',
    light: { fill: '#AB3329', ink: '#92281F' },
    dark: { fill: '#E06E63', ink: '#F29086' },
  },
  {
    id: 'hupo',
    name: '琥珀',
    hueGroup: '橙',
    tone: 'warm',
    note: '晚霞映暖珀',
    swatch: '#D87A38',
    seal: '#3F6B80',
    light: { fill: '#A85216', ink: '#8E430F' },
    dark: { fill: '#E89252', ink: '#F5B07A' },
  },
  {
    id: 'liujin',
    name: '鎏金',
    hueGroup: '黄',
    tone: 'warm',
    note: '古器鎏光藤黄',
    swatch: '#DFB03A',
    seal: '#355D7A',
    light: { fill: '#8E620A', ink: '#785106' },
    dark: { fill: '#E5BA4E', ink: '#F3D175' },
  },
  {
    id: 'zhuqing',
    name: '竹青',
    hueGroup: '绿',
    tone: 'cool',
    note: '清风拂苍竹',
    swatch: '#5B9A76',
    seal: '#6C5682',
    light: { fill: '#2E6C4B', ink: '#23583C' },
    dark: { fill: '#70B48E', ink: '#90CEAB' },
  },
  {
    id: 'tianqing',
    name: '天青',
    hueGroup: '青',
    tone: 'cool',
    note: '雨过天青云破处',
    swatch: '#72B2BE',
    seal: '#8C6848',
    light: { fill: '#2E6F7D', ink: '#235966' },
    dark: { fill: '#76B7C4', ink: '#96D0DC' },
  },
  {
    id: 'dailan',
    name: '黛蓝',
    hueGroup: '蓝',
    tone: 'cool',
    note: '远山含花青',
    swatch: '#3F6A9A',
    seal: '#4B7D6A',
    light: { fill: '#2C517A', ink: '#224166' },
    dark: { fill: '#75A1CF', ink: '#97BCE3' },
  },
  {
    id: 'zitan',
    name: '紫檀',
    hueGroup: '紫',
    tone: 'cool',
    note: '暮山微紫韵',
    swatch: '#8B679E',
    seal: '#467B78',
    light: { fill: '#644478', ink: '#533666' },
    dark: { fill: '#AC8AC0', ink: '#C6A9D8' },
  },
  {
    id: 'ink',
    name: '水墨',
    lightName: '水墨·月白',
    darkName: '水墨·玄墨',
    hueGroup: '无彩',
    tone: 'neutral',
    note: '白宣落墨 · 阴阳一体',
    swatch: 'linear-gradient(135deg, #EAECE9 50%, #1F2328 50%)',
    lightSwatch: '#EAECE9',
    darkSwatch: '#1F2328',
    seal: '#B83D32',
    deepDark: true,
    light: {
      fill: '#E4E8E5',
      ink: '#384248',
      primaryBorder: 'rgba(40, 52, 58, 0.22)',
    },
    dark: {
      fill: '#E8ECEF',
      ink: '#F0F3F5',
    },
  },
];

/** 24 节气「四时物候色卷」（按立春起序，双轨 AA 校准） */
export const SOLAR_TERM_THEMES = {
  立春: {
    slug: 'lichun', season: '春', tone: 'warm', name: '立春·迎春黄', phenology: '东风解冻', particle: 'mist',
    swatch: '#E9C358', seal: '#3E7A5B',
    light: { fill: '#966C0F', ink: '#7E5908' },
    dark: { fill: '#EBC966', ink: '#F5DA84' },
  },
  雨水: {
    slug: 'yushui', season: '春', tone: 'cool', name: '雨水·嫩柳绿', phenology: '草木萌动', particle: 'rain',
    swatch: '#8BC48A', seal: '#4B7296',
    light: { fill: '#34733B', ink: '#285E2E' },
    dark: { fill: '#83C485', ink: '#A0D9A2' },
  },
  惊蛰: {
    slug: 'jingzhe', season: '春', tone: 'warm', name: '惊蛰·桃夭粉', phenology: '桃始华', particle: 'petal',
    swatch: '#EA8C9D', seal: '#3E7A5D',
    light: { fill: '#B03D56', ink: '#963046' },
    dark: { fill: '#EB8FA1', ink: '#F7AEBC' },
  },
  春分: {
    slug: 'chunfen', season: '春', tone: 'cool', name: '春分·霁蓝青', phenology: '玄鸟至', particle: 'petal',
    swatch: '#7AAED6', seal: '#8F6291',
    light: { fill: '#2E6794', ink: '#24547A' },
    dark: { fill: '#7EB5DE', ink: '#9ECCEE' },
  },
  清明: {
    slug: 'qingming', season: '春', tone: 'cool', name: '清明·桐叶绿', phenology: '桐始华', particle: 'rain',
    swatch: '#6DA88B', seal: '#B64F5E',
    light: { fill: '#2F6D52', ink: '#255942' },
    dark: { fill: '#75B898', ink: '#94D1B4' },
  },
  谷雨: {
    slug: 'guyu', season: '春', tone: 'cool', name: '谷雨·丁香紫', phenology: '萍始生', particle: 'rain',
    swatch: '#A084B5', seal: '#457D69',
    light: { fill: '#6B4D85', ink: '#593E70' },
    dark: { fill: '#B397C9', ink: '#CCB4DF' },
  },
  立夏: {
    slug: 'lixia', season: '夏', tone: 'warm', name: '立夏·栀子黄', phenology: '蝼蝈鸣', particle: 'petal',
    swatch: '#EAB93E', seal: '#386F66',
    light: { fill: '#966308', ink: '#7E5104' },
    dark: { fill: '#EFC24F', ink: '#F7D474' },
  },
  小满: {
    slug: 'xiaoman', season: '夏', tone: 'warm', name: '小满·石榴红', phenology: '苦菜秀', particle: 'mist',
    swatch: '#E06243', seal: '#3F7258',
    light: { fill: '#B83C20', ink: '#9C3018' },
    dark: { fill: '#EA785C', ink: '#F69A82' },
  },
  芒种: {
    slug: 'mangzhong', season: '夏', tone: 'warm', name: '芒种·麦穗金', phenology: '螳螂生', particle: 'mist',
    swatch: '#D8A452', seal: '#3E6582',
    light: { fill: '#8D5F16', ink: '#754D0E' },
    dark: { fill: '#E2B366', ink: '#F0CA88' },
  },
  夏至: {
    slug: 'xiazhi', season: '夏', tone: 'cool', name: '夏至·碧落青', phenology: '鹿角解', particle: 'firefly',
    swatch: '#4B8A9E', seal: '#7A5B8F',
    light: { fill: '#296578', ink: '#205363' },
    dark: { fill: '#6AA9BD', ink: '#8AC3D4' },
  },
  小暑: {
    slug: 'xiaoshu', season: '夏', tone: 'cool', name: '小暑·藕荷紫', phenology: '温风至', particle: 'firefly',
    swatch: '#8D7BB0', seal: '#3D7872',
    light: { fill: '#5C4B85', ink: '#4C3D70' },
    dark: { fill: '#A896CC', ink: '#C2B3E0' },
  },
  大暑: {
    slug: 'dashu', season: '夏', tone: 'cool', name: '大暑·萤夜墨', phenology: '腐草为萤', particle: 'firefly',
    swatch: '#3D4E59', seal: '#A88228',
    light: { fill: '#32434E', ink: '#26353F' },
    dark: { fill: '#8FA8B8', ink: '#B2C7D4' },
  },
  立秋: {
    slug: 'liqiu', season: '秋', tone: 'cool', name: '立秋·苍竹绿', phenology: '凉风至', particle: 'leaf',
    swatch: '#7DA37D', seal: '#466D8A',
    light: { fill: '#426B42', ink: '#355935' },
    dark: { fill: '#8DB88D', ink: '#ABD0AB' },
  },
  处暑: {
    slug: 'chushu', season: '秋', tone: 'cool', name: '处暑·晴山蓝', phenology: '天地始肃', particle: 'leaf',
    swatch: '#6E99BD', seal: '#527862',
    light: { fill: '#346187', ink: '#295070' },
    dark: { fill: '#80ACD1', ink: '#A0C5E3' },
  },
  白露: {
    slug: 'bailu', season: '秋', tone: 'warm', name: '白露·秋香金', phenology: '鸿雁来', particle: 'leaf',
    swatch: '#DFB445', seal: '#3F6580',
    light: { fill: '#8C660E', ink: '#745308' },
    dark: { fill: '#E6BF5A', ink: '#F2D37D' },
  },
  秋分: {
    slug: 'qiufen', season: '秋', tone: 'warm', name: '秋分·桂赭橙', phenology: '雷始收声', particle: 'leaf',
    swatch: '#D4824E', seal: '#467360',
    light: { fill: '#9B4F20', ink: '#824018' },
    dark: { fill: '#E39664', ink: '#F2B288' },
  },
  寒露: {
    slug: 'hanlu', season: '秋', tone: 'warm', name: '寒露·丹枫红', phenology: '菊有黄华', particle: 'leaf',
    swatch: '#C95B4A', seal: '#436B7D',
    light: { fill: '#A33A2A', ink: '#8A2F21' },
    dark: { fill: '#DF7868', ink: '#F09A8C' },
  },
  霜降: {
    slug: 'shuangjiang', season: '秋', tone: 'warm', name: '霜降·柿漆红', phenology: '草木黄落', particle: 'leaf',
    swatch: '#B8472F', seal: '#5A507A',
    light: { fill: '#9B361F', ink: '#822B17' },
    dark: { fill: '#D96D55', ink: '#EB8F7A' },
  },
  立冬: {
    slug: 'lidong', season: '冬', tone: 'warm', name: '立冬·琥珀褐', phenology: '水始冰', particle: 'mist',
    swatch: '#BE8638', seal: '#3D6278',
    light: { fill: '#8A5B14', ink: '#734A0E' },
    dark: { fill: '#D49E52', ink: '#E8B976' },
  },
  小雪: {
    slug: 'xiaoxue', season: '冬', tone: 'cool', name: '小雪·霜雪青', phenology: '虹藏不见', particle: 'snow',
    swatch: '#9DBBC4', seal: '#6C5682',
    light: { fill: '#406B78', ink: '#325863' },
    dark: { fill: '#96BAC5', ink: '#B5D3DC' },
  },
  大雪: {
    slug: 'daxue', season: '冬', tone: 'cool', name: '大雪·素雪银', phenology: '鹖鴠不鸣', particle: 'snow',
    swatch: '#DCE4E8', seal: '#3E6680',
    light: { fill: '#4B5F6B', ink: '#3A4E59' },
    dark: { fill: '#B9C9D4', ink: '#D6E3EC' },
  },
  冬至: {
    slug: 'dongzhi', season: '冬', tone: 'cool', name: '冬至·墨群青', phenology: '一阳初生', particle: 'snow',
    swatch: '#3F6288', seal: '#B84438',
    light: { fill: '#2E5075', ink: '#234061' },
    dark: { fill: '#789EC7', ink: '#9ABBE0' },
  },
  小寒: {
    slug: 'xiaohan', season: '冬', tone: 'cool', name: '小寒·寒松青', phenology: '雁北乡', particle: 'snow',
    swatch: '#547F90', seal: '#6D5380',
    light: { fill: '#2E5E70', ink: '#234C5C' },
    dark: { fill: '#7AA8BA', ink: '#9BC4D4' },
  },
  大寒: {
    slug: 'dahan', season: '冬', tone: 'cool', name: '大寒·梅绛紫', phenology: '水泽腹坚', particle: 'snow',
    swatch: '#6D527D', seal: '#3B7268',
    light: { fill: '#5A3E6B', ink: '#4A3159' },
    dark: { fill: '#A487B8', ink: '#BEA5D1' },
  },
};

/** 可选扩展：四大传统节日限定色（默认不混入主列表，可由引入方按需启用） */
export const FESTIVAL_PALETTES = [
  {
    id: 'fest-spring',
    name: '岁朝·朱金',
    tone: 'warm',
    note: '爆竹迎岁朝',
    phenology: '爆竹迎岁朝',
    swatch: '#C83228',
    seal: '#D8A236',
    particle: 'firework',
    isFestival: true,
    light: { fill: '#B0251C', ink: '#961D15' },
    dark: { fill: '#E66055', ink: '#F5837A' },
  },
  {
    id: 'fest-lantern',
    name: '上元·灯火',
    tone: 'warm',
    note: '东风夜放花千树',
    phenology: '东风夜放花千树',
    swatch: '#E39434',
    seal: '#C44032',
    particle: 'lantern',
    isFestival: true,
    light: { fill: '#A35B0A', ink: '#8A4A05' },
    dark: { fill: '#F0A94A', ink: '#FAC373' },
  },
  {
    id: 'fest-dragon',
    name: '端午·艾青',
    tone: 'cool',
    note: '艾蒲青翠挂门楣',
    phenology: '艾蒲青翠挂门楣',
    swatch: '#4E8E6E',
    seal: '#D49830',
    particle: 'mugwort',
    isFestival: true,
    light: { fill: '#2B684A', ink: '#21543B' },
    dark: { fill: '#69AD8B', ink: '#8AC9AA' },
  },
  {
    id: 'fest-midautumn',
    name: '中秋·桂魄',
    tone: 'warm',
    note: '桂影满月白',
    phenology: '桂影满月白',
    swatch: '#DFBC58',
    seal: '#5B7FA3',
    particle: 'osmanthus',
    isFestival: true,
    light: { fill: '#8F6A0E', ink: '#785708' },
    dark: { fill: '#E8C86B', ink: '#F5DC8E' },
  },
];

/** 可选扩展：隐藏雅色彩蛋（默认不展示，可由引入方做解锁彩蛋） */
export const EASTER_PALETTES = [
  {
    id: 'easter-qianli',
    name: '千里江山·青绿',
    tone: 'cool',
    note: '石青石绿配泥金',
    phenology: '石青石绿配泥金',
    swatch: '#3B8A82',
    seal: '#C88E38',
    particle: 'goldmist',
    isEaster: true,
    light: { fill: '#236B64', ink: '#1A5751' },
    dark: { fill: '#5FB3AA', ink: '#82CFC7' },
  },
  {
    id: 'easter-ruyao',
    name: '汝窑·雨过天青',
    tone: 'cool',
    note: '天青釉色嵌朱印',
    phenology: '天青釉色嵌朱印',
    swatch: '#84B7BF',
    seal: '#C24A3E',
    particle: 'crackle',
    isEaster: true,
    light: { fill: '#36727D', ink: '#295D66' },
    dark: { fill: '#88BFC7', ink: '#A8D6DD' },
  },
];

/** 按立春起序的 24 节气可选色彩列表 */
export const SOLAR_PALETTES = SOLAR_TERMS.map(({ term, slug }) => {
  const meta = SOLAR_TERM_THEMES[term];
  return {
    id: `solar-${slug}`,
    slug,
    term,
    season: meta.season,
    tone: meta.tone,
    name: meta.name,
    note: meta.phenology,
    phenology: meta.phenology,
    particle: meta.particle,
    swatch: meta.swatch,
    seal: meta.seal,
    isSolarTerm: true,
    light: { ...meta.light },
    dark: { ...meta.dark },
  };
});

/** 按四季分组的 24 节气色彩 */
export const SOLAR_PALETTES_BY_SEASON = ['春', '夏', '秋', '冬'].map((season) => ({
  season,
  items: SOLAR_PALETTES.filter((item) => item.season === season),
}));

/** 动态节气色彩条目 */
export const AUTO_SOLAR_PALETTE = {
  id: 'auto',
  name: '四时流转',
  swatch: 'linear-gradient(135deg, #7AAED6 0%, #E9C358 100%)',
  dynamic: true,
};

/** 内置主列表（1 动态 + 8 静态 = 九宫格） */
export const BUILTIN_PALETTES = [AUTO_SOLAR_PALETTE, ...STATIC_PALETTES];

/** 全部可静态编译的扩展色板集合 */
export const ALL_SPECIAL_PALETTES = [...FESTIVAL_PALETTES, ...EASTER_PALETTES];

/** 兼容旧导出名 */
export const STATIC_THEMES = STATIC_PALETTES;
export const AUTO_SOLAR_THEME = AUTO_SOLAR_PALETTE;
export const BUILTIN_THEMES = BUILTIN_PALETTES;
export const DEFAULT_DARK_BG = '#151515';

/**
 * 规范化外部传入的色彩 ID：
 * - 兼容旧静态 ID（default -> tianqing / red -> zhusha / gold -> liujin / cyan -> dailan）
 * - 支持 24 节气 ID（'solar-qingming'）、slug（'qingming'）或中文名（'清明'）
 * - 支持节日与彩蛋 ID（'fest-spring' / 'easter-qianli'）
 */
export function normalizePaletteId(input, solarTermThemes = SOLAR_TERM_THEMES) {
  if (!input || input === 'auto') return 'auto';
  if (typeof input !== 'string') return 'tianqing';
  if (LEGACY_PALETTE_ALIASES[input]) return LEGACY_PALETTE_ALIASES[input];
  if (input.startsWith('solar-') || input.startsWith('fest-') || input.startsWith('easter-')) {
    return input;
  }
  if (solarTermThemes[input]) {
    const slug = solarTermThemes[input].slug || getSolarTermSlug(input);
    return `solar-${slug}`;
  }
  const bySlug = Object.values(solarTermThemes).find((meta) => meta.slug === input);
  if (bySlug) return `solar-${bySlug.slug}`;
  return input;
}

function materializeRecord(meta, { id, cssId, isDark, isDynamic = false, isSolarTerm = false, solarTerm = null }) {
  const modeKey = isDark ? 'dark' : 'light';
  const modeSpec = meta[modeKey] || meta.light || meta;
  const fill = modeSpec.fill || modeSpec.primaryColor || meta.swatch;
  const ink = modeSpec.ink || modeSpec.accentColor || fill;
  const swatchColor = isDark
    ? meta.darkSwatch || meta.swatch
    : meta.lightSwatch || meta.swatch;
  const displayName = isDark
    ? meta.darkName || meta.name
    : meta.lightName || meta.name;

  return {
    id,
    cssId,
    solarTerm,
    season: meta.season || null,
    tone: meta.tone || 'neutral',
    note: meta.note || meta.phenology || '',
    phenology: meta.phenology || meta.note || '',
    particle: meta.particle || null,
    name: displayName,
    baseName: meta.name,
    swatch: swatchColor,
    displaySwatch: meta.swatch,
    fill,
    ink,
    seal: meta.seal || '#C4473A',
    primaryBorder: modeSpec.primaryBorder || null,
    deepDark: Boolean(meta.deepDark || modeSpec.deepDark),
    // 兼容旧字段名
    primaryColor: fill,
    accentColor: ink,
    bgColor: modeSpec.bgColor || null,
    isDynamic,
    isSolarTerm,
    isFestival: Boolean(meta.isFestival),
    isEaster: Boolean(meta.isEaster),
  };
}

/**
 * 将任意色彩项解析为当前明暗下的双轨锚点对象。
 */
export function resolvePaletteConfig(paletteId, options = {}) {
  const {
    isDark = false,
    palettes = options.themes || BUILTIN_PALETTES,
    solarTermThemes = SOLAR_TERM_THEMES,
    resolveSolarTerm = getSolarTerm,
    date = new Date(),
  } = options;

  const normalizedId = normalizePaletteId(paletteId, solarTermThemes);

  // 1. 智能动态（按当前节气解析）
  if (normalizedId === 'auto') {
    const term = resolveSolarTerm(date);
    const termMeta = solarTermThemes[term] || solarTermThemes['立春'];
    const slug = termMeta.slug || getSolarTermSlug(term);
    return materializeRecord(termMeta, {
      id: 'auto',
      cssId: `solar-${slug}`,
      isDark,
      isDynamic: true,
      isSolarTerm: true,
      solarTerm: term,
    });
  }

  // 2. 显式指定 24 节气
  if (normalizedId.startsWith('solar-')) {
    const slug = normalizedId.slice(6);
    const entry = Object.entries(solarTermThemes).find(([, v]) => v.slug === slug);
    if (entry) {
      const [term, termMeta] = entry;
      return materializeRecord(termMeta, {
        id: normalizedId,
        cssId: normalizedId,
        isDark,
        isDynamic: false,
        isSolarTerm: true,
        solarTerm: term,
      });
    }
  }

  // 3. 节日限定色 & 隐藏雅色
  const special = ALL_SPECIAL_PALETTES.find((item) => item.id === normalizedId);
  if (special) {
    return materializeRecord(special, {
      id: special.id,
      cssId: special.id,
      isDark,
    });
  }

  // 4. 静态预设或自定义注册色彩
  const matched =
    palettes.find((t) => t.id === normalizedId && !t.dynamic) ||
    palettes.find((t) => t.id === 'tianqing' && !t.dynamic) ||
    STATIC_PALETTES.find((t) => t.id === 'tianqing') ||
    STATIC_PALETTES[0];

  return materializeRecord(matched, {
    id: matched.id,
    cssId: matched.id,
    isDark,
  });
}

export const resolveThemeConfig = resolvePaletteConfig;
