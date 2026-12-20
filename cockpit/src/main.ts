import './styles.css'
import type { Telemetria, MensajeSistema, Motor } from '../server/estado'
import { Horizonte } from './ui/horizonte'
import { Mapa } from './ui/mapa'
import { iniciarDemo, mmss } from './demo'

const DEMO = import.meta.env.VITE_DEMO === '1' || new URLSearchParams(location.search).has('demo')

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T

const horizonte = new Horizonte($<HTMLCanvasElement>('horizonte'))
const mapa = new Mapa($('mapa'))

// ─────────────────────────────── Utilidades ────────────────────────────────

const fmt = (n: number | null, dec = 0, sufijo = '') =>
  n === null || Number.isNaN(n) ? '—' : `${n.toFixed(dec)}${sufijo}`

function tira(id: string, valor: string, nivel: 'ok' | 'aviso' | 'peligro' | '' = '') {
  const el = $(id)
  el.querySelector('strong')!.textContent = valor
  el.dataset.nivel = nivel
}

function nivelBateria(pct: number | null) {
  if (pct === null) return ''
  if (pct <= 20) return 'peligro'
  if (pct <= 35) return 'aviso'
  return 'ok'
}

// ─────────────────────────────── Motores ───────────────────────────────────

const RPM_ESCALA_INICIAL = 8000
let rpmEscala = RPM_ESCALA_INICIAL

const celdasMotor = Array.from({ length: 8 }, (_, i) => {
  const el = document.createElement('div')
  el.className = 'motor'
  el.dataset.estado = 'sin-datos'
  el.innerHTML = `<span class="id">M${i + 1}</span>
    <span class="rpm">—</span>
    <span class="extra">—</span>
    <span class="barra-rpm"><i></i></span>`
  $('motores').append(el)
  return {
    el,
    rpm: el.querySelector('.rpm') as HTMLElement,
    extra: el.querySelector('.extra') as HTMLElement,
    barra: el.querySelector('.barra-rpm i') as HTMLElement,
  }
})

function renderMotores(motores: Motor[], enFalla: number[]) {
  const maxActual = Math.max(0, ...motores.map((m) => m.rpm ?? 0))
  rpmEscala = Math.max(RPM_ESCALA_INICIAL, maxActual * 1.15, rpmEscala * 0.999)
  motores.forEach((m, i) => {
    const c = celdasMotor[i]
    if (!c) return
    const falla = enFalla.includes(i + 1)
    c.el.dataset.estado = m.rpm === null ? 'sin-datos' : falla ? 'falla' : 'ok'
    c.rpm.innerHTML = m.rpm === null ? '—' : `${Math.round(m.rpm)}<small>rpm</small>`
    c.extra.textContent =
      m.rpm === null ? 'sin telemetría' : `${fmt(m.temperatura, 0, '°C')} · ${fmt(m.corriente, 1, ' A')}`
    c.barra.style.setProperty('--nivel', `${Math.min(100, ((m.rpm ?? 0) / rpmEscala) * 100)}%`)
  })

  const alerta = $('alerta-falla')
  alerta.hidden = enFalla.length === 0
  alerta.textContent = `FALLA ${enFalla.map((n) => `M${n}`).join(' · ')}`
}

const FIX_GPS = ['SIN GPS', 'SIN FIX', '2D', '3D', 'DGPS', 'RTK FLOT', 'RTK FIJO', 'ESTÁTICO', 'PPP']

// ─────────────────────────────── Render ────────────────────────────────────

let ultimaFirmaMensajes = ''

