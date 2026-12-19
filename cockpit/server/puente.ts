/**
 * Puente MAVLink → WebSocket de Ophanimix.
 *
 * Lee MAVLink desde el autopiloto (SITL por TCP o hardware real por UDP),
 * mantiene un estado de telemetría y lo transmite a la cabina por WebSocket.
 *
 * Esta versión es SOLO LECTURA: no envía comandos de vuelo. Lo único que
 * envía es REQUEST_DATA_STREAM para pedir telemetría.
 *
 * Variables de entorno:
 *   MAVLINK_URL   tcp:127.0.0.1:5760 (SITL, por defecto) | udp:14550 (mavlink-router)
 *   PUERTO_WS     puerto del WebSocket (por defecto 8787)
 *   HZ_CABINA     frecuencia de envío a la cabina (por defecto 10)
 */
import net from 'node:net'
import dgram from 'node:dgram'
import { PassThrough } from 'node:stream'
import { WebSocketServer, WebSocket } from 'ws'
import {
  MavLinkPacketSplitter,
  MavLinkPacketParser,
  MavLinkPacketRegistry,
  MavLinkProtocolV2,
  MavLinkPacket,
  MavLinkData,
  minimal,
  common,
  ardupilotmega,
} from 'node-mavlink'
import {
  estadoInicial,
  MODOS_COPTER,
  SEVERIDADES,
  type Telemetria,
} from './estado.js'

const MAVLINK_URL = process.env.MAVLINK_URL ?? 'tcp:127.0.0.1:5760'
const PUERTO_WS = Number(process.env.PUERTO_WS ?? 8787)
const HZ_CABINA = Number(process.env.HZ_CABINA ?? 10)
const TIMEOUT_LATIDO_MS = 3000
const TIMEOUT_ESC_MS = 2000
const MAX_MENSAJES = 30

// Detección de falla de motor. Para cada motor se calcula la eficiencia
// RPM / % de salida comandada. Un motor sano responde parecido al resto; uno
// fallado recibe comando pero no gira. Se compara contra la mediana de los demás
// (así las correcciones de actitud, que bajan un brazo completo, no lo disparan)
// y la anomalía debe durar más de PERSISTENCIA_FALLA_MS.
// Comando y RPM llegan en mensajes distintos y oscilan rápido, por eso se
// comparan promedios móviles (~1 s) y no muestras instantáneas.
const UMBRAL_FALLA = 0.35
const SALIDA_MINIMA = 20 // % de salida promedio bajo el cual no se evalúa el motor
const PERSISTENCIA_FALLA_MS = 1500
const ALFA_PROMEDIO = 0.12 // suavizado exponencial a 10 Hz ≈ 0,8 s

// Identidad de la cabina en la red MAVLink (255 = estación de tierra)
const SYSID_CABINA = 255
const COMPID_CABINA = 190

const REGISTRO: MavLinkPacketRegistry = {
  ...minimal.REGISTRY,
  ...common.REGISTRY,
  ...ardupilotmega.REGISTRY,
}

const estado: Telemetria = estadoInicial(MAVLINK_URL)
let sysidAutopiloto: number | null = null
/** Estado de aterrizaje de EXTENDED_SYS_STATE; null si el autopiloto no lo envía */
let estadoAterrizaje: number | null = null
const FASES: Record<number, Telemetria['fase']> = {
  [common.MavLandedState.ON_GROUND]: 'en-tierra',
  [common.MavLandedState.TAKEOFF]: 'despegando',
  [common.MavLandedState.IN_AIR]: 'en-vuelo',
  [common.MavLandedState.LANDING]: 'aterrizando',
}

const rad2deg = (r: number) => (r * 180) / Math.PI
const norm360 = (g: number) => ((g % 360) + 360) % 360

// ───────────────────────── Procesamiento de mensajes ─────────────────────────

