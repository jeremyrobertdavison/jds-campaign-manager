import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [
      react(),
      {
        name: 'jdcm-development-csp',
        apply: 'serve',
        transformIndexHtml(html) {
          // Vite's React refresh preamble requires inline scripts in development only.
          return html
            .replace("script-src 'self';", "script-src 'self' 'unsafe-inline';")
            .replace("connect-src 'self';", "connect-src 'self' ws://localhost:* ws://127.0.0.1:*;")
        }
      }
    ]
  }
})
