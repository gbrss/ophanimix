--[[
  OPHANIMIX · Avisos de batería por etapas

  Envía mensajes STATUSTEXT a la cabina cuando la batería cruza umbrales
  (75 %, 50 %, 30 %, 20 %). No toma acciones de vuelo: las acciones las deciden
  los failsafes nativos de ArduPilot (BATT_FS_LOW_ACT / BATT_FS_CRT_ACT).

  Instalación: copiar a APM/scripts/ en la tarjeta SD (o a ./scripts en SITL)
  y activar SCR_ENABLE = 1.
]]

local INSTANCIA = 0
local PERIODO_MS = 1000

-- Severidades MAVLink
local AVISO = 4
local CRITICO = 2
local INFO = 6

local UMBRALES = {
  { pct = 75, sev = INFO,    texto = 'Bateria 75%' },
  { pct = 50, sev = INFO,    texto = 'Bateria 50% - planifica el regreso' },
  { pct = 30, sev = AVISO,   texto = 'Bateria 30% - REGRESA AHORA' },
  { pct = 20, sev = CRITICO, texto = 'Bateria 20% - ATERRIZA YA' },
}

local ultimo_aviso = 101
local saludo_enviado = false

local function actualizar()
  if not saludo_enviado then
    gcs:send_text(INFO, 'Ophanimix: script de bateria activo')
    saludo_enviado = true
  end

  local pct = battery:capacity_remaining_pct(INSTANCIA)
  if not pct then
    return actualizar, PERIODO_MS * 5
  end

  -- Al desarmar con batería nueva se reinician los avisos
  if not arming:is_armed() and pct > ultimo_aviso + 5 then
    ultimo_aviso = 101
  end

  for _, u in ipairs(UMBRALES) do
    if pct <= u.pct and ultimo_aviso > u.pct then
      local v = battery:voltage(INSTANCIA)
      gcs:send_text(u.sev, string.format('%s (%.1f V)', u.texto, v))
      ultimo_aviso = u.pct
    end
  end

  return actualizar, PERIODO_MS
end

return actualizar, 3000
