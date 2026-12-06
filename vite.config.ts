import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5183 },
  test: { include: ['test/**/*.test.ts'], testTimeout: 60_000 },
})
