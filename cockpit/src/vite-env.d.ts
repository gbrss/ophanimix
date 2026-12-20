/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" para compilar la demo pública (replay de un vuelo grabado) */
  readonly VITE_DEMO?: string
  /** URL pública del sitio, para las etiquetas Open Graph */
  readonly VITE_SITE_URL?: string
}