function procesar(paquete: MavLinkPacket) {
  const clase = REGISTRO[paquete.header.msgid]
  if (!clase) return
  const datos = paquete.protocol.data(paquete.payload, clase)
  const { sysid, compid } = paquete.header

  if (datos instanceof minimal.Heartbeat) {
    // Solo nos interesa el autopiloto, no otras estaciones de tierra
    if (datos.type === minimal.MavType.GCS) return
    if (compid !== minimal.MavComponent.AUTOPILOT1) return
    if (sysidAutopiloto === null) {
      sysidAutopiloto = sysid
      console.log(`✓ Autopiloto detectado (sysid ${sysid})`)
      pedirTelemetria()
    }
    estado.ultimoLatido = Date.now()
    estado.conectado = true
    estado.armado = (datos.baseMode & minimal.MavModeFlag.SAFETY_ARMED) !== 0
    estado.modo = MODOS_COPTER[datos.customMode] ?? `MODO ${datos.customMode}`
    return
  }

  if (sysidAutopiloto !== null && sysid !== sysidAutopiloto) return

  if (datos instanceof common.Attitude) {
    estado.actitud.alabeo = rad2deg(datos.roll)
    estado.actitud.cabeceo = rad2deg(datos.pitch)
    estado.actitud.guinada = norm360(rad2deg(datos.yaw))
  } else if (datos instanceof common.VfrHud) {
    estado.vuelo.velocidadAire = datos.airspeed
    estado.vuelo.velocidadSuelo = datos.groundspeed
    estado.vuelo.rumbo = norm360(datos.heading)
    estado.vuelo.acelerador = datos.throttle
    estado.vuelo.ascenso = datos.climb
  } else if (datos instanceof common.GlobalPositionInt) {
    estado.posicion.lat = datos.lat / 1e7
    estado.posicion.lon = datos.lon / 1e7
    estado.vuelo.altitud = datos.relativeAlt / 1000
  } else if (datos instanceof common.SysStatus) {
    estado.bateria.voltaje =
      datos.voltageBattery === 0xffff ? null : datos.voltageBattery / 1000
    estado.bateria.corriente =
      datos.currentBattery === -1 ? null : datos.currentBattery / 100
    estado.bateria.restante =
      datos.batteryRemaining === -1 ? null : datos.batteryRemaining
  } else if (datos instanceof common.GpsRawInt) {
    estado.gps.fix = datos.fixType
    estado.gps.satelites =
      datos.satellitesVisible === 255 ? 0 : datos.satellitesVisible
  } else if (datos instanceof common.DistanceSensor) {
    // Solo el lidar que mira hacia abajo (PITCH_270)
    if (datos.orientation !== common.MavSensorOrientation.PITCH_270) return
    estado.lidar.distancia = datos.currentDistance / 100
    estado.lidar.min = datos.minDistance / 100
    estado.lidar.max = datos.maxDistance / 100
  } else if (
    datos instanceof ardupilotmega.EscTelemetry1To4 ||
    datos instanceof ardupilotmega.EscTelemetry5To8
  ) {
    const base = datos instanceof ardupilotmega.EscTelemetry1To4 ? 0 : 4
    const ahora = Date.now()
    for (let i = 0; i < 4; i++) {
      const m = estado.motores[base + i]
      if (!m) continue
      m.rpm = datos.rpm[i]
      m.temperatura = datos.temperature[i]
      m.corriente = datos.current[i] / 100
      m.t = ahora
    }
  } else if (datos instanceof common.ServoOutputRaw) {
    if (datos.port !== 0) return
    const pwm = [
      datos.servo1Raw, datos.servo2Raw, datos.servo3Raw, datos.servo4Raw,
      datos.servo5Raw, datos.servo6Raw, datos.servo7Raw, datos.servo8Raw,
    ]
    pwm.forEach((p, i) => {
      const m = estado.motores[i]
      if (m) m.salida = p ? Math.max(0, Math.min(100, (p - 1000) / 10)) : null
    })
  } else if (datos instanceof common.ExtendedSysState) {
    estadoAterrizaje = datos.landedState
    estado.fase = FASES[datos.landedState] ?? null
  } else if (datos instanceof common.StatusText) {
    const texto = String(datos.text).replace(/\0/g, '').trim()
    if (!texto) return
    estado.mensajes.unshift({
      t: Date.now(),
      severidad: SEVERIDADES[datos.severity] ?? 'info',
      texto,
    })
    estado.mensajes.length = Math.min(estado.mensajes.length, MAX_MENSAJES)
    console.log(`[${SEVERIDADES[datos.severity] ?? 'info'}] ${texto}`)
  }
}

