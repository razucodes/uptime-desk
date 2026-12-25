import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: { port: 5180, proxy: { '/api': 'http://localhost:3200' } },
  test: {
    include: ['tests/**/*.test.ts'],
    // The API tests share one database, so run the files one at a time.
    fileParallelism: false,
  },
})
