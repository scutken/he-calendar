/**
 * 天气数据模型转换层
 * 将彩云天气（天气）与高德地图（城市搜索）的原始响应转换为应用内部格式
 */

/**
 * 彩云天气现象 → 中文描述
 * @type {Record<string, string>}
 */
const SKYCON_MAP = {
  CLEAR_DAY: '晴',
  CLEAR_NIGHT: '晴',
  PARTLY_CLOUDY_DAY: '多云',
  PARTLY_CLOUDY_NIGHT: '多云',
  CLOUDY: '阴',
  LIGHT_HAZE: '轻度霾',
  MODERATE_HAZE: '中度霾',
  HEAVY_HAZE: '重度霾',
  LIGHT_RAIN: '小雨',
  MODERATE_RAIN: '中雨',
  HEAVY_RAIN: '大雨',
  STORM_RAIN: '暴雨',
  FOG: '雾',
  LIGHT_SNOW: '小雪',
  MODERATE_SNOW: '中雪',
  HEAVY_SNOW: '大雪',
  STORM_SNOW: '暴雪',
  DUST: '浮尘',
  SAND: '扬沙',
  WIND: '大风'
}

/**
 * 天气描述 → 表情符号映射
 * @type {Array<[RegExp, string]>}
 */
const WEATHER_ICON_RULES = [
  [/^晴$/, '☀️'],
  [/多云/, '⛅'],
  [/^阴$/, '☁️'],
  [/雷阵雨/, '⛈️'],
  [/大雨|暴雨|大暴雨|特大暴雨/, '⛈️'],
  [/中雨/, '🌧️'],
  [/小雨|阵雨/, '🌦️'],
  [/雨夹雪/, '🌨️'],
  [/中雪|大雪|暴雪/, '❄️'],
  [/小雪|阵雪/, '🌨️'],
  [/雾|霾/, '🌫️'],
  [/扬沙|沙尘暴|浮尘/, '🌪️']
]

/**
 * 根据温度获取对应的颜色编码
 * @param {number} temp - 温度值（摄氏度）
 * @returns {string} 对应的 hex 颜色
 */
export function getTempColor(temp) {
  if (temp <= 0) return '#3b82f6'
  if (temp <= 10) return '#60a5fa'
  if (temp <= 20) return '#22c55e'
  if (temp <= 28) return '#eab308'
  if (temp <= 35) return '#f97316'
  return '#ef4444'
}

/**
 * 根据天气描述文本获取对应的天气 emoji
 * @param {string} weatherText - 天气描述文本（如"晴"、"多云"、"小雨"等）
 * @param {boolean} isNight - 是否为夜间（影响晴/多云图标）
 * @returns {string} 对应的天气 emoji
 */
export function getWeatherIcon(weatherText, isNight = false) {
  if (!weatherText) return isNight ? '🌙' : '🌤️'

  for (const [pattern, icon] of WEATHER_ICON_RULES) {
    if (pattern.test(weatherText)) {
      if (isNight) {
        if (icon === '☀️') return '🌙'
        if (icon === '⛅') return '☁️'
      }
      return icon
    }
  }
  return isNight ? '🌙' : '🌤️'
}

/**
 * 彩云 skycon → 中文描述
 * @param {string} skycon
 * @returns {string}
 */
export function getWeatherTextBySkycon(skycon) {
  return SKYCON_MAP[skycon] || '未知'
}

const roundInt = (value) => {
  const num = Number(value)
  if (!Number.isFinite(num)) return 0
  return Math.round(num)
}

const parseCoordPair = (location) => {
  if (typeof location !== 'string' || !location.includes(',')) {
    return { lon: null, lat: null }
  }
  const parts = location.split(',').map(part => part.trim())
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { lon: null, lat: null }
  }
  const lon = Number(parts[0])
  const lat = Number(parts[1])
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return { lon: null, lat: null }
  }
  return { lon, lat }
}

/**
 * 解析高德输入提示结果（保留向后兼容）
 * 行政区域（市/区/县/镇/乡/街道）优先展示；部分行政区划结果不带坐标，留待选中时再解析
 * @param {Array} tips - 高德 inputtips 的 tips 数组
 * @returns {Array<{name: string, locationKey: string, lat: number|null, lon: number|null, affiliation: string, adcode: string}>}
 */
