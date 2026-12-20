/**
 * Mapa de navegación con MapLibre + OpenFreeMap (100 % open source, sin API key).
 * Muestra la posición de la nave orientada según el rumbo y la estela recorrida.
 *
 * Nota: en vuelo real no se puede depender de internet. Más adelante este mapa
 * debe usar teselas descargadas localmente (PMTiles) en la Raspberry Pi.
 */
import maplibregl, { type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

// Estilo claro de OpenFreeMap; se oscurece por CSS para la cabina (ver styles.css)
const ESTILO = 'https://tiles.openfreemap.org/styles/liberty'
const MAX_PUNTOS_ESTELA = 2000

export class Mapa {
  private mapa: maplibregl.Map
  private marcador: maplibregl.Marker
  private icono: HTMLDivElement
  private estela: [number, number][] = []
  private listo = false
  private centrado = false

  constructor(contenedor: HTMLElement) {
    this.mapa = new maplibregl.Map({
      container: contenedor,
      style: ESTILO,
      center: [-71.6127, -33.0472],
      zoom: 15,
      attributionControl: { compact: true },
    })

    this.icono = document.createElement('div')
    this.icono.className = 'nave'
    this.icono.innerHTML = `<svg viewBox="0 0 40 40" width="40" height="40">
      <circle cx="20" cy="20" r="17" fill="rgba(124,196,255,.15)" stroke="#7cc4ff" stroke-width="1.5"/>
      <path d="M20 6 L28 30 L20 25 L12 30 Z" fill="#ffd54a" stroke="#05070d" stroke-width="1.2"/>
    </svg>`
    this.marcador = new maplibregl.Marker({ element: this.icono, rotationAlignment: 'map' })

    this.mapa.on('load', () => {
      this.mapa.addSource('estela', {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } },
      })
      this.mapa.addLayer({
        id: 'estela',
        type: 'line',
        source: 'estela',
        paint: { 'line-color': '#ff7a45', 'line-width': 3, 'line-opacity': 0.85 },
      })
      this.listo = true
    })
  }

  /** Borra la estela (p. ej. al saltar en el replay de la demo) */
  limpiarEstela() {
    this.estela = []
    if (this.listo) {
      ;(this.mapa.getSource('estela') as GeoJSONSource).setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [] },
      })
    }
  }

  actualizar(lat: number | null, lon: number | null, rumbo: number) {
    if (lat === null || lon === null || (lat === 0 && lon === 0)) return
    const pos: [number, number] = [lon, lat]
    this.marcador.setLngLat(pos).setRotation(rumbo)
    if (!this.centrado) {
      this.marcador.addTo(this.mapa)
      this.mapa.jumpTo({ center: pos, zoom: 16 })
      this.centrado = true
    } else if (!this.mapa.getBounds().contains(pos)) {
      this.mapa.easeTo({ center: pos, duration: 600 })
    }

    const ultimo = this.estela[this.estela.length - 1]
    if (!ultimo || Math.abs(ultimo[0] - lon) + Math.abs(ultimo[1] - lat) > 2e-6) {
      this.estela.push(pos)
      if (this.estela.length > MAX_PUNTOS_ESTELA) this.estela.shift()
      if (this.listo) {
        ;(this.mapa.getSource('estela') as GeoJSONSource).setData({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: this.estela },
        })
      }
    }
  }
}
