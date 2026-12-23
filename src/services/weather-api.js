/**
 * 天气 / 城市搜索 API 封装
 *
 * 数据源：
 * - 天气：彩云天气（api.caiyunapp.com）
 * - 城市搜索 / 逆地理：高德地图 Web 服务（restapi.amap.com）
 *
 * 默认请求走自建代理（EdgeOne Edge Function / Vite dev middleware），
 * 密钥只保存在服务端，不下发到前端包。
 * 用户可在设置中填写自己的 token / key（仅保存在本机）：
 * - 网页端：受 CORS 限制，通过请求头透传给同源代理；
 * - uTools 端：Electron 无 CORS 限制，填写自有 token / key 后直连彩云 / 高德官方接口。
 */

const CAIYUN_BASE = 'https://api.caiyunapp.com/v2.6'
const AMAP_BASE = 'https://restapi.amap.com/v3'

const isUtoolsEnv = () => typeof window !== 'undefined' && !!window.utools
const isDev = Boolean(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV)

/** 代理地址：开发模式走本地 Vite 代理；uTools 正式环境走绝对地址；网页端用同源相对地址 */
const getApiBase = () => (isDev ? '/api' : (isUtoolsEnv() ? 'https://cal.heshe.tech/api' : '/api'))

/** 请求超时时间（毫秒） */
const REQUEST_TIMEOUT = 15000

/** 用户自填凭据的本地存储键（只存本机，不写入同步数据库） */
const TOKEN_STORAGE_KEY = 'calendar-caiyun-token'
const AMAP_STORAGE_KEY = 'calendar-amap-key'

/**
 * 接口错误，code 用于上层给出可操作的提示
 */
export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {'TIMEOUT'|'NETWORK'|'RATE_LIMITED'|'QUOTA'|'INVALID_KEY'|'UPSTREAM'} code
   * @param {number} [status]
   */
  constructor(message, code = 'UPSTREAM', status = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

const readLocal = (key) => {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

const writeLocal = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    /* 隐私模式等场景下忽略 */
  }
}

export const getUserCaiyunToken = () => readLocal(TOKEN_STORAGE_KEY)
export const setUserCaiyunToken = (value) => writeLocal(TOKEN_STORAGE_KEY, String(value || '').trim())
export const getUserAmapKey = () => readLocal(AMAP_STORAGE_KEY)
export const setUserAmapKey = (value) => writeLocal(AMAP_STORAGE_KEY, String(value || '').trim())

/**
 * 按代理接口范围最小化附带用户自有凭据：
 * - /weather/* 仅附带 X-Caiyun-Token
 * - /geo/* 仅附带 X-Amap-Key
 */
const buildHeaders = (path) => {
  const headers = { Accept: 'application/json' }
  if (path.startsWith('/weather/')) {
    const token = getUserCaiyunToken()
    if (token) headers['X-Caiyun-Token'] = token
  } else if (path.startsWith('/geo/')) {
    const amapKey = getUserAmapKey()
    if (amapKey) headers['X-Amap-Key'] = amapKey
  }
  return headers
}

/**
 * 根据 HTTP 状态与响应体判断错误类型
 * @param {number} status
 * @param {any} payload
 * @returns {ApiError}
 */
const classifyError = (status, payload) => {
  const text = String(payload?.error || payload?.info || payload?.message || '')
  const infocode = String(payload?.infocode || '')

  if (status === 429 || infocode === '10021' || /rate\s*limit|too\s*many|frequen|CUQPS/i.test(text)) {
    return new ApiError('请求过于频繁，请稍后重试', 'RATE_LIMITED', status)
  }
  if (infocode === '10003' || infocode === '10044' || /quota|exceed|daily\s*limit|OVER_LIMIT|额度/i.test(text)) {
    return new ApiError('今日额度已用完', 'QUOTA', status)
  }
  if (/not\s*configured/i.test(text)) {
    return new ApiError('接口服务未配置，请稍后再试', 'UPSTREAM', status)
  }
  if (/token|invalid.*key|INVALID_USER_KEY|INVALID_USER_SCODE/i.test(text)) {
    return new ApiError('接口密钥无效', 'INVALID_KEY', status)
  }
  return new ApiError(text || `接口返回异常（HTTP ${status}）`, 'UPSTREAM', status)
}