export function parseLocationResults(tips) {
  if (!Array.isArray(tips)) return []

  const isAdministrative = (name) => /(市|区|县|镇|乡|街道|村|旗|盟|州)$/.test(String(name || ''))

  return tips
    .filter(item => item && item.adcode)
    .map(item => {
      const { lon, lat } = parseCoordPair(item.location)
      const hasCoords = lat !== null && lon !== null
      return {
        name: item.name || '',
        locationKey: `amap:${item.adcode}:${hasCoords ? `${lon},${lat}` : ''}`,
        lat,
        lon,
        affiliation: item.district || '',
        adcode: item.adcode || ''
      }
    })
    .sort((a, b) => Number(isAdministrative(b.name)) - Number(isAdministrative(a.name)))
}

const VIRTUAL_DISTRICT_ADCODES = new Set(['110100', '120100', '310100', '500100', '500200'])
const DISTRICT_LEVEL_RANK = { city: 1, district: 2, street: 3, province: 4 }

/**
 * 解析高德行政区域查询（config/district）结果
 * @param {Array} districts - 高德 district 接口返回的 districts 数组
 * @param {(adcode: string) => {name: string, affiliation: string, fullPath: string, level: number}|null} [resolvePath]
 * @returns {Array<{name: string, locationKey: string, lat: number, lon: number, affiliation: string, adcode: string}>}
 */
export function parseDistrictResults(districts, resolvePath) {
  if (!Array.isArray(districts)) return []

  return districts
    .filter(item => item && item.name && item.level !== 'country' && !VIRTUAL_DISTRICT_ADCODES.has(String(item.adcode || '')))
    .map(item => {
      const { lon, lat } = parseCoordPair(item.center)
      if (lat === null || lon === null) return null

      const adcode = String(item.adcode || '')
      const name = String(item.name || '').trim()
      const ref = typeof resolvePath === 'function' ? resolvePath(adcode) : null
      let affiliation = ''
      if (ref) {
        if (item.level === 'street') {
          affiliation = ref.fullPath
        } else if (ref.name === name) {
          affiliation = ref.affiliation
        } else {
          affiliation = ref.fullPath
        }
      }

      return {
        name,
        locationKey: `amap:${adcode}:${lon},${lat}`,
        lat,
        lon,
        affiliation,
        adcode,
        _rank: DISTRICT_LEVEL_RANK[item.level] || 5
      }
    })
    .filter(Boolean)
    .sort((a, b) => a._rank - b._rank)
    .map(({ _rank, ...rest }) => rest)
}

/**
 * 解析高德地理编码（geocode/geo）结果，用于复合地址（如「高州大坡镇」）兜底搜索
 * @param {Array} geocodes
 * @returns {Array<{name: string, locationKey: string, lat: number, lon: number, affiliation: string, adcode: string}>}
 */
export function parseGeocodeResults(geocodes) {
  if (!Array.isArray(geocodes)) return []

  const textOf = (val) => (typeof val === 'string' ? val.trim() : '')

  return geocodes
    .map(item => {
      if (!item) return null
      const { lon, lat } = parseCoordPair(item.location)
      if (lat === null || lon === null) return null

      const province = textOf(item.province)
      const city = textOf(item.city)
      const district = textOf(item.district)
      const township = textOf(item.township)
      const formatted = textOf(item.formatted_address)

      const parts = []
      for (const p of [province, city, district]) {
        if (p && !parts.includes(p)) parts.push(p)
      }
      const prefix = parts.join('')

      let name = township
      let affiliation = prefix
      if (!name && formatted && prefix && formatted.startsWith(prefix) && formatted.length > prefix.length) {
        name = formatted.slice(prefix.length)
      }
      if (!name) {
        name = district || city || province || formatted
        if (parts.length > 0 && parts[parts.length - 1] === name) {
          affiliation = parts.slice(0, -1).join('')
        }
      }
      if (!name) return null

      const adcode = textOf(item.adcode)
      return {
        name,
        locationKey: `amap:${adcode}:${lon},${lat}`,
        lat,
        lon,
        affiliation,
        adcode
      }
    })
    .filter(Boolean)
}

