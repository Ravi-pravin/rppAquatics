import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'

const configDirectory = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, configDirectory, '')
  if ((mode === 'production' || mode === 'develop') && !environment.VITE_API_BASE_URL) {
    throw new Error(`VITE_API_BASE_URL must be set for ${mode} builds.`)
  }

  return {
    plugins: [react()],
    test: {
      environment: 'jsdom',
      include: ['tests/**/*.ui.test.jsx'],
    },
  }
})
