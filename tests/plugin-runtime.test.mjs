import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { getPluginApi } from '../src/shared/plugin-runtime.js'

function setRuntimeWindow(testContext, runtimeWindow) {
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
  testContext.after(() => {
    if (originalDescriptor) Object.defineProperty(globalThis, 'window', originalDescriptor)
    else delete globalThis.window
  })
  if (runtimeWindow === undefined) delete globalThis.window
  else Object.defineProperty(globalThis, 'window', { configurable: true, writable: true, value: runtimeWindow })
}

test('同时存在两种宿主时优先使用 uTools', testContext => {
  const utoolsApi = { name: 'uTools' }
  const ztoolsApi = { name: 'ZTools' }
  setRuntimeWindow(testContext, { utools: utoolsApi, ztools: ztoolsApi })
  assert.equal(getPluginApi(), utoolsApi)
})

test('只有 ZTools 时使用其 API', testContext => {
  const ztoolsApi = { name: 'ZTools' }
  setRuntimeWindow(testContext, { ztools: ztoolsApi })
  assert.equal(getPluginApi(), ztoolsApi)
})

for (const runtimeWindow of [undefined, {}]) {
  test(`无宿主的 ${runtimeWindow ? '浏览器' : 'Node.js'} 环境返回 null`, testContext => {
    setRuntimeWindow(testContext, runtimeWindow)
    assert.equal(getPluginApi(), null)
  })
}

for (const runtimeName of ['utools', 'ztools', 'browser']) {
  test(`${runtimeName} 的城市搜索、反向编码和预报使用正确的请求地址`, async testContext => {
    setRuntimeWindow(testContext, runtimeName === 'browser' ? {} : { [runtimeName]: {} })
    const requestAddresses = []
    testContext.mock.method(globalThis, 'fetch', async requestAddress => {
      requestAddresses.push(String(requestAddress))
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    const weatherApi = await import(`../src/services/weather-api.js?runtime=${runtimeName}`)
    await weatherApi.searchCity('广州')
    await weatherApi.getLocationByGeo(23.108, 113.265)
    await weatherApi.getForecastWeather(23.108, 113.265)
    const baseAddress = runtimeName === 'browser'
      ? 'https://calendar.example/api/weather/'
      : 'https://weatherapi.market.xiaomi.com/wtr-v3/'
    const expectedPaths = ['location/city/search', 'location/city/geo', 'weather/all']
    assert.equal(requestAddresses.length, expectedPaths.length)
    for (const [requestIndex, requestAddress] of requestAddresses.entries()) {
      if (runtimeName === 'browser') assert.ok(requestAddress.startsWith('/api/weather/'))
      const parsedAddress = new URL(requestAddress, 'https://calendar.example')
      assert.equal(`${parsedAddress.origin}${parsedAddress.pathname}`, `${baseAddress}${expectedPaths[requestIndex]}`)
    }
    assert.equal(new URL(requestAddresses[0], baseAddress).searchParams.get('name'), '广州')
    assert.equal(new URL(requestAddresses[2], baseAddress).searchParams.get('latitude'), '23.108')
    assert.equal(new URL(requestAddresses[2], baseAddress).searchParams.get('longitude'), '113.265')
  })
}

test('打包后的 preload 在两种宿主注册清单中的工具，缺少工具 API 时仍可加载', async () => {
  const manifest = JSON.parse(await readFile(new URL('../public/plugin.json', import.meta.url), 'utf8'))
  const packageDetails = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(manifest.name, packageDetails.name)
  assert.equal(manifest.version, packageDetails.version)
  const bundledPreload = await build({
    entryPoints: [fileURLToPath(new URL('../src/preload/services.js', import.meta.url))],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  })
  for (const runtimeName of ['utools', 'ztools', 'both', 'no-tool-api', 'browser']) {
    const registeredTools = new Map()
    const hostApi = { registerTool: (toolName, handler) => registeredTools.set(toolName, handler) }
    const runtimeWindow = runtimeName === 'browser' ? {} : runtimeName === 'both'
      ? { utools: hostApi, ztools: { registerTool: () => assert.fail('不应选择 ZTools') } }
      : { [runtimeName === 'utools' ? 'utools' : 'ztools']: runtimeName === 'no-tool-api' ? {} : hostApi }
    runInNewContext(bundledPreload.outputFiles[0].text, { window: runtimeWindow })
    if (runtimeName === 'browser' || runtimeName === 'no-tool-api') {
      assert.equal(registeredTools.size, 0)
    } else {
      assert.deepEqual([...registeredTools.keys()].sort(), Object.keys(manifest.tools).sort())
      assert.equal(registeredTools.get('get_date_info')({ date: '2026-11-30' }).solar_date, '2026-11-30')
    }
  }
})
