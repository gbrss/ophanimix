import { defineConfig } from 'vite'

const PUERTO_WS = Number(process.env.PUERTO_WS ?? 8787)

export default defineConfig({
  server: {
    port: 5173,
    host: true,
    proxy: {
      // La cabina se conecta a /telemetria y Vite lo reenvía al puente MAVLink
      '/telemetria': {
        target: `ws://localhost:${PUERTO_WS}`,
        ws: true,
        rewrite: () => '/',
      },
    },
  },
})
