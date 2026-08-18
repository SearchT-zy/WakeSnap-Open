import type { NextConfig } from 'next'
import withPWA from '@ducanh2912/next-pwa'

/** Next.js 基础配置 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
}

/**
 * PWA 配置（基于 next-pwa 的维护分支 @ducanh2912/next-pwa，
 * 原版 shadowwalker/next-pwa 已停止维护，不兼容新版 Next.js）。
 *
 * - 构建时在 public/ 下生成 Service Worker（sw.js + workbox-*.js）并自动注册
 * - 静态资源（JS/CSS/HTML/图标等）默认预缓存 → 支持离线打开
 * - AI 模型与 wasm 体积大（合计 10MB+），不放进预缓存，
 *   改为运行时 CacheFirst：首次使用后即缓存，之后离线可用
 */
const pwaConfig = {
  dest: 'public',
  /** 开发模式禁用，避免旧缓存干扰调试 */
  disable: process.env.NODE_ENV === 'development',
  /** 大体积 AI 资源（模型约 7MB + wasm 约 35MB）不进预缓存，改走下方运行时缓存 */
  publicExcludes: ['!models/**', '!mediapipe/wasm/**'],
  /** 自动注入 SW 注册脚本 */
  register: true,
  skipWaiting: true,
  reloadOnOnline: true,
  cacheOnFrontEndNav: true,
  workboxOptions: {
    disableDevLogs: true,
    runtimeCaching: [
      {
        // 本地自托管的 MediaPipe wasm 与 AI 模型：缓存优先
        urlPattern: /^(\/mediapipe\/wasm\/|\/models\/)/,
        handler: 'CacheFirst' as const,
        options: {
          cacheName: 'wakesnap-ai-assets',
          expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      {
        // 远程官方模型（本地模型缺失时的回退下载源，仅下载、不上传任何数据）
        urlPattern: /^https:\/\/storage\.googleapis\.com\/mediapipe-models\/.*/,
        handler: 'CacheFirst' as const,
        options: {
          cacheName: 'wakesnap-remote-models',
          expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
    ],
  },
}

export default withPWA(pwaConfig)(nextConfig)
