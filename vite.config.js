import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { build as esbuild, context as createEsbuildContext } from 'esbuild'
import path from 'path'

const preloadEntry = path.resolve('src/preload/services.js')
const preloadBuildOptions = (outfile, minify) => ({
  entryPoints: [preloadEntry],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  minify,
  outfile,
  external: ['electron'],
})

/**
 * 生成 CommonJS preload 打包，保证 uTools 能直接执行 ESM 源码。
 * 生产构建时压缩以保证插件体积。
 */
const bundlePreload = () => ({
  name: 'bundle-preload',
  configureServer: async (server) => {
    const context = await createEsbuildContext(
      preloadBuildOptions(path.resolve('public/preload/services.js'), false),
    )
    await context.watch()
    server.httpServer?.once('close', () => context.dispose())
  },
  closeBundle: async () => {
    await esbuild(preloadBuildOptions(path.resolve('dist/preload/services.js'), true))
    console.log('? preload/services.js bundled with tyme4ts')
  },
})

const CAIYUN_BASE = 'https://api.caiyunapp.com/v2.6'
const AMAP_BASE = 'https://restapi.amap.com/v3'

const sendJson = (res, status, data) => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

/**
 * 本地开发时的接口代理：与 EdgeOne Edge Function 行为保持一致。
 * 密钥从 .env.local 读取（CAIYUN_TOKEN / AMAP_KEY），不写进代码库。
 */
const devApiProxy = (env) => ({
  name: 'dev-api-proxy',
  configureServer(server) {
    server.middlewares.use('/api/weather', async (req, res) => {
      const url = new URL(req.url, 'http://localhost')
      const lon = Number(url.searchParams.get('lon'))
      const lat = Number(url.searchParams.get('lat'))
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
        sendJson(res, 400, { error: 'invalid coordinates' })
        return
      }

      const token = (req.headers['x-caiyun-token'] || env.CAIYUN_TOKEN || '').trim()
      if (!token) {
        sendJson(res, 503, { error: 'weather service is not configured' })
        return
      }

      try {
        const upstream = await fetch(
          `${CAIYUN_BASE}/${token}/${lon},${lat}/weather?lang=zh_CN&dailysteps=3&hourlysteps=24&alert=false`,
        )
        const text = await upstream.text()
        res.statusCode = upstream.status
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.end(text)
      } catch (error) {
        sendJson(res, 502, { error: String(error?.message || error) })
      }
    })

    server.middlewares.use('/api/geo', async (req, res) => {
      const url = new URL(req.url, 'http://localhost')
      const key = (req.headers['x-amap-key'] || env.AMAP_KEY || '').trim()
      if (!key) {
        sendJson(res, 503, { error: 'geo service is not configured' })
        return
      }

      let target = null
      const path = url.pathname.replace(/^\/api\/geo/, '')
      if (path === '/search') {
        const keyword = (url.searchParams.get('q') || '').trim()
        if (!keyword) {
          sendJson(res, 200, [])
          return
        }
        target = `${AMAP_BASE}/assistant/inputtips?keywords=${encodeURIComponent(keyword)}&datatype=poi&output=JSON&key=${encodeURIComponent(key)}`
      } else if (path === '/regeo') {
        const lon = Number(url.searchParams.get('lon'))
        const lat = Number(url.searchParams.get('lat'))
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
          sendJson(res, 400, { error: 'invalid coordinates' })
          return
        }
        target = `${AMAP_BASE}/geocode/regeo?location=${lon},${lat}&extensions=base&output=JSON&key=${encodeURIComponent(key)}`
      } else if (path === '/geocode') {
        const address = (url.searchParams.get('address') || '').trim()
        if (!address) {
          sendJson(res, 400, { error: 'missing address' })
          return
        }
        target = `${AMAP_BASE}/geocode/geo?address=${encodeURIComponent(address)}&output=JSON&key=${encodeURIComponent(key)}`
      }

      if (!target) {
        sendJson(res, 404, { error: 'not found' })
        return
      }

      try {
        const upstream = await fetch(target)
        const text = await upstream.text()
        res.statusCode = upstream.status
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.end(text)
      } catch (error) {
        sendJson(res, 502, { error: String(error?.message || error) })
      }
    })
  },
})

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [vue(), bundlePreload(), devApiProxy(env)],
    build: {
      rollupOptions: {
        maxParallelFileOps: 3,
      },
    },
    base: './', // 部署到子路径时使用相对路径
    server: {
      port: 5173,
    },
  }
})
