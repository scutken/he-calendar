/**
 * 天气业务逻辑层
 * 串联 API 调用层与数据模型转换层，提供上层业务所需的完整接口
 */

import { searchCity, getLocationByGeo, getForecastWeather, geocodeAddress, ApiError } from './weather-api.js'
import {
  parseDistrictResults,
  parseGeocodeResults,
  parseRegeo,
  parseCurrentWeather,
  parseDailyForecast,
  parseHourlyForecast
} from './weather-models.js'
import { loadChinaRegions, searchLocalRegions } from './china-regions.js'

// ─── 自定义错误类 ────────────────────────────────────────────

/**
 * 定位相关错误
 */
export class LocationError extends Error {
  /**
   * @param {string} message - 错误描述
   * @param {'PERMISSION_DENIED'|'POSITION_UNAVAILABLE'|'TIMEOUT'|'GEO_FAILED'} code - 错误码
   */
  constructor(message, code) {
    super(message)
    this.name = 'LocationError'
    this.code = code
  }
}

/**
 * 天气数据相关错误
 */
export class WeatherError extends Error {
  /**
   * @param {string} message - 错误描述
   * @param {'NO_LOCATION_KEY'|'FETCH_FAILED'|'PARSE_FAILED'|'TIMEOUT'|'NETWORK'|'RATE_LIMITED'|'QUOTA'|'INVALID_KEY'|'UPSTREAM'} code - 错误码
   */
  constructor(message, code) {
    super(message)
    this.name = 'WeatherError'
    this.code = code
  }
}

// ─── 常量 ────────────────────────────────────────────────────

/** 地理定位超时时间（毫秒） */
const GEO_TIMEOUT = 8000

/** 地理定位缓存时间（毫秒），10 分钟 */
const GEO_MAX_AGE = 10 * 60 * 1000

// ─── 错误转换 ────────────────────────────────────────────────

const toWeatherError = (error) => {
  if (error instanceof WeatherError) return error
  if (error instanceof ApiError) {
    return new WeatherError(error.message, error.code)
  }
  return new WeatherError('天气数据获取失败', 'FETCH_FAILED')
}

/**
 * 把错误转换成给用户看的文案
 * @param {unknown} error
 * @returns {string}
 */
export function describeWeatherError(error) {
  if (error instanceof LocationError) {
    if (error.code === 'PERMISSION_DENIED') return '定位权限被拒绝，请允许定位后重试'
    if (error.code === 'TIMEOUT') return '定位超时，请稍后重试'
    return '定位失败，请稍后重试'
  }

  const code = error?.code
  switch (code) {
    case 'TIMEOUT':
      return '天气请求超时，请稍后重试'
    case 'NETWORK':
      return '网络异常，无法获取天气'
    case 'RATE_LIMITED':
      return '天气服务繁忙，请稍后重试'
    case 'QUOTA':
      return '今日天气额度已用完，可在设置中填写自己的彩云 token'
    case 'INVALID_KEY':
      return '天气服务密钥无效，请检查设置中的 token'
    case 'GEO_FAILED':
      return '未能识别当前位置，请手动搜索城市'
    case 'PARSE_FAILED':
      return '天气数据异常，请稍后重试'
    default:
      return '天气获取失败，请稍后重试'
  }
}

// ─── 业务函数 ────────────────────────────────────────────────

const TOWNSHIP_QUERY_RE = /(镇|乡|街道|村|苏木)$/

