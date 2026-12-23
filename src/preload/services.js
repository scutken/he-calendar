const {
  SolarDay,
  LunarDay,
  LunarMonth,
  LunarYear,
  SolarTerm,
  LegalHoliday,
  SolarFestival,
  LunarFestival,
  Taboo,
  PengZu,
  FetusDay,
} = require('tyme4ts')
const {
  getDateInfo,
  getAlmanac,
  getFestivals,
  searchNextFestival,
  getShichen,
} = require('./calendar-core.js')

// ============================================================
// 共享纯历法计算类给前端（零 Node 原生能力，避免 uTools 包内重复打包 tyme4ts）
// ============================================================
if (typeof window !== 'undefined') {
  window.__heCalendarTyme = Object.freeze({
    SolarDay,
    LunarDay,
    LunarMonth,
    LunarYear,
    SolarTerm,
    LegalHoliday,
    SolarFestival,
    LunarFestival,
    Taboo,
    PengZu,
    FetusDay,
  })
}

// ============================================================
// 工具注册
// ============================================================

/**
 * get_date_info — 完整日历信息
 */
utools.registerTool('get_date_info', getDateInfo)

/**
 * get_almanac — 黄历宜忌
 */
utools.registerTool('get_almanac', getAlmanac)

/**
 * get_festivals — 日期范围内的节日
 */
utools.registerTool('get_festivals', getFestivals)

/**
 * search_next_festival — 查找下一个指定节日
 */
utools.registerTool('search_next_festival', searchNextFestival)

utools.registerTool('get_shichen', getShichen)