function render(t: Telemetria) {
  document.body.classList.toggle('desconectado', !t.conectado)
  if (!DEMO) $('sin-enlace-detalle').textContent = `Enlace: ${t.enlace}`

  // Barra superior
  const enlace = $('enlace')
  enlace.dataset.nivel = t.conectado ? 'ok' : 'peligro'
  enlace.querySelector('span')!.textContent = t.conectado ? (DEMO ? 'Replay SITL' : 'Enlace OK') : 'Sin enlace'
  $('modo').textContent = t.modo

  const pct = t.bateria.restante
  const mini = $('bateria-mini')
  mini.dataset.nivel = nivelBateria(pct)
  mini.querySelector('span')!.textContent = fmt(pct, 0, '%')
  ;(mini.querySelector('b') as HTMLElement).style.setProperty('--pct', `${pct ?? 0}%`)

  // PFD
  horizonte.actualizar({
    alabeo: t.actitud.alabeo,
    cabeceo: t.actitud.cabeceo,
    rumbo: t.vuelo.rumbo,
  })
  $('altitud').textContent = Math.max(0, t.vuelo.altitud).toFixed(t.vuelo.altitud < 10 ? 1 : 0)
  $('velocidad').textContent = (t.vuelo.velocidadSuelo * 3.6).toFixed(0)
  $('ascenso').textContent = `${t.vuelo.ascenso >= 0 ? '+' : ''}${t.vuelo.ascenso.toFixed(1)}`

  // Mapa
  mapa.actualizar(t.posicion.lat, t.posicion.lon, t.vuelo.rumbo)
  $('rumbo').textContent = `${Math.round(t.vuelo.rumbo).toString().padStart(3, '0')}°`

  // Tiras inferiores
  tira('t-bateria', fmt(pct, 0, '%'), nivelBateria(pct))
  tira('t-voltaje', fmt(t.bateria.voltaje, 1, ' V'))
  tira('t-corriente', fmt(t.bateria.corriente, 1, ' A'))
  tira(
    't-gps',
    `${FIX_GPS[t.gps.fix] ?? t.gps.fix} · ${t.gps.satelites}`,
    t.gps.fix >= 3 ? 'ok' : t.gps.fix === 2 ? 'aviso' : 'peligro',
  )
  const { distancia, max } = t.lidar
  const fueraDeRango = distancia !== null && max !== null && distancia >= max
  tira(
    't-lidar',
    distancia === null ? 'N/D' : fueraDeRango ? `> ${max} m` : fmt(distancia, 2, ' m'),
    distancia === null ? 'aviso' : fueraDeRango ? '' : 'ok',
  )
  const fase = t.fase ?? (t.enTierra ? 'en-tierra' : 'en-vuelo')
  tira(
    't-tierra',
    fase.replace('-', ' ').toUpperCase(),
    fase === 'en-tierra' ? '' : fase === 'en-vuelo' ? 'ok' : 'aviso',
  )
  tira('t-armado', t.armado ? 'ARMADO' : 'DESARMADO', t.armado ? 'peligro' : 'ok')
  tira('t-acel', `${t.vuelo.acelerador}%`)

  renderMotores(t.motores, t.motoresEnFalla)
  renderMensajes(t.mensajes)
}

function renderMensajes(mensajes: MensajeSistema[]) {
  const firma = mensajes.slice(0, 6).map((m) => m.t + m.texto).join('|')
  if (firma === ultimaFirmaMensajes) return
  ultimaFirmaMensajes = firma
  const cont = $('mensajes')
  cont.replaceChildren(
    ...mensajes.slice(0, 6).map((m) => {
      const el = document.createElement('span')
      el.className = `msg msg-${m.severidad}`
      const hora = DEMO ? mmss(m.t) : new Date(m.t).toLocaleTimeString('es-CL', { hour12: false })
      el.textContent = `${hora}  ${m.texto}`
      return el
    }),
  )
}

// ─────────────────────────────── Conexión ──────────────────────────────────

function conectar() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  const ws = new WebSocket(`${proto}://${location.host}/telemetria`)
  ws.onmessage = (e) => render(JSON.parse(e.data) as Telemetria)
  ws.onclose = () => {
    document.body.classList.add('desconectado')
    $('sin-enlace-detalle').textContent = 'Sin conexión con el puente MAVLink. Reintentando…'
    setTimeout(conectar, 1500)
  }
}

// Reloj
setInterval(() => {
  $('reloj').textContent = new Date().toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}, 1000)

if (DEMO) {
  document.body.classList.add('demo')
  document.title = 'Ophanimix · Demo de la cabina'
  void iniciarDemo({
    alCuadro: (t, salto) => {
      if (salto) {
        mapa.limpiarEstela()
        ultimaFirmaMensajes = ''
      }
      render(t)
    },
  })
} else {
  document.body.classList.add('desconectado')
  conectar()
}