/**
 * 统一请求方法，附带超时、非 JSON 校验与错误分类
 * @param {string} url - 完整请求地址或相对代理路径
 * @param {Record<string, string>} [headers]
 * @returns {Promise<any>}
 */
async function requestJson(url, headers = { Accept: 'application/json' }) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

  try {
    const response = await fetch(url, {
      headers,
      signal: controller.signal
    })

    let payload = null
    try {
      payload = await response.json()
    } catch {
      /* 非 JSON 响应，交给下面按状态码处理 */
    }

    if (!response.ok) {
      throw classifyError(response.status, payload)
    }

    // 响应不是 JSON（例如命中了静态页面的兜底路由），按接口异常处理，避免静默显示空数据
    if (payload === null) {
      throw new ApiError('接口返回异常，请稍后重试', 'UPSTREAM', response.status)
    }

    // 彩云成功返回 status: "ok"，高德成功返回 status: "1"
    const status = payload?.status
    if (status !== undefined && status !== 'ok' && status !== '1') {
      throw classifyError(response.status, payload)
    }

    return payload
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error?.name === 'AbortError') {
      throw new ApiError('请求超时，请稍后重试', 'TIMEOUT')
    }
    throw new ApiError('网络异常，请检查网络后重试', 'NETWORK')
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * 代理请求封装
 * @param {string} path - 以 / 开头的代理路径
 * @returns {Promise<any>}
 */
async function request(path) {
  return await requestJson(`${getApiBase()}${path}`, buildHeaders(path))
}

/**
 * 行政区域查询（高德 config/district，属于基础 LBS 服务，15 万次/月）
 * @param {string} name - 城市 / 区县 / 乡镇关键词
 * @returns {Promise<object>} 高德 district 原始响应
 */
export async function searchCity(name) {
  const amapKey = getUserAmapKey()
  if (isUtoolsEnv() && amapKey) {
    return await requestJson(
      `${AMAP_BASE}/config/district?keywords=${encodeURIComponent(name)}&subdistrict=0&extensions=base&output=JSON&key=${encodeURIComponent(amapKey)}`
    )
  }
  return await request(`/geo/search?q=${encodeURIComponent(name)}`)
}

/**
 * 逆地理编码（高德）
 * @param {number} lat
 * @param {number} lon
 * @returns {Promise<object>} 高德 regeo 原始响应
 */
export async function getLocationByGeo(lat, lon) {
  const amapKey = getUserAmapKey()
  if (isUtoolsEnv() && amapKey) {
    return await requestJson(
      `${AMAP_BASE}/geocode/regeo?location=${lon},${lat}&extensions=base&output=JSON&key=${encodeURIComponent(amapKey)}`
    )
  }
  return await request(`/geo/regeo?lon=${lon}&lat=${lat}`)
}

/**
 * 地理编码（高德）：地址 → 经纬度
 * 用于「输入提示」只返回行政区划、没有坐标的情况
 * @param {string} address - 结构化地址
 * @returns {Promise<object>} 高德 geocode 原始响应
 */
export async function geocodeAddress(address) {
  const amapKey = getUserAmapKey()
  if (isUtoolsEnv() && amapKey) {
    return await requestJson(
      `${AMAP_BASE}/geocode/geo?address=${encodeURIComponent(address)}&output=JSON&key=${encodeURIComponent(amapKey)}`
    )
  }
  return await request(`/geo/geocode?address=${encodeURIComponent(address)}`)
}

/**
 * 获取天气（彩云天气综合接口）
 * @param {number} lat
 * @param {number} lon
 * @returns {Promise<object>} 彩云原始响应
 */
export async function getForecastWeather(lat, lon) {
  const token = getUserCaiyunToken()
  if (isUtoolsEnv() && token) {
    return await requestJson(
      `${CAIYUN_BASE}/${encodeURIComponent(token)}/${lon},${lat}/weather?lang=zh_CN&dailysteps=3&hourlysteps=24&alert=false`
    )
  }
  return await request(`/weather/current?lon=${lon}&lat=${lat}`)
}