function actualizarDerivados() {
  if (
    estado.ultimoLatido !== null &&
    Date.now() - estado.ultimoLatido > TIMEOUT_LATIDO_MS
  ) {
    if (estado.conectado) console.log('✗ Se perdió el latido del autopiloto')
    estado.conectado = false
  }
  // "En tierra" según el propio autopiloto (EXTENDED_SYS_STATE.landed_state).
  // Si no llega, se usa una heurística de respaldo.
  if (estadoAterrizaje !== null && estadoAterrizaje !== common.MavLandedState.UNDEFINED) {
    estado.enTierra =
      !estado.armado || estadoAterrizaje === common.MavLandedState.ON_GROUND
  } else {
    estado.enTierra =
      !estado.armado ||
      (Math.abs(estado.vuelo.altitud) < 0.3 && estado.vuelo.velocidadSuelo < 0.5)
  }

  // Lecturas de ESC viejas se descartan
  const ahora = Date.now()
  for (const m of estado.motores) {
    if (m.t !== null && ahora - m.t > TIMEOUT_ESC_MS) {
      m.rpm = m.temperatura = m.corriente = null
      m.t = null
    }
  }

  estado.motoresEnFalla = detectarFallas()
}

/** Desde cuándo cada motor (índice 0–7) se ve anómalo; null = sano */
const anomaliaDesde: (number | null)[] = Array(8).fill(null)
/** Promedios móviles de salida (%) y RPM por motor */
const salidaProm: (number | null)[] = Array(8).fill(null)
const rpmProm: (number | null)[] = Array(8).fill(null)

function promediar(prev: number | null, v: number | null) {
  if (v === null) return null
  return prev === null ? v : prev + (v - prev) * ALFA_PROMEDIO
}

/** Motores (1–8) que reciben comando pero no giran como el resto */
function detectarFallas(): number[] {
  const ahora = Date.now()
  if (!estado.armado || estado.enTierra) {
    anomaliaDesde.fill(null)
    salidaProm.fill(null)
    rpmProm.fill(null)
    return []
  }
  estado.motores.forEach((m, i) => {
    salidaProm[i] = promediar(salidaProm[i], m.salida)
    rpmProm[i] = promediar(rpmProm[i], m.rpm)
  })
  const eficiencia = salidaProm.map((sal, i) => {
    const rpm = rpmProm[i]
    return sal !== null && rpm !== null && sal >= SALIDA_MINIMA ? rpm / sal : null
  })
  const fallas: number[] = []
  eficiencia.forEach((e, i) => {
    const otros = eficiencia.filter((x, j) => j !== i && x !== null) as number[]
    const anomalo = e !== null && otros.length >= 4 && e < mediana(otros) * UMBRAL_FALLA
    if (!anomalo) {
      anomaliaDesde[i] = null
      return
    }
    anomaliaDesde[i] ??= ahora
    if (ahora - (anomaliaDesde[i] as number) >= PERSISTENCIA_FALLA_MS) fallas.push(i + 1)
  })
  return fallas
}

