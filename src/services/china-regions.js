/**
 * 本地中国行政区划检索与 adcode 归属地映射
 *
 * 覆盖全国省 / 市 / 区县及直筒子市下辖镇街，采用动态导入按需加载，
 * 常见城市与区县搜索零网络请求、不消耗高德配额；
 * 当远端行政区域查询返回乡镇/街道时，可通过其继承的区县 adcode 直接补全完整归属地。
 */

const VIRTUAL_ADCODES = new Set(['110100', '120100', '310100', '500100', '500200'])
const MUNICIPALITY_OR_SAR = new Set(['110000', '120000', '310000', '500000', '810000', '820000'])

const SUFFIX_RE = /(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|自治州|自治县|自治旗|地区|省|市|区|县|盟|旗)$/

const stripSuffix = (name) => String(name || '').replace(SUFFIX_RE, '')

let loadPromise = null

const buildIndex = (tree) => {
  const entries = []
  const adcodePathMap = new Map()

  const walk = (nodes, ancestors) => {
    for (const node of nodes || []) {
      const [adcode, name, lon, lat, level, children] = node
      const isVirtual = VIRTUAL_ADCODES.has(adcode)
      const nextAncestors = isVirtual ? ancestors : [...ancestors, name]

      if (!isVirtual) {
        const affiliation = ancestors.join('')
        const fullPath = nextAncestors.join('')

        if (adcode && !adcodePathMap.has(adcode)) {
          adcodePathMap.set(adcode, { name, affiliation, fullPath, level })
        }

        // 有效坐标才进入可选项
        if (Number.isFinite(lon) && Number.isFinite(lat) && !(lon === 0 && lat === 0)) {
          const tier = MUNICIPALITY_OR_SAR.has(adcode)
            ? 2
            : level === 2
              ? 2
              : level === 3
                ? 3
                : level === 4
                  ? 4
                  : 5 // 普通省份排在市/区县之后

          entries.push({
            adcode,
            name,
            shortName: stripSuffix(name),
            affiliation,
            fullPath,
            lon,
            lat,
            level,
            tier
          })
        }
      }

      if (children && children.length > 0) {
        walk(children, nextAncestors)
      }
    }
  }

  walk(tree, [])
  return { entries, adcodePathMap }
}

/**
 * 懒加载中国行政区划索引（单例缓存）
 */
export const loadChinaRegions = () => {
  if (!loadPromise) {
    loadPromise = import('./china-regions-data.js').then((mod) => buildIndex(mod.CHINA_REGIONS_TREE))
  }
  return loadPromise
}

/**
 * 按 adcode 查完整行政区路径（如 440981 → "广东省茂名市高州市"）
 * @param {string} adcode
 * @returns {Promise<{name: string, affiliation: string, fullPath: string, level: number}|null>}
 */
export async function lookupRegionByAdcode(adcode) {
  const code = String(adcode || '').trim()
  if (!code) return null
  const { adcodePathMap } = await loadChinaRegions()
  return (
    adcodePathMap.get(code)
    || adcodePathMap.get(`${code.slice(0, 4)}00`)
    || adcodePathMap.get(`${code.slice(0, 2)}0000`)
    || null
  )
}

/**
 * 本地离线检索省 / 市 / 区县
 * @param {string} query
 * @param {number} [limit=10]
 * @returns {Promise<Array<{name: string, locationKey: string, lat: number, lon: number, affiliation: string, adcode: string}>>}
 */
export async function searchLocalRegions(query, limit = 10) {
  const raw = String(query || '').trim()
  if (raw.length < 2) return []

  const { entries } = await loadChinaRegions()
  const tokens = raw.split(/\s+/).filter(Boolean)
  const joined = tokens.join('')
  const stripped = stripSuffix(joined)

  const scored = []
  for (const entry of entries) {
    let score = 0

    if (tokens.length === 1) {
      if (entry.name === joined || (stripped.length >= 2 && entry.shortName === stripped)) {
        score = 100
      } else if (
        joined.length >= 4
        && entry.shortName.length >= 2
        && (joined.endsWith(entry.shortName) || joined.endsWith(entry.name))
      ) {
        const suffixLen = joined.endsWith(entry.name) ? entry.name.length : entry.shortName.length
        const prefix = joined.slice(0, -suffixLen)
        if (prefix.length >= 2 && entry.affiliation.includes(prefix)) {
          score = 90
        } else {
          continue
        }
      } else if (entry.name.startsWith(joined)) {
        score = 80
      } else if (entry.name.includes(joined)) {
        score = 60
      } else if (entry.fullPath.includes(joined)) {
        score = 40
      } else {
        continue
      }
    } else {
      if (tokens.every((t) => entry.fullPath.includes(t))) {
        const last = tokens[tokens.length - 1]
        score = entry.name.includes(last) ? 75 : 45
      } else {
        continue
      }
    }

    // 行政层级越高优先级越高（直辖市/地级市 > 区县 > 直筒子市镇街 > 普通省）
    const rank = score * 10 - entry.tier
    scored.push({ entry, rank })
  }

  scored.sort((a, b) => b.rank - a.rank || a.entry.name.length - b.entry.name.length)

  return scored.slice(0, limit).map(({ entry }) => ({
    name: entry.name,
    locationKey: `amap:${entry.adcode}:${entry.lon},${entry.lat}`,
    lat: entry.lat,
    lon: entry.lon,
    affiliation: entry.affiliation,
    adcode: entry.adcode
  }))
}
