/**
 * Horizonte artificial (PFD) dibujado en canvas.
 * Cielo/tierra con alabeo y cabeceo, escalera de cabeceo, arco de alabeo
 * y cinta de rumbo en la parte superior.
 */

const PX_POR_GRADO = 6
const CIELO_ARRIBA = '#1d5fa8'
const CIELO_ABAJO = '#5aa3e0'
const TIERRA_ARRIBA = '#8a5a2b'
const TIERRA_ABAJO = '#4a2f16'
const LINEA = 'rgba(255,255,255,0.92)'
const ACENTO = '#ffd54a'

export interface ActitudPFD {
  alabeo: number
  cabeceo: number
  rumbo: number
}

export class Horizonte {
  private ctx: CanvasRenderingContext2D
  private ancho = 0
  private alto = 0
  private actual: ActitudPFD = { alabeo: 0, cabeceo: 0, rumbo: 0 }
  private objetivo: ActitudPFD = { alabeo: 0, cabeceo: 0, rumbo: 0 }

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D no disponible')
    this.ctx = ctx
    new ResizeObserver(() => this.redimensionar()).observe(canvas)
    this.redimensionar()
    const bucle = () => {
      this.suavizar()
      this.dibujar()
      requestAnimationFrame(bucle)
    }
    requestAnimationFrame(bucle)
  }

  actualizar(a: ActitudPFD) {
    this.objetivo = a
  }

  private redimensionar() {
    const dpr = window.devicePixelRatio || 1
    const r = this.canvas.getBoundingClientRect()
    this.ancho = r.width
    this.alto = r.height
    this.canvas.width = Math.round(r.width * dpr)
    this.canvas.height = Math.round(r.height * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  /** Interpolación suave entre muestras de telemetría (10 Hz → 60 fps) */
  private suavizar() {
    const k = 0.25
    const a = this.actual
    const o = this.objetivo
    a.alabeo += (o.alabeo - a.alabeo) * k
    a.cabeceo += (o.cabeceo - a.cabeceo) * k
    let d = o.rumbo - a.rumbo
    if (d > 180) d -= 360
    if (d < -180) d += 360
    a.rumbo = (a.rumbo + d * k + 360) % 360
  }

  private dibujar() {
    const { ctx, ancho: w, alto: h } = this
    if (!w || !h) return
    const cx = w / 2
    const cy = h / 2 + 14
    const { alabeo, cabeceo, rumbo } = this.actual

    ctx.clearRect(0, 0, w, h)

    // ── Cielo y tierra ──
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate((-alabeo * Math.PI) / 180)
    ctx.translate(0, cabeceo * PX_POR_GRADO)
    const R = Math.hypot(w, h) * 1.5

    const cielo = ctx.createLinearGradient(0, -h, 0, 0)
    cielo.addColorStop(0, CIELO_ARRIBA)
    cielo.addColorStop(1, CIELO_ABAJO)
    ctx.fillStyle = cielo
    ctx.fillRect(-R, -R, 2 * R, R)

    const tierra = ctx.createLinearGradient(0, 0, 0, h)
    tierra.addColorStop(0, TIERRA_ARRIBA)
    tierra.addColorStop(1, TIERRA_ABAJO)
    ctx.fillStyle = tierra
    ctx.fillRect(-R, 0, 2 * R, R)

    ctx.strokeStyle = LINEA
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-R, 0)
    ctx.lineTo(R, 0)
    ctx.stroke()

    // ── Escalera de cabeceo ──
    ctx.font = '600 12px "Inter", system-ui, sans-serif'
    ctx.fillStyle = LINEA
    ctx.textBaseline = 'middle'
    for (let g = -90; g <= 90; g += 5) {
      if (g === 0) continue
      const y = -g * PX_POR_GRADO
      if (Math.abs(y + cabeceo * PX_POR_GRADO) > h * 0.3) continue
      const largo = g % 10 === 0 ? 60 : 26
      ctx.lineWidth = g % 10 === 0 ? 1.6 : 1
      ctx.beginPath()
      ctx.moveTo(-largo / 2, y)
      ctx.lineTo(largo / 2, y)
      ctx.stroke()
      if (g % 10 === 0) {
        ctx.textAlign = 'right'
        ctx.fillText(String(Math.abs(g)), -largo / 2 - 6, y)
        ctx.textAlign = 'left'
        ctx.fillText(String(Math.abs(g)), largo / 2 + 6, y)
      }
    }
    ctx.restore()

    // ── Arco de alabeo ──
    const rArco = Math.min(w, h) * 0.36
    ctx.save()
    ctx.translate(cx, cy)
    ctx.strokeStyle = LINEA
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(0, 0, rArco, (-150 * Math.PI) / 180, (-30 * Math.PI) / 180)
    ctx.stroke()
    for (const m of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const ang = ((m - 90) * Math.PI) / 180
      const l = m % 30 === 0 ? 12 : 7
      ctx.beginPath()
      ctx.moveTo(Math.cos(ang) * rArco, Math.sin(ang) * rArco)
      ctx.lineTo(Math.cos(ang) * (rArco + l), Math.sin(ang) * (rArco + l))
      ctx.stroke()
    }
    // Indicador de alabeo (gira con la nave)
    ctx.rotate((-alabeo * Math.PI) / 180)
    ctx.fillStyle = ACENTO
    ctx.beginPath()
    ctx.moveTo(0, -rArco + 2)
    ctx.lineTo(-8, -rArco + 15)
    ctx.lineTo(8, -rArco + 15)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // ── Símbolo de la aeronave (fijo) ──
    ctx.save()
    ctx.translate(cx, cy)
    ctx.strokeStyle = ACENTO
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(-70, 0)
    ctx.lineTo(-26, 0)
    ctx.lineTo(-14, 10)
    ctx.moveTo(70, 0)
    ctx.lineTo(26, 0)
    ctx.lineTo(14, 10)
    ctx.stroke()
    ctx.fillStyle = ACENTO
    ctx.beginPath()
    ctx.arc(0, 0, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    this.dibujarCintaRumbo(rumbo)
  }

  private dibujarCintaRumbo(rumbo: number) {
    const { ctx, ancho: w } = this
    const altoCinta = 30
    ctx.save()
    ctx.fillStyle = 'rgba(5,7,13,0.55)'
    ctx.fillRect(0, 0, w, altoCinta)
    ctx.beginPath()
    ctx.rect(0, 0, w, altoCinta)
    ctx.clip()

    const pxPorGrado = 4
    const cardinales: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' }
    ctx.strokeStyle = LINEA
    ctx.fillStyle = LINEA
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.font = '600 11px "Inter", system-ui, sans-serif'
    const rango = w / 2 / pxPorGrado + 10
    for (let g = Math.floor(rumbo - rango); g <= rumbo + rango; g++) {
      if (g % 5 !== 0) continue
      const x = w / 2 + (g - rumbo) * pxPorGrado
      const gn = ((g % 360) + 360) % 360
      const largo = gn % 10 === 0 ? 9 : 5
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, altoCinta)
      ctx.lineTo(x, altoCinta - largo)
      ctx.stroke()
      if (gn % 30 === 0) {
        ctx.fillText(cardinales[gn] ?? String(gn / 10).padStart(2, '0'), x, 14)
      }
    }
    ctx.restore()

    // Marcador central
    ctx.fillStyle = ACENTO
    ctx.beginPath()
    ctx.moveTo(w / 2, altoCinta + 1)
    ctx.lineTo(w / 2 - 6, altoCinta + 9)
    ctx.lineTo(w / 2 + 6, altoCinta + 9)
    ctx.closePath()
    ctx.fill()
  }
}