/**
 * 解析高德逆地理编码结果
 * @param {object} raw - 高德 regeo 原始响应
 * @param {number} lat - 请求纬度
 * @param {number} lon - 请求经度
 * @returns {{name: string, locationKey: string, lat: number, lon: number, affiliation: string}|null}
 */
export function parseRegeo(raw, lat, lon) {
  const regeocode = raw?.regeocode
  if (!regeocode) return null

  const component = regeocode.addressComponent || {}
  const name = component.township || component.district || component.city || component.province || '当前位置'
  const affiliation = [component.province, component.city, component.district]
    .filter(Boolean)
    .join(' ')

  return {
    name,
    locationKey: `amap:${component.adcode || ''}:${lon},${lat}`,
    lat,
    lon,
    affiliation
  }
}

/**
 * 解析当前天气
 * @param {object} realtime - 彩云 result.realtime
 * @returns {{temp: number, feelsLike: number, humidity: number, pressure: number, visibility: number, uvIndex: string, aqi: number|null, pm25: number|null, weather: string, windDir: string, windSpeed: number, icon: string}}
 */
export function parseCurrentWeather(realtime) {
  if (!realtime) return null

  const skycon = String(realtime.skycon || '')
  const weather = getWeatherTextBySkycon(skycon)
  const isNight = skycon.includes('NIGHT')

  return {
    temp: roundInt(realtime.temperature),
    feelsLike: roundInt(realtime.apparent_temperature),
    humidity: Math.round(Number(realtime.humidity || 0) * 100),
    pressure: Math.round(Number(realtime.pressure || 0) / 100),
    visibility: roundInt(realtime.visibility),
    uvIndex: String(realtime.life_index?.ultraviolet?.index ?? ''),
    aqi: Number.isFinite(Number(realtime.air_quality?.aqi?.chn)) ? Number(realtime.air_quality.aqi.chn) : null,
    pm25: Number.isFinite(Number(realtime.air_quality?.pm25)) ? Number(realtime.air_quality.pm25) : null,
    weather,
    windDir: String(realtime.wind?.direction ?? ''),
    windSpeed: roundInt(realtime.wind?.speed),
    icon: getWeatherIcon(weather, isNight)
  }
}

/**
 * 解析逐日预报
 * @param {object} daily - 彩云 result.daily
 * @returns {Array<{date: string, maxTemp: number, minTemp: number, weatherDay: string, weatherNight: string, icon: string, windDir: string, windSpeed: string, sunRise: string, sunSet: string}>}
 */
export function parseDailyForecast(daily) {
  if (!daily) return []

  const temperatures = daily.temperature || []
  const skycons = daily.skycon || []
  const astro = daily.astro || []
  const winds = daily.wind || []

  return temperatures.map((item, index) => {
    const skycon = skycons[index]?.value || ''
    const weatherDay = getWeatherTextBySkycon(skycon)
    const sunItem = astro[index] || {}
    const windItem = winds[index]?.avg || {}

    return {
      date: String(item.date || '').slice(0, 10),
      maxTemp: roundInt(item.max),
      minTemp: roundInt(item.min),
      weatherDay,
      weatherNight: weatherDay,
      icon: getWeatherIcon(weatherDay),
      windDir: String(windItem.direction ?? ''),
      windSpeed: String(roundInt(windItem.speed)),
      sunRise: sunItem.sunrise?.time || '',
      sunSet: sunItem.sunset?.time || ''
    }
  })
}

/**
 * 解析逐小时预报
 * @param {object} hourly - 彩云 result.hourly
 * @returns {Array<{hour: string, temp: number, weather: string, icon: string, isNight: boolean}>}
 */
export function parseHourlyForecast(hourly) {
  if (!hourly) return []

  const temperatures = hourly.temperature || []
  const skycons = hourly.skycon || []

  return temperatures.map((item, index) => {
    const datetime = String(item.datetime || '')
    const hour = datetime.slice(11, 13)
    const skycon = String(skycons[index]?.value || '')
    const weather = getWeatherTextBySkycon(skycon)
    const isNight = skycon.includes('NIGHT')

    return {
      hour: `${hour || '00'}:00`,
      temp: roundInt(item.value),
      weather,
      icon: getWeatherIcon(weather, isNight),
      isNight
    }
  })
}
