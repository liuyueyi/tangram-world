import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { localApiPlugin } from './scripts/vite-api-plugin'

/**
 * 部署适配：
 * - Vercel：根路径部署，BASE_PATH 不设置即可；
 * - GitHub Pages 项目站点：通过 BASE_PATH=/<repo>/ 部署到子路径（workflow 已自动注入）。
 * 站点域名优先取 SITE_URL，其次 Vercel 的生产域名环境变量。
 */
const base = process.env.BASE_PATH || '/'
const siteUrl =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), localApiPlugin()],
  define: {
    // 正式域名在构建时注入，供 canonical / og:url / JSON-LD / sitemap / llms.txt 使用
    __SITE_URL__: JSON.stringify(siteUrl),
    // GitHub Pages 目录页会被 301 到带尾斜杠的地址，canonical 需保持一致
    __TRAILING_SLASH__: JSON.stringify(process.env.TRAILING_SLASH === '1'),
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
})
