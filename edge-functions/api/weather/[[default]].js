/**
 * EdgeOne Edge Function - 彩云天气 API 代理
 *
 * 路由: /api/weather?lon=113.89&lat=22.56
 *   →  https://api.caiyunapp.com/v2.6/{token}/{lon},{lat}/weather
 *
 * 说明：
 * - 彩云 token 只保存在服务端环境变量（CAIYUN_TOKEN），不下发到插件包；
 * - 用户在插件设置里填写自己的 token 时，通过 X-Caiyun-Token 请求头透传，
 *   此时不使用共享额度、也不写入缓存；
 * - 共享 token 命中服务端短缓存（5 分钟），降低 QPS 与日额度消耗。
 */

const CAIYUN_BASE = 'https://api.caiyunapp.com/v2.6'

/** 共享 token 的服务端缓存时长（毫秒） */
const CACHE_TTL = 5 * 60 * 1000

/** 服务端缓存条目上限，超出后整体淘汰，避免内存膨胀 */
const CACHE_MAX = 500

const cache = new Map()

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,OPTIONS',
  'access-control-allow-headers': 'content-type,x-caiyun-token,x-amap-key',
  'access-control-max-age': '86400'
}

const readEnv = (context) => {
  if (context && context.env) return context.env
  if (typeof process !== 'undefined' && process.env) return process.env
  return {}
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  })

export async function onRequest(context) {
  const { request } = context

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  const url = new URL(request.url)
  const lon = Number(url.searchParams.get('lon'))
  const lat = Number(url.searchParams.get('lat'))

  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return json({ error: 'invalid coordinates' }, 400)
  }

  const env = readEnv(context)
  const userToken = (request.headers.get('x-caiyun-token') || '').trim()
  const token = userToken || (env.CAIYUN_TOKEN || '').trim()

  if (!token) {
    return json({ error: 'weather service is not configured' }, 503)
  }

  const useSharedToken = !userToken
  const cacheKey = `${lon.toFixed(2)},${lat.toFixed(2)}`
  const now = Date.now()

  if (useSharedToken) {
    const cached = cache.get(cacheKey)
    if (cached && now - cached.at < CACHE_TTL) {
      return json(cached.data, 200)
    }
  }

  const target = `${CAIYUN_BASE}/${token}/${lon},${lat}/weather`
    + `?lang=zh_CN&dailysteps=3&hourlysteps=24&alert=false`

  let upstream = await fetch(target)

  // 彩云 QPS 较低，命中限流时等待后重试一次
  if (upstream.status === 429 && typeof setTimeout === 'function') {
    await new Promise((resolve) => setTimeout(resolve, 700))
    upstream = await fetch(target)
  }

  const text = await upstream.text()

  if (upstream.ok && useSharedToken) {
    if (cache.size >= CACHE_MAX) cache.clear()
    try {
      cache.set(cacheKey, { at: Date.now(), data: JSON.parse(text) })
    } catch {
      /* 非 JSON 响应不入缓存 */
    }
  }

  return new Response(text, {
    status: upstream.status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  })
}
