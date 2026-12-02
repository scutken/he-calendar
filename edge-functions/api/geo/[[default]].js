/**
 * EdgeOne Edge Function - 高德地图 Web 服务代理（城市搜索 / 逆地理编码）
 *
 * 路由: /api/geo/search?q=大坡镇  →  https://restapi.amap.com/v3/assistant/inputtips
 * 路由: /api/geo/regeo?lon=111.24&lat=22.08 → https://restapi.amap.com/v3/geocode/regeo
 *
 * 说明：
 * - 高德 key 只保存在服务端环境变量（AMAP_KEY），不下发到插件包；
 * - 用户在插件设置里填写自己的 key 时，通过 X-Amap-Key 请求头透传；
 * - 按高德服务协议要求，不对地理编码结果做持久化缓存。
 */

const AMAP_BASE = 'https://restapi.amap.com/v3'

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
  const env = readEnv(context)
  const userKey = (request.headers.get('x-amap-key') || '').trim()
  const key = userKey || (env.AMAP_KEY || '').trim()

  if (!key) {
    return json({ error: 'geo service is not configured' }, 503)
  }

  const path = url.pathname.replace(/^\/api\/geo/, '')
  let target = null

  if (path === '/search') {
    const keyword = (url.searchParams.get('q') || '').trim()
    if (!keyword) return json([], 200)
    target = `${AMAP_BASE}/assistant/inputtips`
      + `?keywords=${encodeURIComponent(keyword)}&datatype=poi&output=JSON&key=${encodeURIComponent(key)}`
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

  const upstream = await fetch(target)
  const text = await upstream.text()

  return new Response(text, {
    status: upstream.status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  })
}
