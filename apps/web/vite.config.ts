import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import pandacss from '@pandacss/vite'
import { fileURLToPath } from 'node:url'
import { type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { simVersion } from '../../packages/simulation/sim-version.ts'
import { pwa } from './pwa/plugin.ts'

const layoutHarness = (): Plugin => ({
  name: 'layout-harness',
  configureServer(server) {
    server.middlewares.use('/harness/save', (request, response) => {
      if (request.method !== 'POST') {
        response.statusCode = 405
        response.end('POST only')
        return
      }
      let body = ''
      request.on('data', (chunk) => {
        body += chunk
      })
      request.on('end', () => {
        try {
          const parsed = JSON.parse(body)
          const directory = new URL('../../.amp/in/artifacts/tidy/', import.meta.url)
          mkdirSync(directory, { recursive: true })
          writeFileSync(new URL('user-layout.json', directory), JSON.stringify(parsed, null, 2))
          response.statusCode = 200
          response.end('saved')
        } catch (error) {
          response.statusCode = 400
          response.end(`bad request: ${String(error)}`)
        }
      })
    })
  },
})

/* The entry fetches the Solver only once its modules have run, and waits for it before the
   first paint. Preload it from the page so it downloads alongside the scripts. */
const preloadSolver = (): Plugin => ({
  name: 'preload-solver',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle }) {
      const solver = Object.keys(bundle ?? {}).find((file) => /\/solver-[\w-]+\.wasm$/.test(file))
      if (solver === undefined) throw new Error('The build emitted no solver.wasm to preload.')
      return [
        {
          tag: 'link',
          attrs: {
            rel: 'preload',
            href: `/${solver}`,
            as: 'fetch',
            type: 'application/wasm',
            crossorigin: true,
          },
          injectTo: 'head',
        },
      ]
    },
  },
})

const authToken = process.env.SENTRY_AUTH_TOKEN
const release = process.env.VITE_SENTRY_RELEASE

export default defineConfig({
  build: {
    sourcemap: authToken ? 'hidden' : false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /\/node_modules\/(?!\.pnpm\/pixi\.js@|pixi\.js\/)/ },
            {
              name: 'catalog',
              test: /\/packages\/(?:simulation\/src\/catalog\/|ui\/src\/i18n\/catalog\/en\.ts)/,
            },
            { name: 'copy', test: /\/apps\/web\/src\/(?:game\/copy|i18n\/en)\// },
            /* The splash and the routes need these before any game chunk loads. */
            { name: 'splash-words', test: /\/apps\/web\/src\/i18n\/splash\// },
            {
              name: 'sandbox-ids',
              test: /\/packages\/simulation\/src\/sandbox-ids\.ts/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  plugins: [
    layoutHarness(),
    pandacss({ codegen: false }),
    simVersion(),
    preloadSolver(),
    pwa(),
    authToken
      ? sentryVitePlugin({
          authToken,
          ...(release ? { release: { name: release } } : {}),
          sourcemaps: {
            assets: ['./dist/ssr/**', './dist/client/**'],
            filesToDeleteAfterUpload: ['./dist/client/**/*.map'],
          },
        })
      : null,
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: ['effect'],
  },
  test: {
    setupFiles: ['@quorum/simulation/host/node'],
    maxWorkers: availableParallelism(),
  },
})
