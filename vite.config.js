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
 * 开发模式同步明文 preload 到 public/preload；
 * 构建时仅在 uTools 模式（vite build --mode utools）拷贝明文 preload 与完整 node_modules/tyme4ts，
 * 网页构建（vite build）清理 dist/plugin.json 与 dist/preload，避免冗余文件上传至 EdgeOne Pages。
 */
const syncPreload = (isUtoolsBuild) => ({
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
    if (!isUtoolsBuild) {
      fs.rmSync(path.resolve('dist/plugin.json'), { force: true })
      fs.rmSync(path.resolve('dist/preload'), { recursive: true, force: true })
      console.log('✓ Built for Web (dist/ without preload & node_modules)')
      return
    }
    copyPlainPreload(path.resolve('dist/preload'))
    const tymeSrc = path.resolve('node_modules/tyme4ts')
    const tymeDest = path.resolve('dist/node_modules/tyme4ts')
    fs.rmSync(tymeDest, { recursive: true, force: true })
    fs.mkdirSync(path.dirname(tymeDest), { recursive: true })
    fs.cpSync(tymeSrc, tymeDest, { recursive: true })
    console.log('✓ Built for uTools plugin (dist/ with plaintext preload & node_modules/tyme4ts)')
  },
})

/**
 * uTools 插件构建专用：前端直接复用 preload 挂载的纯历法类（window.__heCalendarTyme），
 * 避免在 dist/assets/index-*.js 中再重复打包一份 ~200 KB 的 tyme4ts。
 */
const UTOOLS_TYME_VIRTUAL_ID = '\0utools-tyme4ts-shim'
const utoolsSharedTyme = () => ({
  name: 'utools-shared-tyme',
  enforce: 'pre',
  resolveId(id) {
    if (id === 'tyme4ts') return UTOOLS_TYME_VIRTUAL_ID
  },
  load(id) {
    if (id !== UTOOLS_TYME_VIRTUAL_ID) return null
    return `const tyme = window.__heCalendarTyme;
if (!tyme) throw new Error('[he-calendar] preload tyme4ts bridge is unavailable');
export const { SolarDay, LunarDay, LunarMonth, LunarYear, SolarTerm, LegalHoliday, SolarFestival, LunarFestival, Taboo, PengZu, FetusDay } = tyme;
`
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
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const isUtoolsBuild = command === 'build' && mode === 'utools'

  // 本地联调：若兄弟目录存在 ../he-theme，开发模式自动直连源码热更新；构建始终使用 GitHub 锁定版本
  const localThemeDir = path.resolve('../he-theme')
  const devThemeAliases =
    command === 'serve' && fs.existsSync(path.join(localThemeDir, 'package.json'))
      ? [
          { find: '@heshe/theme/runtime.css', replacement: path.join(localThemeDir, 'dist/runtime.css') },
          { find: '@heshe/theme/tokens.css', replacement: path.join(localThemeDir, 'dist/tokens.css') },
          { find: '@heshe/theme/ui.css', replacement: path.join(localThemeDir, 'dist/ui.css') },
          { find: '@heshe/theme/vue', replacement: path.join(localThemeDir, 'src/vue.js') },
          { find: '@heshe/theme/atmosphere', replacement: path.join(localThemeDir, 'src/atmosphere.js') },
          { find: '@heshe/theme', replacement: path.join(localThemeDir, 'src/index.js') },
        ]
      : []

  return {
    plugins: [
      vue(),
      ...(isUtoolsBuild ? [utoolsSharedTyme()] : []),
      syncPreload(isUtoolsBuild),
      devApiProxy(env),
    ],
    resolve: {
      alias: devThemeAliases,
    },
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
