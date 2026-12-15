/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pickRemoteTestEnv, REMOTE_TEST_MODE } from './supabase/tests/remote-config.ts'

const REMOTE_TEST_FILE = 'supabase/tests/remote-isolation.test.ts'

export default defineConfig(({ mode }) => {
  const remoteTests = mode === REMOTE_TEST_MODE

  if (remoteTests) {
    // Only `npm run test:remote` gets here. loadEnv('test', …, '') reads .env.test.local
    // (plus .env.test / .env / .env.local at lower priority); only the six remote-test
    // variables are kept, and they go into this Node process for the test workers.
    // They are not VITE_-prefixed and never reach import.meta.env in the app or a build.
    const loaded = loadEnv('test', fileURLToPath(new URL('.', import.meta.url)), '')
    Object.assign(process.env, pickRemoteTestEnv(loaded, process.env))
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    build: {
      rolldownOptions: {
        output: {
          // Long-lived vendor chunk: changes far less often than app code.
          codeSplitting: {
            groups: [{ name: 'supabase', test: /node_modules[\\/]@supabase/ }],
          },
        },
      },
    },
    test: {
      environment: 'node',
      // `npm test` runs everything local; the live Supabase test runs only via `npm run test:remote`.
      include: remoteTests ? [REMOTE_TEST_FILE] : ['src/**/*.test.ts', 'supabase/tests/**/*.test.ts'],
      exclude: remoteTests ? [...configDefaults.exclude] : [...configDefaults.exclude, REMOTE_TEST_FILE],
      testTimeout: 30_000,
    },
  }
})