function mediana(v: number[]) {
  const o = [...v].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

let fallasAnunciadas = ''
function anunciarFallas() {
  const firma = estado.motoresEnFalla.join(',')
  if (firma === fallasAnunciadas) return
  fallasAnunciadas = firma
  if (!firma) return
  const texto = `FALLA MOTOR ${estado.motoresEnFalla.map((n) => `M${n}`).join(', ')}`
  console.log(`[critico] ${texto}`)
  estado.mensajes.unshift({ t: Date.now(), severidad: 'critico', texto: `Cabina: ${texto}` })
  estado.mensajes.length = Math.min(estado.mensajes.length, MAX_MENSAJES)
}

// ───────────────────────────── Envío de mensajes ─────────────────────────────

const protocolo = new MavLinkProtocolV2(SYSID_CABINA, COMPID_CABINA)
let secuencia = 0
let escribir: ((buf: Buffer) => void) | null = null

function enviar(msg: MavLinkData) {
  if (!escribir) return
  escribir(protocolo.serialize(msg, secuencia++ & 0xff))
}

/** Pide telemetría a ~10 Hz. Es inofensivo repetirlo. */
function pedirTelemetria() {
  if (sysidAutopiloto === null) return
  const msg = new common.RequestDataStream()
  msg.targetSystem = sysidAutopiloto
  msg.targetComponent = 1
  msg.reqStreamId = common.MavDataStream.ALL
  msg.reqMessageRate = 10
  msg.startStop = 1
  enviar(msg)

  // EXTENDED_SYS_STATE no viene en ningún stream: se pide por intervalo (2 Hz)
  pedirIntervalo(245, 2)
}

function pedirIntervalo(idMensaje: number, hz: number) {
  if (sysidAutopiloto === null) return
  const cmd = new common.CommandLong()
  cmd.targetSystem = sysidAutopiloto
  cmd.targetComponent = 1
  cmd.command = common.MavCmd.SET_MESSAGE_INTERVAL
  cmd.confirmation = 0
  cmd._param1 = idMensaje
  cmd._param2 = 1e6 / hz
  cmd._param3 = cmd._param4 = cmd._param5 = cmd._param6 = cmd._param7 = 0
  enviar(cmd)
}

function enviarLatido() {
  const hb = new minimal.Heartbeat()
  hb.type = minimal.MavType.GCS
  hb.autopilot = minimal.MavAutopilot.INVALID
  hb.baseMode = 0 as minimal.MavModeFlag
  hb.customMode = 0
  hb.systemStatus = minimal.MavState.ACTIVE
  enviar(hb)
}

// ───────────────────────────────── Transporte ────────────────────────────────

function crearLector() {
  const entrada = new PassThrough()
  entrada
    .pipe(new MavLinkPacketSplitter())
    .pipe(new MavLinkPacketParser())
    .on('data', (p: MavLinkPacket) => {
      try {
        procesar(p)
      } catch (e) {
        console.error('Error procesando paquete', e)
      }
    })
  return entrada
}

function conectarTcp(host: string, puerto: number) {
  const entrada = crearLector()
  const intentar = () => {
    const socket = net.connect(puerto, host)
    socket.on('connect', () => {
      console.log(`→ Conectado a tcp:${host}:${puerto}`)
      escribir = (b) => socket.write(b)
      sysidAutopiloto = null
    })
    socket.on('data', (d) => entrada.write(d))
    socket.on('error', () => {})
    socket.on('close', () => {
      escribir = null
      setTimeout(intentar, 2000)
    })
  }
  intentar()
}

function escucharUdp(puerto: number) {
  const entrada = crearLector()
  const socket = dgram.createSocket('udp4')
  socket.on('message', (d, remoto) => {
    escribir = (b) => socket.send(b, remoto.port, remoto.address)
    entrada.write(d)
  })
  socket.bind(puerto, () => console.log(`→ Escuchando udp:0.0.0.0:${puerto}`))
}

function iniciarEnlace(url: string) {
  const [tipo, a, b] = url.split(':')
  if (tipo === 'tcp') return conectarTcp(a, Number(b))
  if (tipo === 'udp') return escucharUdp(Number(b ?? a))
  throw new Error(`MAVLINK_URL no soportada: ${url} (usa tcp:host:puerto o udp:puerto)`)
}

// ───────────────────────────────── WebSocket ─────────────────────────────────

const wss = new WebSocketServer({ port: PUERTO_WS })
wss.on('connection', (ws) => {
  ws.send(JSON.stringify(estado))
})

setInterval(() => {
  actualizarDerivados()
  anunciarFallas()
  const json = JSON.stringify(estado)
  for (const cliente of wss.clients) {
    if (cliente.readyState === WebSocket.OPEN) cliente.send(json)
  }
}, 1000 / HZ_CABINA)

setInterval(enviarLatido, 1000)
setInterval(pedirTelemetria, 10_000)

iniciarEnlace(MAVLINK_URL)
console.log(`✦ Ophanimix · puente MAVLink → ws://localhost:${PUERTO_WS}`)
