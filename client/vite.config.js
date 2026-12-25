import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import { resolveFavicon } from './src/utils/imageUrl.js'

const configDirectory = fileURLToPath(new URL('.', import.meta.url))

const siteIconsHtmlPlugin = (imageBaseUrl) => ({
  name: 'rpp-site-icons',
  transformIndexHtml() {
    const favicon = resolveFavicon(imageBaseUrl)
    return [
      {
        tag: 'link',
        attrs: {
          rel: 'icon',
          type: favicon.type,
          href: favicon.href,
        },
        injectTo: 'head',
      },
      {
        tag: 'link',
        attrs: {
          rel: 'apple-touch-icon',
          href: favicon.href,
        },
        injectTo: 'head',
      },
    ]
  },
})

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, configDirectory, '')
  if ((mode === 'production' || mode === 'develop') && !environment.VITE_API_BASE_URL) {
    throw new Error(`VITE_API_BASE_URL must be set for ${mode} builds.`)
  }

  return {
    plugins: [react(), siteIconsHtmlPlugin(environment.VITE_IMAGE_BASE_URL)],
    test: {
      environment: 'jsdom',
      include: ['tests/**/*.ui.test.jsx'],
    },
  }
})
