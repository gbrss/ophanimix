/**
 * Graba lo que ve la cabina (los fotogramas del puente) en un JSON para la
 * demo pública. Uso:  npx tsx server/grabar.ts salida.json [segundos-máx]
 */
import { writeFileSync } from 'node:fs'
import WebSocket from 'ws'
import type { Telemetria } from './estado'

const salida = process.argv[2] ?? 'demo.json'
const maximo = Number(process.argv[3] ?? 180) * 1000
const url = process.env.PUENTE_WS ?? 'ws://localhost:8787/telemetria'

const r = (n: number | null, d: number) => (n === null ? null : Number(n.toFixed(d)))
const cuadros: unknown[] = []
// La telemetría de ESC del SITL es ruidosa (RPM muestra a muestra casi aleatoria),
// así que se graba un promedio móvil. La detección de falla ya trabaja así.
const suave = { rpm: Array<number | null>(8).fill(null), tmp: Array<number | null>(8).fill(null), cor: Array<number | null>(8).fill(null), bat: null as number | null }
const ema = (prev: number | null, x: number | null, a: number) => (x === null ? prev : prev === null ? x : prev + a * (x - prev))
let inicio = 0
let despegado = false
let aterrizado = false
let ultimoT = -1

const ws = new WebSocket(url)
ws.on('message', (raw) => {
  const t = JSON.parse(raw.toString()) as Telemetria
  if (!t.conectado || t.posicion.lat === null) return
  if (!t.armado && !despegado) {
    // los reintentos de armado del guion no deben quedar en la grabación
    inicio = 0
    cuadros.length = 0
    ultimoT = -1
    return
  }
  if (!inicio) inicio = Date.now() - 1500
  const ms = Date.now() - inicio
  if (ms - ultimoT < 95) return
  ultimoT = ms
  if (t.fase === 'en-vuelo' || t.vuelo.altitud > 2) despegado = true
  if (despegado && t.fase === 'en-tierra' && !t.armado) aterrizado = true

  cuadros.push({
    ms,
    armado: t.armado,
    modo: t.modo,
    fase: t.fase,
    actitud: { alabeo: r(t.actitud.alabeo, 1), cabeceo: r(t.actitud.cabeceo, 1), guinada: r(t.actitud.guinada, 0) },
    vuelo: {
      altitud: r(t.vuelo.altitud, 1), velocidadSuelo: r(t.vuelo.velocidadSuelo, 1),
      rumbo: r(t.vuelo.rumbo, 0), ascenso: r(t.vuelo.ascenso, 1), acelerador: t.vuelo.acelerador,
    },
    posicion: { lat: r(t.posicion.lat, 6), lon: r(t.posicion.lon, 6) },
    bateria: { voltaje: r(t.bateria.voltaje, 1), corriente: r(t.bateria.corriente, 1), restante: r(t.bateria.restante, 0) },
    gps: t.gps,
    lidar: { distancia: r(t.lidar.distancia, 2), max: t.lidar.max },
    motores: t.motores.map((m, i) => {
      suave.rpm[i] = ema(suave.rpm[i], m.rpm, 0.12)
      suave.tmp[i] = ema(suave.tmp[i], m.temperatura, 0.2)
      suave.cor[i] = ema(suave.cor[i], m.corriente, 0.2)
      return { rpm: r(suave.rpm[i], 0), temperatura: r(suave.tmp[i], 0), corriente: r(suave.cor[i], 1) }
    }),
    motoresEnFalla: t.motoresEnFalla,
    mensajes: t.mensajes.filter((x) => x.t - inicio > -1500).slice(0, 6).map((x) => ({ ms: x.t - inicio, severidad: x.severidad, texto: x.texto })),
  })
  if (aterrizado || ms > maximo) terminar()
})

let fin = false
function terminar() {
  if (fin) return
  fin = true
  // deja unos segundos finales en tierra
  setTimeout(() => {
    writeFileSync(salida, JSON.stringify({ version: 1, hz: 10, cuadros }))
    console.log(`✓ ${cuadros.length} cuadros → ${salida}`)
    process.exit(0)
  }, 4000)
}
ws.on('error', (e) => { console.error('✗', e.message); process.exit(1) })
