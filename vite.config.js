import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Every build gets an id. The site publishes it as /version.json so open tabs can tell when a newer version has been deployed.
const BUILD_ID = Date.now().toString(36)
const versionFile = { name: 'nook-version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) }) } }

// Open the connection to the database while the app files are still loading.
const preconnect = (mode) => ({ name: 'nook-preconnect', transformIndexHtml() {
  const url = loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL
  try { return url ? [{ tag: 'link', attrs: { rel: 'preconnect', href: new URL(url).origin, crossorigin: '' }, injectTo: 'head-prepend' }] : [] } catch { return [] }
} })

export default defineConfig(({ mode }) => ({
  plugins: [react(), versionFile, preconnect(mode)],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  esbuild: { drop: ['debugger'], pure: ['console.log', 'console.debug', 'console.info'], legalComments: 'none' },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 700,
    reportCompressedSize: false,
    cssMinify: true,
    modulePreload: { polyfill: false },
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        // Libraries change rarely, so they get their own files and stay cached between deploys.
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
          livekit: ['livekit-client'],
        },
      },
    },
  },
}))
