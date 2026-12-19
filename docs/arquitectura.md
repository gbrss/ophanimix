# Arquitectura

Ophanimix separa con claridad **lo que mantiene la nave en el aire** de **lo que construimos encima**. El control de vuelo es ArduPilot, probado durante años en miles de aeronaves; todo lo propio vive en capas superiores que pueden fallar sin tumbar la nave.

```mermaid
flowchart LR
  subgraph Nave["Aeronave"]
    direction TB
    S[Sensores<br/>IMU ×3 · GPS · Lidar · Baro] --> FC
    FC["Controladora de vuelo<br/><b>ArduPilot</b><br/>Cube Orange+"]
    FC -->|DShot| ESC[8 ESC AM32] --> M[8 motores<br/>X8 coaxial]
    BMS[BMS por pack] --> FC
    FC <-->|MAVLink serial| RPI
    RPI["Computador de compañía<br/>Raspberry Pi 5<br/>mavlink-router"]
  end

  RPI -->|UDP 14550| P["Puente MAVLink<br/>cockpit/server"]
  P -->|WebSocket JSON| C["Cabina web<br/>cockpit/src"]
  RPI -.->|telemetría remota| T[Estación de tierra]
  RC[Radio ExpressLRS] -->|CRSF| FC
```

## Capas

| Capa | Dónde | Qué hace | Si falla… |
|---|---|---|---|
| **Control de vuelo** | `firmware/params` | Estabilización, mezcla de motores, failsafes, geocerca | Es la capa crítica: por eso no se reescribe, se configura |
| **Scripts a bordo** | `firmware/scripts` | Lógica propia en Lua dentro de la controladora (avisos, chequeos) | ArduPilot sigue volando; el script se detiene solo |
| **Puente MAVLink** | `cockpit/server` | Traduce MAVLink a un estado JSON simple | La cabina queda sin datos; la nave no se entera |
| **Cabina** | `cockpit/src` | Pantalla del piloto: horizonte, mapa, batería, alertas | El piloto vuela con la radio y los failsafes nativos |

## Simulación primero

Todo el software se desarrolla contra **ArduPilot SITL**, el mismo firmware compilado para PC con física simulada. El SITL habla exactamente el mismo MAVLink que la controladora real, así que la cabina no distingue entre ambos:

| Entorno | `MAVLINK_URL` |
|---|---|
| SITL local o Docker | `tcp:127.0.0.1:5760` |
| Controladora real vía Raspberry Pi | `udp:14550` |

## Principios

1. **El núcleo de vuelo no se toca.** Si algo se puede resolver con parámetros o Lua, no se modifica el código C++ de ArduPilot.
2. **La cabina es de solo lectura** hasta que el sistema demuestre ser confiable en simulación y a escala. Enviar comandos de vuelo desde la cabina será una decisión explícita y revisada.
3. **Redundancia física antes que inteligencia de software.** Motor de sobra, batería dividida y paracaídas valen más que cualquier algoritmo.
4. **Todo es open source.** Firmware (GPLv3), ESC (AM32), radio (ExpressLRS), mapas (OpenFreeMap) y CAD (FreeCAD).
