
// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    testTimeout: process.env.CI === 'true' ? 30000 : 5000,
    hookTimeout: process.env.CI === 'true' ? 30000 : 10000
  }
})
