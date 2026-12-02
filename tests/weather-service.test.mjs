import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchWeatherData } from '../src/services/weather-service.js'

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
