import path from 'node:path'

import { defaultExclude, defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.join(__dirname, 'src'),
      '@shared': path.join(__dirname, 'electron/shared'),
    },
  },
  test: {
    root: __dirname,
    environment: 'node',
    exclude: [...defaultExclude, 'test/e2e/**'],
    include: ['electron/**/*.test.ts'],
    testTimeout: 1000 * 29,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      all: true,
      include: [
        'electron/main/scheduler/scheduler.ts',
        'electron/main/scheduler/pomodoroMachine.ts',
        'electron/main/idle/missedClassifier.ts',
      ],
      exclude: [
        '**/*.test.ts',
        '**/node_modules/**',
        'dist/**',
        'dist-electron/**',
      ],
      thresholds: {
        lines: 80,
        statements: 78,
        branches: 70,
        functions: 80,
      },
    },
  },
})
