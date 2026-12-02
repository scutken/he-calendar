/**
 * EdgeOne Edge Function - 高德地图 Web 服务代理（行政区域查询 / 逆地理编码 / 地理编码）
 *
 * 路由: /api/geo/search?q=大坡镇  →  https://restapi.amap.com/v3/config/district
 * 路由: /api/geo/regeo?lon=111.24&lat=22.08 → https://restapi.amap.com/v3/geocode/regeo
 * 路由: /api/geo/geocode?address=广东省茂名市高州市大坡镇 → https://restapi.amap.com/v3/geocode/geo
 *
 * 说明：
 * - 高德 key 只保存在服务端环境变量（AMAP_KEY），不下发到插件包；
 * - 全部接口均属于高德「基础 LBS 服务」（15 万次/月），不再使用仅 5000 次/月的输入提示；
 * - 用户在插件设置里填写自己的 key 时，通过 X-Amap-Key 请求头透传；
 * - 仅对行政区域查询（静态区划目录）做短时内存缓存，不对地理编码/逆地理结果做持久化缓存。
 */

const AMAP_BASE = 'https://restapi.amap.com/v3'

/** 行政区域查询短缓存（毫秒）：仅用于共享 key，减轻 3 QPS 压力 */
const DISTRICT_CACHE_TTL = 30 * 60 * 1000
const DISTRICT_CACHE_MAX = 500
const districtCache = new Map()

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

const isQpsLimited = (text) =>
  text.includes('CUQPS_HAS_EXCEEDED_THE_LIMIT') || text.includes('"10021"')

export async function onRequest(context) {
  const { request } = context

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  const url = new URL(request.url)
  const env = readEnv(context)
  const userKey = (request.headers.get('x-amap-key') || '').trim()
  const key = userKey || (env.AMAP_KEY || '').trim()

  if (!key) {
    return json({ error: 'geo service is not configured' }, 503)
  }

  const path = url.pathname.replace(/^\/api\/geo/, '')
  let target = null
  let cacheKey = ''

  if (path === '/search') {
    const keyword = (url.searchParams.get('q') || '').trim()
    if (!keyword) return json({ status: '1', count: '0', districts: [] }, 200)
    if (!userKey) {
      cacheKey = keyword
      const cached = districtCache.get(cacheKey)
      if (cached && Date.now() - cached.at < DISTRICT_CACHE_TTL) {
        return new Response(cached.text, {
          status: 200,
          headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        })
      }
    }
    target = `${AMAP_BASE}/config/district`
      + `?keywords=${encodeURIComponent(keyword)}&subdistrict=0&extensions=base&output=JSON&key=${encodeURIComponent(key)}`
  } else if (path === '/regeo') {
    const lon = Number(url.searchParams.get('lon'))
    const lat = Number(url.searchParams.get('lat'))
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      return json({ error: 'invalid coordinates' }, 400)
    }
    target = `${AMAP_BASE}/geocode/regeo`
      + `?location=${lon},${lat}&extensions=base&output=JSON&key=${encodeURIComponent(key)}`
  } else if (path === '/geocode') {
    const address = (url.searchParams.get('address') || '').trim()
    if (!address) return json({ error: 'missing address' }, 400)
    target = `${AMAP_BASE}/geocode/geo`
      + `?address=${encodeURIComponent(address)}&output=JSON&key=${encodeURIComponent(key)}`
  } else {
    return json({ error: 'not found' }, 404)
  }

  let upstream = await fetch(target)
  let text = await upstream.text()

  // 高德个人免费版为 3 QPS，命中限流时稍等后重试一次
  if ((upstream.status === 429 || isQpsLimited(text)) && typeof setTimeout === 'function') {
    await new Promise((resolve) => setTimeout(resolve, 450))
    upstream = await fetch(target)
    text = await upstream.text()
  }

  if (cacheKey && upstream.ok && text.includes('"status":"1"')) {
    if (districtCache.size >= DISTRICT_CACHE_MAX) districtCache.clear()
    districtCache.set(cacheKey, { at: Date.now(), text })
  }

  return new Response(text, {
    status: upstream.status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  })
}
