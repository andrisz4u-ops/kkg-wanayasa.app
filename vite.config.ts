import pages from '@hono/vite-cloudflare-pages'
import devServer from '@hono/vite-dev-server'
import adapter from '@hono/vite-dev-server/cloudflare'
import { defineConfig } from 'vite'

const buildVersion = (process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 8)
  || Date.now().toString(36);

export default defineConfig({
  define: {
    __BUILD_VERSION__: JSON.stringify(buildVersion),
  },
  server: { port: 5173, host: '0.0.0.0' },
  plugins: [
    devServer({
      adapter: () =>
        adapter({
          proxy: {
            remoteBindings: false,
          },
        }), // Enable Cloudflare bindings in Vite locally
      entry: 'src/index.tsx', // The file path of your application.
    }),
    pages(),
  ],
  build: {
    outDir: 'dist',
  },
})
