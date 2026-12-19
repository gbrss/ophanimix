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
const MAX_MENSAJES = 30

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
  // Heurística simple de "en tierra": desarmado, o casi sin altura ni velocidad.
  // TODO: reemplazar por EXTENDED_SYS_STATE.landed_state
  estado.enTierra =
    !estado.armado ||
    (Math.abs(estado.vuelo.altitud) < 0.3 && estado.vuelo.velocidadSuelo < 0.5)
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
  const json = JSON.stringify(estado)
  for (const cliente of wss.clients) {
    if (cliente.readyState === WebSocket.OPEN) cliente.send(json)
  }
}, 1000 / HZ_CABINA)

setInterval(enviarLatido, 1000)
setInterval(pedirTelemetria, 10_000)

iniciarEnlace(MAVLINK_URL)
console.log(`✦ Ophanimix · puente MAVLink → ws://localhost:${PUERTO_WS}`)
