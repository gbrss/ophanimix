# Hoja de ruta

Cada fase tiene un **criterio de salida**: no se avanza a la siguiente hasta cumplirlo. La regla de oro del proyecto es que nadie se sube a la nave hasta que haya volado cientos de horas sin nadie arriba.

## Fase 0 · Simulación ← *estamos aquí*

- [x] Repositorio, licencia y documentación base
- [x] SITL de ArduCopter configurado como X8 coaxial
- [x] Puente MAVLink → WebSocket
- [x] Cabina v0.1: horizonte, mapa, batería, GPS, lidar, estado y mensajes
- [x] `EXTENDED_SYS_STATE` para un "en tierra / en vuelo" real
- [x] Telemetría por motor (`ESC_TELEMETRY_*`): RPM, temperatura y corriente de cada uno
- [x] Detección de falla de motor en la cabina (RPM vs. salida comandada)
- [x] Simulación de falla de motor y verificación de que la nave sigue estable
- [x] Pruebas automáticas de failsafes: motor, geocerca, radio, batería baja y crítica ([informe](pruebas/failsafes.md))
- [ ] Mapas offline con PMTiles

**Criterio de salida:** vuelos simulados completos (despegue, crucero, RTL y aterrizaje) con failsafes de batería, radio y geocerca disparados a propósito y resueltos correctamente.

## Fase 1 · Dron a escala 1:3

- [ ] Compra de componentes (ver [componentes.md](componentes.md))
- [ ] Chasis tubular de aluminio con la geometría de Ophanimix
- [ ] Primer encendido sin hélices, calibraciones, verificación de dirección de motores
- [ ] Vuelos amarrados (tethered) y AutoTune
- [ ] Cabina corriendo en la Raspberry Pi a bordo, enviando telemetría a tierra
- [ ] Prueba de corte de un motor en vuelo

**Criterio de salida:** más de 20 horas de vuelo sin incidentes, incluyendo pruebas de falla de motor y failsafes reales.

## Fase 2 · Escala 1:2 con lastre

- [ ] Escalado de propulsión y estructura
- [ ] Lastre equivalente al peso de un piloto a escala
- [ ] BMS con reporte por pack a la cabina
- [ ] Primer paracaídas balístico a escala

## Fase 3 · Tamaño real sin tripulación

- [ ] Diseño CAD completo en FreeCAD y análisis estructural
- [ ] Propulsión de alto voltaje (~400 V)
- [ ] Maniquí instrumentado en el asiento
- [ ] Cientos de horas de vuelo remoto
- [ ] Consulta formal a la DGAC sobre clasificación y requisitos

## Fase 4 · Vuelo tripulado

Solo con todo lo anterior cumplido, revisión externa del diseño y autorización vigente.
