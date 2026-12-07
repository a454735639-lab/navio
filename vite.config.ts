import path from 'path'
import type { PluginOption } from 'vite'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { createSvgIconsPlugin } from 'vite-plugin-svg-icons'

function setupPlugins(env: ImportMetaEnv): PluginOption[] {
  return [
    vue(),

    env.VITE_GLOB_APP_PWA === 'true' && VitePWA({
      registerType: 'prompt',
      manifest: false,
      injectRegister: false,
      workbox: {
        cleanupOutdatedCaches: true,
        cacheId: env.VITE_APP_VERSION,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg}'],
        globIgnores: ['**/custom/**'], // 排除 /custom/ 目录
        navigateFallback: '/index.html', // 回退页面
        navigateFallbackDenylist: [/^\/custom\//], // 排除 /custom/ 路径
        runtimeCaching: [
          {
            urlPattern: /^\/custom\//, // 匹配 /custom/ 路径
            handler: 'NetworkFirst', // 优先从网络获取
            options: {
              cacheName: 'custom-cache',
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),

    createSvgIconsPlugin({
      iconDirs: [path.resolve(process.cwd(), 'src/assets/svg-icons')],
      symbolId: '[name]',
    }),
  ]
}

export default defineConfig((env) => {
  const viteEnv = loadEnv(env.mode, process.cwd()) as unknown as ImportMetaEnv

  // 开发代理目标：优先读 VITE_PROXY_TARGET，回退到 VITE_APP_API_BASE_URL，再回退到默认 3002
  // 这样 .env 里可以不写死 127.0.0.1:3002/（生产由 nginx 同源转发）
  const proxyTarget
    = viteEnv.VITE_PROXY_TARGET
      || (viteEnv.VITE_APP_API_BASE_URL ? viteEnv.VITE_APP_API_BASE_URL : 'http://127.0.0.1:3002/')

  return {
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), 'src'),
      },
    },
    plugins: setupPlugins(viteEnv),
    server: {
      host: '0.0.0.0',
      port: 1002,
      open: false,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true, // 允许跨域
          rewrite: path => path.replace('/api/', '/api/'),
        },
        '/uploads': {
          target: proxyTarget,
          changeOrigin: true, // 允许跨域
          rewrite: path => path.replace('/uploads/', '/uploads/'),
        },
        '/custom': {
          target: proxyTarget,
          changeOrigin: true, // 允许跨域
          rewrite: path => path.replace('/custom/', '/custom/'),
        },
        '/favicon.ico': {
          target: proxyTarget,
          changeOrigin: true, // 允许跨域
          rewrite: path => path.replace('/favicon.ico', '/favicon.ico'),
        },

      },
    },
    build: {
      reportCompressedSize: false,
      sourcemap: false,
      commonjsOptions: {
        ignoreTryCatch: false,
      },
      terserOptions: {
        compress: {
          drop_console: true,
        },
      },
    },
  }
})
