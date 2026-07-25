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
      // Scoped to the units that hold logic. Pages are mostly markup; the one
      // with a real flow (LoginPage) is covered explicitly. Raise this list as
      // more of the UI gets tests.
      include: [
        'src/context/**',
        'src/hooks/**',
        'src/components/auth/**',
        'src/lib/**',
      ],
      thresholds: { statements: 70, branches: 70, functions: 70, lines: 70 },
    },
  },
})
