import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'fs'
import path from 'path'

const preloadSourceDir = path.resolve('src/preload')
const preloadFiles = ['services.js', 'calendar-core.js', 'package.json']

const copyPlainPreload = (targetDir) => {
  fs.mkdirSync(targetDir, { recursive: true })
  for (const file of preloadFiles) {
    fs.copyFileSync(path.join(preloadSourceDir, file), path.join(targetDir, file))
  }
}

/**
 * 以明文 CommonJS 形式同步 preload 与其依赖（不打包、不压缩、不混淆），
 * 构建时将完整 node_modules/tyme4ts 一并拷贝进 dist/node_modules/ 以符合 uTools 审核可读性要求。
 */
const syncPreload = () => ({
  name: 'sync-preload',
  configureServer: (server) => {
    const publicPreloadDir = path.resolve('public/preload')
    copyPlainPreload(publicPreloadDir)
    server.watcher.add(preloadSourceDir)
    const onChange = (changedPath) => {
      if (path.resolve(changedPath).startsWith(preloadSourceDir)) {
        copyPlainPreload(publicPreloadDir)
      }
    }
    server.watcher.on('change', onChange)
    server.watcher.on('add', onChange)
  },
  closeBundle: () => {
    copyPlainPreload(path.resolve('dist/preload'))
    const tymeSrc = path.resolve('node_modules/tyme4ts')
    const tymeDest = path.resolve('dist/node_modules/tyme4ts')
    fs.rmSync(tymeDest, { recursive: true, force: true })
    fs.mkdirSync(path.dirname(tymeDest), { recursive: true })
    fs.cpSync(tymeSrc, tymeDest, { recursive: true })
    console.log('✓ preload copied in plaintext with node_modules/tyme4ts')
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
          sendJson(res, 200, { status: '1', count: '0', districts: [] })
          return
        }
        target = `${AMAP_BASE}/config/district?keywords=${encodeURIComponent(keyword)}&subdistrict=0&extensions=base&output=JSON&key=${encodeURIComponent(key)}`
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
    plugins: [vue(), syncPreload(), devApiProxy(env)],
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
