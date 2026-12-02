import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchWeatherData, resolveLocation, searchLocations } from '../src/services/weather-service.js'
import { parseLocationResults } from '../src/services/weather-models.js'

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

test('城市搜索从高德响应的 tips 字段取结果', async (t) => {
  const originalFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        status: '1',
        count: '1',
        tips: [{ name: '大坡镇', district: '广东省茂名市高州市', adcode: '440981', location: [] }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )

  const list = await searchLocations('大坡镇')
  assert.equal(list.length, 1)
  assert.equal(list[0].name, '大坡镇')
  assert.equal(list[0].adcode, '440981')
})
