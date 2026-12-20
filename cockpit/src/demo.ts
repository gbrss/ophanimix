/**
 * Modo demo: reproduce un vuelo grabado del simulador (ArduPilot SITL) con la
 * misma interfaz de la cabina, sin necesitar autopiloto ni puente MAVLink.
 *
 * El vuelo se grabó con `server/grabar.ts` mientras `sim/vuelo-grabacion.py`
 * volaba el X8 en el SITL. Son datos reales del simulador, no una animación.
 */
import { estadoInicial, type Severidad, type Telemetria } from '../server/estado'

interface Cuadro {
  ms: number
  armado: boolean
  modo: string
  fase: Telemetria['fase']
  actitud: { alabeo: number; cabeceo: number; guinada: number }
  vuelo: Omit<Telemetria['vuelo'], 'velocidadAire'>
  posicion: Telemetria['posicion']
  bateria: Telemetria['bateria']
  gps: Telemetria['gps']
  lidar: Telemetria['lidar']
  motores: { rpm: number | null; temperatura: number | null; corriente: number | null }[]
  motoresEnFalla: number[]
  mensajes: { ms: number; severidad: Severidad; texto: string }[]
}

const PAUSA_FINAL_MS = 5000
const VELOCIDADES = [1, 2, 4]

export interface Reproductor {
  /** Se llama en cada cuadro con el estado y si hubo un salto (para limpiar la estela) */
  alCuadro: (t: Telemetria, salto: boolean) => void
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function aTelemetria(c: Cuadro): Telemetria {
  const t = estadoInicial('Replay de un vuelo grabado en el simulador')
  t.conectado = true
  t.armado = c.armado
  t.modo = c.modo
  t.fase = c.fase
  t.enTierra = c.fase === 'en-tierra'
  t.actitud = c.actitud
  t.vuelo = { ...c.vuelo, velocidadAire: c.vuelo.velocidadSuelo }
  t.posicion = c.posicion
  t.bateria = c.bateria
  t.gps = c.gps
  t.lidar = c.lidar
  t.motoresEnFalla = c.motoresEnFalla
  t.motores = c.motores.map((m, i) => ({
    salida: null,
    rpm: m.rpm,
    temperatura: m.temperatura,
    corriente: m.corriente,
    t: c.motoresEnFalla.includes(i + 1) ? null : 0,
  }))
  // En el replay el campo `t` de cada mensaje es el instante del vuelo (ms)
  t.mensajes = c.mensajes.map((m) => ({ t: m.ms, severidad: m.severidad, texto: m.texto }))
  return t
}

export async function iniciarDemo(r: Reproductor) {
  const barra = document.getElementById('demo') as HTMLElement
  const play = document.getElementById('demo-play') as HTMLButtonElement
  const control = document.getElementById('demo-tiempo') as HTMLInputElement
  const etiqueta = document.getElementById('demo-reloj') as HTMLElement
  const vel = document.getElementById('demo-vel') as HTMLButtonElement
  const aviso = document.getElementById('demo-falla') as HTMLElement

  const resp = await fetch(`${import.meta.env.BASE_URL}demo/vuelo.json`)
  const { cuadros } = (await resp.json()) as { cuadros: Cuadro[] }
  const total = cuadros[cuadros.length - 1].ms
  barra.hidden = false
  control.max = String(total)

  const instanteFalla = cuadros.find((c) => c.motoresEnFalla.length)?.ms ?? null
  if (instanteFalla !== null) {
    aviso.style.left = `${(instanteFalla / total) * 100}%`
    aviso.hidden = false
  }

  let pos = 0 // ms del vuelo
  let indice = 0
  let jugando = true
  let rapidez = 0
  let anterior = performance.now()
  let finEn: number | null = null

  const buscar = (ms: number) => {
    let lo = 0
    let hi = cuadros.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (cuadros[mid].ms <= ms) lo = mid
      else hi = mid - 1
    }
    return lo
  }

  const dibujar = (salto: boolean) => {
    r.alCuadro(aTelemetria(cuadros[indice]), salto)
    control.value = String(pos)
    etiqueta.textContent = `${mmss(pos)} / ${mmss(total)}`
  }

  const fijarEstado = (v: boolean) => {
    jugando = v
    play.textContent = v ? '❚❚' : '▶'
    play.setAttribute('aria-label', v ? 'Pausar' : 'Reproducir')
  }

  play.onclick = () => {
    if (!jugando && pos >= total) {
      pos = 0
      indice = 0
      dibujar(true)
    }
    finEn = null
    fijarEstado(!jugando)
  }
  vel.onclick = () => {
    rapidez = (rapidez + 1) % VELOCIDADES.length
    vel.textContent = `${VELOCIDADES[rapidez]}×`
  }
  control.oninput = () => {
    pos = Number(control.value)
    indice = buscar(pos)
    finEn = null
    dibujar(true)
  }

  const paso = (ahora: number) => {
    const dt = ahora - anterior
    anterior = ahora
    if (jugando) {
      if (finEn !== null) {
        if (ahora >= finEn) {
          finEn = null
          pos = 0
          indice = 0
          dibujar(true)
        }
      } else {
        pos = Math.min(total, pos + dt * VELOCIDADES[rapidez])
        const nuevo = buscar(pos)
        if (nuevo !== indice) {
          indice = nuevo
          dibujar(false)
        } else {
          control.value = String(pos)
          etiqueta.textContent = `${mmss(pos)} / ${mmss(total)}`
        }
        if (pos >= total) finEn = ahora + PAUSA_FINAL_MS
      }
    }
    requestAnimationFrame(paso)
  }

  dibujar(true)
  requestAnimationFrame((t) => {
    anterior = t
    paso(t)
  })
}

export { mmss }
