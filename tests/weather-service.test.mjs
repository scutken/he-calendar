import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchWeatherData, resolveLocation, searchLocations } from '../src/services/weather-service.js'
import { parseLocationResults } from '../src/services/weather-models.js'
import {
  geocodeAddress,
  getForecastWeather,
  getLocationByGeo,
  searchCity,
  setUserAmapKey,
  setUserCaiyunToken
} from '../src/services/weather-api.js'

test('无效经纬度在发请求前失败，避免生成错误天气地址', async () => {
  for (const location of [null, {}, { lat: 0 }, { lat: Number.NaN, lon: 0 }, { lat: '0', lon: 0 }]) {
    await assert.rejects(
      () => fetchWeatherData(location),
      (error) => error.code === 'NO_LOCATION_KEY' && /经纬度/.test(error.message),
    )
  }
})

test('赤道与本初子午线的零经纬度是有效输入', async (t) => {
  const originalFetch = globalThis.fetch
  let requestedUrl = ''
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (url) => {
    requestedUrl = String(url)
    return new Response(
      JSON.stringify({
        status: 'ok',
        result: {
          realtime: { temperature: 1, skycon: 'CLEAR_DAY' },
          daily: { temperature: [] },
          hourly: { temperature: [] },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const result = await fetchWeatherData({ lat: 0, lon: 0, locationKey: 'zero' })
  assert.match(requestedUrl, /lat=0/)
  assert.match(requestedUrl, /lon=0/)
  assert.equal(result.current.temp, 1)
  assert.deepEqual(result.daily, [])
})

test('上游返回空数据时明确报错，避免显示空卡片', async (t) => {
  const originalFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  await assert.rejects(
    () => fetchWeatherData({ lat: 22.56, lon: 113.89, locationKey: 'empty' }),
    (error) => error.code === 'PARSE_FAILED',
  )
})

test('搜索结果优先行政区划，并保留无坐标项', () => {  const list = parseLocationResults([
    { name: '宝安体育场', district: '广东省深圳市宝安区', adcode: '440306', location: '113.808156,22.636116' },
    { name: '大坡镇', district: '广东省茂名市高州市', adcode: '440981', location: [] },
  ])

  assert.equal(list[0].name, '大坡镇')
  assert.equal(list[0].lat, null)
  assert.equal(list[1].lat, 22.636116)
})

test('无坐标的行政区划通过地理编码补全', async (t) => {
  const originalFetch = globalThis.fetch
  let requestedUrl = ''
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (url) => {
    requestedUrl = String(url)
    return new Response(
      JSON.stringify({
        status: '1',
        geocodes: [{ adcode: '440981', location: '111.246527,22.081674' }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const location = await resolveLocation({
    name: '大坡镇',
    affiliation: '广东省茂名市高州市',
    adcode: '440981',
    lat: null,
    lon: null,
  })

  assert.match(decodeURIComponent(requestedUrl), /address=广东省茂名市高州市大坡镇/)
  assert.equal(location.lat, 22.081674)
  assert.equal(location.lon, 111.246527)
})

test('常见省市区县走本地离线索引，不发起网络请求', async (t) => {
  const originalFetch = globalThis.fetch
  let fetchCount = 0
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async () => {
    fetchCount++
    throw new Error('should not call remote API for local cities')
  }

  const sz = await searchLocations('深圳')
  assert.equal(fetchCount, 0)
  assert.equal(sz[0].name, '深圳市')
  assert.equal(sz[0].adcode, '440300')
  assert.ok(Number.isFinite(sz[0].lat) && Number.isFinite(sz[0].lon))

  const baoan = await searchLocations('宝安')
  assert.equal(fetchCount, 0)
  assert.equal(baoan[0].name, '宝安区')
  assert.equal(baoan[0].affiliation, '广东省深圳市')

  const bj = await searchLocations('北京')
  assert.equal(fetchCount, 0)
  assert.equal(bj[0].name, '北京市')
  assert.equal(bj[0].adcode, '110000')

  const gdgz = await searchLocations('广东高州')
  assert.equal(fetchCount, 0)
  assert.equal(gdgz[0].name, '高州市')
  assert.equal(gdgz[0].affiliation, '广东省茂名市')
})

test('乡镇搜索走高德行政区域查询，并通过本地 adcode 表补全归属地', async (t) => {
  const originalFetch = globalThis.fetch
  let requestedUrl = ''
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (url) => {
    requestedUrl = String(url)
    return new Response(
      JSON.stringify({
        status: '1',
        count: '2',
        districts: [
          { name: '大坡镇', adcode: '440981', level: 'street', center: '111.315506,22.133637' },
          { name: '大坡镇', adcode: '220182', level: 'street', center: '126.440592,44.543692' },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const list = await searchLocations('大坡镇')
  assert.match(decodeURIComponent(requestedUrl), /\/geo\/search\?q=大坡镇/)
  assert.equal(list.length, 2)
  assert.equal(list[0].name, '大坡镇')
  assert.equal(list[0].affiliation, '广东省茂名市高州市')
  assert.equal(list[0].lat, 22.133637)
  assert.equal(list[1].affiliation, '吉林省长春市榆树市')
})

test('复合地址在行政区域查询为空时自动回退到地理编码', async (t) => {
  const originalFetch = globalThis.fetch
  const urls = []
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (url) => {
    const u = String(url)
    urls.push(u)
    if (u.includes('/geo/search')) {
      return new Response(JSON.stringify({ status: '1', count: '0', districts: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(
      JSON.stringify({
        status: '1',
        geocodes: [
          {
            formatted_address: '广东省茂名市高州市大坡镇',
            province: '广东省',
            city: '茂名市',
            district: '高州市',
            township: [],
            adcode: '440981',
            location: '111.245011,22.081724',
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const list = await searchLocations('高州大坡镇')
  assert.equal(urls.length, 2)
  assert.equal(list.length, 1)
  assert.equal(list[0].name, '大坡镇')
  assert.equal(list[0].affiliation, '广东省茂名市高州市')
  assert.equal(list[0].lat, 22.081724)
})

test('parseLocationResults 拒绝空逗号和数组坐标，避免误解析为 0,0', () => {
  const list = parseLocationResults([
    { name: '空逗号区', district: '测试省', adcode: '110000', location: ',' },
    { name: '空白逗号区', district: '测试省', adcode: '110001', location: ' , ' },
    { name: '空数组镇', district: '测试省', adcode: '110002', location: [] },
    { name: '半截坐标县', district: '测试省', adcode: '110003', location: '113.8,' },
    { name: '零度市', district: '赤道', adcode: '110004', location: '0,0' },
  ])

  const byCode = new Map(list.map(item => [item.adcode, item]))
  for (const code of ['110000', '110001', '110002', '110003']) {
    const item = byCode.get(code)
    assert.equal(item.lat, null)
    assert.equal(item.lon, null)
    assert.equal(item.locationKey, `amap:${code}:`)
  }
  assert.equal(byCode.get('110004').lat, 0)
  assert.equal(byCode.get('110004').lon, 0)
})

test('resolveLocation 避免拼接与 affiliation 尾部重复的 name', async (t) => {
  const originalFetch = globalThis.fetch
  const requestedUrls = []
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (url) => {
    requestedUrls.push(String(url))
    return new Response(
      JSON.stringify({
        status: '1',
        geocodes: [{ adcode: '440300', location: '114.057868,22.543099' }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  await resolveLocation({
    name: '北京市',
    affiliation: '北京市',
    adcode: '110000',
    lat: null,
    lon: null,
  })
  await resolveLocation({
    name: '深圳市',
    affiliation: '广东省深圳市',
    adcode: '440300',
    lat: null,
    lon: null,
  })

  assert.match(decodeURIComponent(requestedUrls[0]), /address=北京市$/)
  assert.match(decodeURIComponent(requestedUrls[1]), /address=广东省深圳市$/)
})

test('uTools 环境配置自有 token/key 时直连官方接口，网页端仍走代理透传请求头', async (t) => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const originalLocalStorage = globalThis.localStorage
  const store = new Map()
  const calls = []

  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)) },
    removeItem: (key) => { store.delete(key) },
  }

  t.after(() => {
    globalThis.fetch = originalFetch
    globalThis.window = originalWindow
    globalThis.localStorage = originalLocalStorage
  })

  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers || {} })
    const isCaiyun = String(url).includes('caiyun') || String(url).includes('/weather/')
    return new Response(
      JSON.stringify(isCaiyun ? { status: 'ok', result: {} } : { status: '1', tips: [], geocodes: [] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  setUserCaiyunToken('my-caiyun-token')
  setUserAmapKey('my-amap-key')

  // 1. uTools 环境 + 自有凭据：直连彩云和高德，不附带代理透传头
  globalThis.window = { utools: {} }
  await getForecastWeather(22.56, 113.89)
  await searchCity('深圳')
  await getLocationByGeo(22.56, 113.89)
  await geocodeAddress('广东省深圳市')

  assert.equal(
    calls[0].url,
    'https://api.caiyunapp.com/v2.6/my-caiyun-token/113.89,22.56/weather?lang=zh_CN&dailysteps=3&hourlysteps=24&alert=false',
  )
  assert.equal(calls[0].headers['X-Caiyun-Token'], undefined)

  assert.equal(
    calls[1].url,
    'https://restapi.amap.com/v3/config/district?keywords=%E6%B7%B1%E5%9C%B3&subdistrict=0&extensions=base&output=JSON&key=my-amap-key',
  )
  assert.equal(calls[1].headers['X-Amap-Key'], undefined)

  assert.equal(
    calls[2].url,
    'https://restapi.amap.com/v3/geocode/regeo?location=113.89,22.56&extensions=base&output=JSON&key=my-amap-key',
  )
  assert.equal(
    calls[3].url,
    'https://restapi.amap.com/v3/geocode/geo?address=%E5%B9%BF%E4%B8%9C%E7%9C%81%E6%B7%B1%E5%9C%B3%E5%B8%82&output=JSON&key=my-amap-key',
  )

  // 2. 网页端 + 自有凭据：继续走 /api 代理并按接口最小化透传请求头（不跨接口携带另一项凭据）
  globalThis.window = undefined
  await getForecastWeather(22.56, 113.89)
  await searchCity('深圳')

  assert.equal(calls[4].url, '/api/weather/current?lon=113.89&lat=22.56')
  assert.equal(calls[4].headers['X-Caiyun-Token'], 'my-caiyun-token')
  assert.equal(calls[4].headers['X-Amap-Key'], undefined)
  assert.equal(calls[5].url, '/api/geo/search?q=%E6%B7%B1%E5%9C%B3')
  assert.equal(calls[5].headers['X-Amap-Key'], 'my-amap-key')
  assert.equal(calls[5].headers['X-Caiyun-Token'], undefined)

  // 3. uTools 正式环境仅配置单侧凭据时，另一侧走线上代理不透传已配置凭据
  setUserAmapKey('')
  globalThis.window = { utools: {} }
  await searchCity('深圳')
  assert.equal(calls[6].url, 'https://cal.heshe.tech/api/geo/search?q=%E6%B7%B1%E5%9C%B3')
  assert.equal(calls[6].headers['X-Caiyun-Token'], undefined)
  assert.equal(calls[6].headers['X-Amap-Key'], undefined)

  // 4. uTools 正式环境 + 未配置自有凭据：回落到线上代理
  setUserCaiyunToken('')
  setUserAmapKey('')
  await getForecastWeather(22.56, 113.89)
  assert.equal(calls[7].url, 'https://cal.heshe.tech/api/weather/current?lon=113.89&lat=22.56')
  assert.equal(calls[7].headers['X-Caiyun-Token'], undefined)
})
