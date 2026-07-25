/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: false,
    coverage: {
      provider: 'v8',
      // Every page and every unit holding logic. Presentational components
      // under src/components are covered indirectly through the pages that
      // render them, so they are not gated separately.
      include: [
        'src/context/**',
        'src/hooks/**',
        'src/pages/**',
        'src/components/auth/**',
        'src/lib/**',
      ],
      thresholds: { statements: 85, branches: 80, functions: 85, lines: 85 },
    },
  },
})
