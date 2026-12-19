/**
 * Estado de telemetría compartido entre el puente MAVLink y la cabina.
 * Todas las unidades en SI salvo que se indique lo contrario.
 */

export type Severidad =
  | 'emergencia'
  | 'alerta'
  | 'critico'
  | 'error'
  | 'aviso'
  | 'nota'
  | 'info'
  | 'debug'

export interface MensajeSistema {
  t: number
  severidad: Severidad
  texto: string
}

export interface Telemetria {
  /** Hay latidos (HEARTBEAT) recientes del autopiloto */
  conectado: boolean
  /** Marca de tiempo (ms) del último latido recibido */
  ultimoLatido: number | null
  /** Origen configurado, p. ej. tcp:127.0.0.1:5760 */
  enlace: string

  armado: boolean
  modo: string
  enTierra: boolean
  /** Fase de vuelo según el autopiloto (EXTENDED_SYS_STATE); null si no lo informa */
  fase: 'en-tierra' | 'despegando' | 'en-vuelo' | 'aterrizando' | null

  actitud: {
    /** grados, positivo = ala derecha abajo */
    alabeo: number
    /** grados, positivo = nariz arriba */
    cabeceo: number
    /** grados 0–360 */
    guinada: number
  }

  vuelo: {
    /** metros sobre el punto de despegue */
    altitud: number
    /** m/s */
    velocidadSuelo: number
    /** m/s */
    velocidadAire: number
    /** grados 0–360 */
    rumbo: number
    /** m/s, positivo = subiendo */
    ascenso: number
    /** % 0–100 */
    acelerador: number
  }

  posicion: {
    lat: number | null
    lon: number | null
  }

  bateria: {
    /** volts */
    voltaje: number | null
    /** amperes */
    corriente: number | null
    /** % 0–100 */
    restante: number | null
  }

  gps: {
    /** 0 sin GPS, 1 sin fix, 2 2D, 3 3D, 4+ DGPS/RTK */
    fix: number
    satelites: number
  }

  lidar: {
    /** metros, null si no hay sensor */
    distancia: number | null
    min: number | null
    max: number | null
  }

  /** Telemetría por motor (ESC), índice 0 = motor 1 */
  motores: Motor[]
  /** Números de motor (1–8) que parecen haber fallado */
  motoresEnFalla: number[]

  mensajes: MensajeSistema[]
}

export interface Motor {
  /** % de salida comandada por la controladora (PWM 1000–2000 → 0–100) */
  salida: number | null
  rpm: number | null
  /** °C */
  temperatura: number | null
  /** amperes */
  corriente: number | null
  /** ms de la última lectura */
  t: number | null
}

export const NUM_MOTORES = 8

export function estadoInicial(enlace: string): Telemetria {
  return {
    conectado: false,
    ultimoLatido: null,
    enlace,
    armado: false,
    modo: '—',
    enTierra: true,
    fase: null,
    actitud: { alabeo: 0, cabeceo: 0, guinada: 0 },
    vuelo: {
      altitud: 0,
      velocidadSuelo: 0,
      velocidadAire: 0,
      rumbo: 0,
      ascenso: 0,
      acelerador: 0,
    },
    posicion: { lat: null, lon: null },
    bateria: { voltaje: null, corriente: null, restante: null },
    gps: { fix: 0, satelites: 0 },
    lidar: { distancia: null, min: null, max: null },
    motores: Array.from({ length: NUM_MOTORES }, () => ({
      salida: null,
      rpm: null,
      temperatura: null,
      corriente: null,
      t: null,
    })),
    motoresEnFalla: [],
    mensajes: [],
  }
}

/** Modos de vuelo de ArduCopter (custom_mode del HEARTBEAT) */
export const MODOS_COPTER: Record<number, string> = {
  0: 'STABILIZE',
  1: 'ACRO',
  2: 'ALT_HOLD',
  3: 'AUTO',
  4: 'GUIDED',
  5: 'LOITER',
  6: 'RTL',
  7: 'CIRCLE',
  9: 'LAND',
  11: 'DRIFT',
  13: 'SPORT',
  14: 'FLIP',
  15: 'AUTOTUNE',
  16: 'POSHOLD',
  17: 'BRAKE',
  18: 'THROW',
  19: 'AVOID_ADSB',
  20: 'GUIDED_NOGPS',
  21: 'SMART_RTL',
  22: 'FLOWHOLD',
  23: 'FOLLOW',
  24: 'ZIGZAG',
  25: 'SYSTEMID',
  26: 'AUTOROTATE',
  27: 'AUTO_RTL',
  28: 'TURTLE',
}

export const SEVERIDADES: Severidad[] = [
  'emergencia',
  'alerta',
  'critico',
  'error',
  'aviso',
  'nota',
  'info',
  'debug',
]
