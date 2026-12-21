/**
 * 零依赖二十四节气计算器（基于太阳视黄经 Jean Meeus 算法，按北京时间 UTC+8 判日）。
 * 适用范围广（1900-2100+），同时允许业务方通过 createThemeManager({ resolveSolarTerm }) 注入 tyme4ts 等外部实现。
 */

const DEG_TO_RAD = Math.PI / 180;

/** 按视黄经 0°（春分）起，每 15° 一节气 */
export const SOLAR_TERMS_BY_LONGITUDE = [
  { term: '春分', slug: 'chunfen' },
  { term: '清明', slug: 'qingming' },
  { term: '谷雨', slug: 'guyu' },
  { term: '立夏', slug: 'lixia' },
  { term: '小满', slug: 'xiaoman' },
  { term: '芒种', slug: 'mangzhong' },
  { term: '夏至', slug: 'xiazhi' },
  { term: '小暑', slug: 'xiaoshu' },
  { term: '大暑', slug: 'dashu' },
  { term: '立秋', slug: 'liqiu' },
  { term: '处暑', slug: 'chushu' },
  { term: '白露', slug: 'bailu' },
  { term: '秋分', slug: 'qiufen' },
  { term: '寒露', slug: 'hanlu' },
  { term: '霜降', slug: 'shuangjiang' },
  { term: '立冬', slug: 'lidong' },
  { term: '小雪', slug: 'xiaoxue' },
  { term: '大雪', slug: 'daxue' },
  { term: '冬至', slug: 'dongzhi' },
  { term: '小寒', slug: 'xiaohan' },
  { term: '大寒', slug: 'dahan' },
  { term: '立春', slug: 'lichun' },
  { term: '雨水', slug: 'yushui' },
  { term: '惊蛰', slug: 'jingzhe' },
];

/** 按传统立春起排序的 24 节气列表 */
export const SOLAR_TERMS = [
  ...SOLAR_TERMS_BY_LONGITUDE.slice(21),
  ...SOLAR_TERMS_BY_LONGITUDE.slice(0, 21),
];

const SLUG_BY_TERM = Object.fromEntries(SOLAR_TERMS.map((item) => [item.term, item.slug]));
const TERM_BY_SLUG = Object.fromEntries(SOLAR_TERMS.map((item) => [item.slug, item.term]));

function normalizeDeg(deg) {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * 计算给定儒略历书日 JDE 的太阳视黄经（单位：度，0-360）
 */
export function getSolarApparentLongitude(jde) {
  const t = (jde - 2451545.0) / 36525.0;
  const t2 = t * t;
  const l0 = normalizeDeg(280.46646 + 36000.76983 * t + 0.0003032 * t2);
  const m = normalizeDeg(357.52911 + 35999.05029 * t - 0.0001537 * t2);
  const mRad = m * DEG_TO_RAD;

  const c =
    (1.914602 - 0.004817 * t - 0.000014 * t2) * Math.sin(mRad) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * mRad) +
    0.000289 * Math.sin(3 * mRad);

  const trueLon = l0 + c;
  const omega = (125.04 - 1934.136 * t) * DEG_TO_RAD;
  const apparentLon = trueLon - 0.00569 - 0.00478 * Math.sin(omega);
  return normalizeDeg(apparentLon);
}

/**
 * 获取指定公历日期所属的节气名称（按北京时间 UTC+8 当天 23:59:59 判定）。
 * 若当天交节，即归入该新节气，与 he-calendar 原有逻辑一致。
 *
 * @param {Date} [date=new Date()]
 * @returns {string} 节气中文名，如 '立春'
 */
export function getSolarTerm(date = new Date()) {
  return getSolarTermFromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * 按公历年月日获取所属节气中文名。
 */
export function getSolarTermFromYmd(year, month, day) {
  // 北京时间当天 23:59:59 对应 UTC 当天 15:59:59，附加 ΔT ≈ 69s
  const utcMs = Date.UTC(year, month - 1, day, 15, 59, 59);
  const jde = utcMs / 86400000 + 2440587.5 + 69 / 86400;
  const lon = getSolarApparentLongitude(jde);
  const idx = Math.floor(lon / 15) % 24;
  return SOLAR_TERMS_BY_LONGITUDE[idx].term;
}

export function getSolarTermSlug(term) {
  return SLUG_BY_TERM[term] || 'lichun';
}

export function getSolarTermBySlug(slug) {
  return TERM_BY_SLUG[slug] || null;
}