const mergeLocationResults = (primary, secondary) => {
  const seen = new Set()
  const out = []
  for (const list of [primary, secondary]) {
    for (const item of list || []) {
      const dedupeKey = `${item.adcode || ''}:${item.name}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      out.push(item)
    }
  }
  return out
}

/**
 * 城市搜索（省市区县本地离线秒搜；乡镇/街道或未命中时走高德 15 万/月行政区域查询与地理编码兜底）
 * @param {string} query - 搜索关键词（城市 / 区县 / 乡镇）
 * @param {{ remote?: boolean }} [options] - remote=true 时强制联机补充乡镇/街道结果
 * @returns {Promise<Array<{name: string, locationKey: string, lat: number, lon: number, affiliation: string, adcode?: string, _source?: 'local'|'remote'}>>}
 * @throws {WeatherError} 远端搜索失败且本地无结果时
 */
export async function searchLocations(query, options = {}) {
  const q = String(query || '').trim()
  if (q.length < 2) {
    return []
  }

  const forceRemote = Boolean(options?.remote)
  const localResults = await searchLocalRegions(q)
  const looksLikeTownship = TOWNSHIP_QUERY_RE.test(q)

  // 本地省市区县已命中且非乡镇词、未强制联网：直接返回，0 配额消耗
  if (!forceRemote && localResults.length > 0 && !looksLikeTownship) {
    return localResults.map(item => ({ ...item, _source: 'local' }))
  }

  try {
    const [{ adcodePathMap }, districtRaw] = await Promise.all([
      loadChinaRegions(),
      searchCity(q)
    ])
    const resolvePath = (adcode) =>
      adcodePathMap.get(adcode)
      || adcodePathMap.get(`${adcode.slice(0, 4)}00`)
      || adcodePathMap.get(`${adcode.slice(0, 2)}0000`)
      || null

    let remoteResults = parseDistrictResults(districtRaw?.districts, resolvePath)

    // 复合地名（如「高州大坡镇」）在 district 无结果时，用地理编码（同属 15 万/月）兜底
    if (remoteResults.length === 0) {
      const geoRaw = await geocodeAddress(q)
      remoteResults = parseGeocodeResults(geoRaw?.geocodes)
    }

    const taggedRemote = remoteResults.map(item => ({ ...item, _source: 'remote' }))
    const taggedLocal = localResults.map(item => ({ ...item, _source: 'local' }))

    return looksLikeTownship
      ? mergeLocationResults(taggedRemote, taggedLocal)
      : mergeLocationResults(taggedLocal, taggedRemote)
  } catch (error) {
    // 远端异常时若本地已有候选，降级返回本地结果
    if (localResults.length > 0 && !forceRemote) {
      return localResults.map(item => ({ ...item, _source: 'local' }))
    }
    throw toWeatherError(error)
  }
}

/**
 * 补全地点坐标
 * 高德输入提示里的行政区划结果可能只有 adcode、没有坐标，这里用地理编码补一次
 * @param {{name: string, affiliation?: string, adcode?: string, lat?: number|null, lon?: number|null}} location
 * @returns {Promise<{name: string, locationKey: string, lat: number, lon: number, affiliation: string}>}
 * @throws {WeatherError} 无法解析坐标时
 */
export async function resolveLocation(location) {
  if (!location) {
    throw new WeatherError('缺少地点信息', 'NO_LOCATION_KEY')
  }
  if (Number.isFinite(location.lat) && Number.isFinite(location.lon)) {
    return location
  }

  const affiliation = String(location.affiliation || '').trim()
  const name = String(location.name || '').trim()
  const address = (affiliation && name && affiliation.endsWith(name))
    ? affiliation
    : `${affiliation}${name}`.trim()
  if (!address) {
    throw new WeatherError('无法解析该地点的坐标', 'GEO_FAILED')
  }

  let raw
  try {
    raw = await geocodeAddress(address)
  } catch (error) {
    throw toWeatherError(error)
  }

  const geocode = raw?.geocodes?.[0]
  const rawLocation = geocode?.location
  const parts = typeof rawLocation === 'string' && rawLocation.includes(',')
    ? rawLocation.split(',').map(part => part.trim())
    : []
  const lon = parts.length === 2 && parts[0] ? Number(parts[0]) : Number.NaN
  const lat = parts.length === 2 && parts[1] ? Number(parts[1]) : Number.NaN
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new WeatherError('无法解析该地点的坐标', 'GEO_FAILED')
  }

  return {
    ...location,
    lat,
    lon,
    locationKey: `amap:${geocode.adcode || location.adcode || ''}:${lon},${lat}`
  }
}

/**
 * 反向地理编码（经纬度 → 城市信息）
 * @param {number} lat - 纬度
 * @param {number} lon - 经度
 * @returns {Promise<{name: string, locationKey: string, lat: number, lon: number, affiliation: string}>}
 * @throws {LocationError} 当反向编码失败时抛出 GEO_FAILED
 */
export async function reverseGeocode(lat, lon) {
  try {
    const raw = await getLocationByGeo(lat, lon)
    const location = parseRegeo(raw, lat, lon)

    if (!location) {
      throw new LocationError('反向地理编码未找到匹配的城市', 'GEO_FAILED')
    }

    return location
  } catch (error) {
    if (error instanceof LocationError) {
      throw error
    }
    throw new LocationError(`反向地理编码失败: ${error.message}`, 'GEO_FAILED')
  }
}

/**
 * 获取完整天气数据
 * @param {{lat: number, lon: number, locationKey: string, name?: string}} location - 位置信息
 * @returns {Promise<{current: object|null, daily: Array, hourly: Array, locationName: string, keypoint: string}>}
 * @throws {WeatherError} 当经纬度缺失或请求失败时
 */
export async function fetchWeatherData(location) {
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lon)) {
    throw new WeatherError('缺少有效的经纬度信息', 'NO_LOCATION_KEY')
  }

  let rawData
  try {
    rawData = await getForecastWeather(location.lat, location.lon)
  } catch (error) {
    throw toWeatherError(error)
  }

  const result = rawData?.result || {}

  // 优雅降级：各部分独立解析，某部分失败不影响其他
  let current = null
  let daily = []
  let hourly = []

  try {
    current = parseCurrentWeather(result.realtime)
  } catch (error) {
    console.warn('[weather-service] 当前天气解析失败:', error.message)
  }

  try {
    daily = parseDailyForecast(result.daily)
  } catch (error) {
    console.warn('[weather-service] 逐日预报解析失败:', error.message)
  }

  try {
    hourly = parseHourlyForecast(result.hourly)
  } catch (error) {
    console.warn('[weather-service] 逐小时预报解析失败:', error.message)
  }

  // 三块数据都为空，说明上游返回异常，明确报错而不是显示空卡片
  if (!current && daily.length === 0 && hourly.length === 0) {
    throw new WeatherError('天气数据为空', 'PARSE_FAILED')
  }

  return {
    current,
    daily,
    hourly,
    locationName: location.name || '',
    keypoint: result.forecast_keypoint || ''
  }
}

/**
 * 获取浏览器地理定位
 * 封装 navigator.geolocation.getCurrentPosition 为 Promise
 * @returns {Promise<{lat: number, lon: number}>} 经纬度
 * @throws {LocationError} 根据失败原因抛出对应错误码
 */
export function getGeolocation() {
  return new Promise((resolve, reject) => {
    if (!navigator || !navigator.geolocation) {
      reject(new LocationError('当前环境不支持地理定位', 'POSITION_UNAVAILABLE'))
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lon: position.coords.longitude
        })
      },
      (error) => {
        switch (error.code) {
          case error.PERMISSION_DENIED:
            reject(new LocationError('用户拒绝了地理定位权限', 'PERMISSION_DENIED'))
            break
          case error.POSITION_UNAVAILABLE:
            reject(new LocationError('无法获取当前位置信息', 'POSITION_UNAVAILABLE'))
            break
          case error.TIMEOUT:
            reject(new LocationError('地理定位请求超时', 'TIMEOUT'))
            break
          default:
            reject(new LocationError(`地理定位失败: ${error.message}`, 'POSITION_UNAVAILABLE'))
        }
      },
      {
        enableHighAccuracy: false,
        timeout: GEO_TIMEOUT,
        maximumAge: GEO_MAX_AGE
      }
    )
  })
}

/**
 * 自动定位 + 获取天气的组合流程
 * 1. 浏览器定位获取经纬度
 * 2. 反向地理编码获取城市名
 * 3. 获取天气数据
 * @returns {Promise<{weatherData: {current: object|null, daily: Array, hourly: Array, locationName: string}, location: {name: string, locationKey: string, lat: number, lon: number}}>}
 * @throws {LocationError} 定位或反向编码失败时
 * @throws {WeatherError} 天气数据获取失败时
 */
export async function autoLocateAndFetch() {
  // Step 1: 获取经纬度
  const coords = await getGeolocation()

  // Step 2: 反向地理编码
  const locationInfo = await reverseGeocode(coords.lat, coords.lon)

  // Step 3: 获取天气数据
  const weatherData = await fetchWeatherData(locationInfo)

  return {
    weatherData,
    location: {
      name: locationInfo.name,
      locationKey: locationInfo.locationKey,
      lat: locationInfo.lat,
      lon: locationInfo.lon
    }
  }
}
