import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchWeatherData } from '../src/services/weather-service.js'
import { parseDailyForecast } from '../src/services/weather-models.js'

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
    return new Response('{}', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const result = await fetchWeatherData({ lat: 0, lon: 0, locationKey: 'zero' })
  assert.match(requestedUrl, /latitude=0/)
  assert.match(requestedUrl, /longitude=0/)
  assert.equal(result.current, null)
  assert.deepEqual(result.daily, [])
})

test('小米逐日预报 from 为最高温、to 为最低温，兼容零度与负温', () => {
  const temperatureValues = [
    { from: '26', to: '15' },
    { from: '0', to: '-8' },
    { from: '-5', to: '-15' },
  ]
  const dailyForecast = parseDailyForecast({
    pubTime: '2026-11-30T00:00:00+08:00',
    temperature: { value: temperatureValues },
  })
  assert.deepEqual(
    dailyForecast.map(({ maxTemp, minTemp }) => ({ maxTemp, minTemp })),
    [
      { maxTemp: 26, minTemp: 15 },
      { maxTemp: 0, minTemp: -8 },
      { maxTemp: -5, minTemp: -15 },
    ],
  )
})
