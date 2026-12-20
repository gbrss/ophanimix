<div align="center">

<img src="docs/assets/ophanimix-render.webp" alt="Render conceptual de Ophanimix" width="100%" />

<br/>
<br/>

# ◎ O P H A N I M I X

### eVTOL personal eléctrico · monoplaza · open source de punta a punta

*Ruedas dentro de ruedas.* Ocho rotores coaxiales, un piloto y un sistema completo —firmware, cabina y telemetría— construido a la vista de todos.

<br/>

[![Licencia GPLv3](https://img.shields.io/badge/licencia-GPLv3-7cc4ff?style=for-the-badge)](LICENSE)
[![ArduPilot](https://img.shields.io/badge/ArduPilot-Copter%204.7-0b5394?style=for-the-badge)](https://ardupilot.org)
[![MAVLink](https://img.shields.io/badge/MAVLink-v2-3ddc84?style=for-the-badge)](https://mavlink.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-cabina-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](cockpit)
[![Fase](https://img.shields.io/badge/fase-0%20·%20simulación-ffc542?style=for-the-badge)](docs/hoja-de-ruta.md)

[**Arquitectura**](docs/arquitectura.md) · [**Hoja de ruta**](docs/hoja-de-ruta.md) · [**Componentes**](docs/componentes.md) · [**Hardware DIY**](docs/hardware-diy.md) · [**Seguridad**](docs/seguridad.md)

</div>

<br/>

> [!CAUTION]
> **Proyecto experimental.** Las aeronaves eléctricas y sus baterías pueden causar lesiones graves, incendios o la muerte. Nada de este repositorio está certificado para vuelo tripulado. Lee [seguridad.md](docs/seguridad.md) antes de tocar hardware.

<br/>

## ✦ La nave

<table>
<tr>
<td width="50%"><img src="docs/assets/ophanimix-plano.webp" alt="Plano técnico de Ophanimix" /></td>
<td width="50%"><img src="docs/assets/ophanimix-cabina.webp" alt="Vista desde la cabina de Ophanimix" /></td>
</tr>
<tr>
<td align="center"><sub>Lámina técnica · vistas ortográficas (concepto)</sub></td>
<td align="center"><sub>Vista del piloto · pantalla de cabina (concepto)</sub></td>
</tr>
</table>

| | Objetivo de diseño |
|---|---|
| **Configuración** | Octocóptero coaxial X8 · 4 brazos plegables · 8 motores sin escobillas |
| **Dimensiones** | 2,6 × 2,6 × 1,1 m |
| **Ocupantes** | 1 piloto |
| **Estructura** | Chasis tubular de aluminio 6061-T6 + brazos de fibra de carbono |
| **Energía** | 100 % eléctrica · baterías Li-ion extraíbles · ~400 V |
| **Seguridad** | Tolerancia a falla de motor · triple IMU · paracaídas balístico · aterrizaje asistido por lidar |
| **Control de vuelo** | ArduPilot (GPLv3) |

> [!NOTE]
> El render, el plano y la vista de cabina son **imágenes conceptuales generadas con IA** para definir la dirección de diseño. La nave todavía no existe físicamente; el proyecto está en la [Fase 0 · simulación](docs/hoja-de-ruta.md). Las únicas capturas reales de este README son las de la cabina conectada al SITL.

<br/>

## ✦ Cabina en vivo

La cabina ya funciona contra el simulador oficial de ArduPilot: horizonte artificial, cinta de rumbo, mapa, batería, GPS, lidar, **RPM, temperatura y corriente de los 8 motores**, estado de vuelo y mensajes del autopiloto en tiempo real.

<div align="center">
<img src="docs/assets/cabina-v0.2-falla-motor.webp" alt="Cabina detectando la falla del motor 3" width="100%" />
<sub>Captura real: el motor 3 deja de empujar a 20 m de altura. La cabina lo detecta y lo marca en rojo, mientras ArduPilot mantiene la nave nivelada con los 7 motores restantes. Las teselas del mapa se cargan desde OpenFreeMap cuando hay internet.</sub>
</div>

### Falla de motor: cómo se detecta

Cada motor se evalúa por su **eficiencia**: RPM medidas (telemetría del ESC) divididas por el % de salida que le comanda la controladora. Si un motor recibe comando pero gira muy por debajo de la mediana de los demás durante más de 1,5 s, se marca en falla. Así las correcciones de actitud, que bajan un brazo completo por un momento, no generan falsas alarmas.

### Failsafes probados automáticamente

`sim/pruebas-failsafes.py` vuela la nave simulada y provoca cada emergencia a propósito. Último resultado: **5/5** ([informe](docs/pruebas/failsafes.md)).

| Situación | Reacción esperada | Resultado |
|---|---|:-:|
| Falla total de un motor | Sigue estable (inclinación máx. 5,5°, sin perder altura) | ✅ |
| Salida de la geocerca | RTL | ✅ |
| Pérdida de la radio | RTL | ✅ |
| Batería baja | RTL | ✅ |
| Batería crítica | LAND hasta desarmar | ✅ |

<br/>

## ✦ Demo en el navegador

**▶ Pruébala ahora: https://ophanimix.pages.dev**

La cabina incluye un **modo demo** que reproduce un vuelo real del simulador, sin ArduPilot ni Docker: despegue, cuadrado de 40 m, falla total del motor 3 en pleno desplazamiento, y aterrizaje. Puedes pausar, avanzar y cambiar la velocidad.

```bash
cd cockpit && npm install
npm run dev -- --open "/?demo"     # demo en modo desarrollo
npm run build:demo                 # sitio estático en cockpit/dist
```

El vuelo (`cockpit/public/demo/vuelo.json`) se grabó con `sim/vuelo-grabacion.py` y `cockpit/server/grabar.ts`. Para regrabarlo: levanta el SITL y el puente, corre `npm run grabar` y luego el script de vuelo. La telemetría de ESC del simulador es ruidosa, por eso las RPM se graban con promedio móvil.

## ✦ Arquitectura

```mermaid
flowchart LR
  SITL["ArduPilot SITL<br/><i>o controladora real</i>"] -- "MAVLink<br/>tcp:5760 · udp:14550" --> P["Puente MAVLink<br/><code>cockpit/server</code>"]
  P -- "WebSocket JSON · 10 Hz" --> C["Cabina web<br/><code>cockpit/src</code>"]
  F["Parámetros + Lua<br/><code>firmware/</code>"] --> SITL
```

El control de vuelo **no se reescribe**: se configura. Todo lo propio vive en capas que pueden fallar sin tumbar la nave. Más detalles en [arquitectura.md](docs/arquitectura.md).

<br/>

## ✦ Inicio rápido

### Opción A · Docker (un solo comando)

```bash
git clone https://github.com/gbrss/ophanimix && cd ophanimix
docker compose up --build
```

Abre **http://localhost:5173**. La primera compilación de ArduPilot toma entre 10 y 20 minutos; las siguientes son instantáneas.

### Opción B · Local

```bash
# 1. Compila ArduPilot una vez
git clone --recurse-submodules https://github.com/ArduPilot/ardupilot ~/ardupilot
cd ~/ardupilot && Tools/environment_install/install-prereqs-ubuntu.sh -y
./waf configure --board sitl && ./waf copter

# 2. Levanta el simulador X8 de Ophanimix
cd ~/ophanimix && ./sim/sitl-local.sh

# 3. En otra terminal, la cabina
cd cockpit && npm install && npm run dev
```

### Vuela en el simulador

Con el SITL corriendo, conecta [MAVProxy](https://ardupilot.org/mavproxy/), [QGroundControl](https://qgroundcontrol.com) o Mission Planner a `tcp:127.0.0.1:5762` y prueba:

```
mode guided
arm throttle
takeoff 20
```

La cabina reacciona en tiempo real. También hay scripts listos (requieren `pip install pymavlink`):

```bash
python3 sim/vuelo-demo.py --falla 3       # despega, apaga el motor 3 en el aire y aterriza
python3 sim/falla-motor.py 5              # inyecta una falla en cualquier momento
python3 sim/falla-motor.py restaurar
python3 sim/pruebas-failsafes.py          # batería completa de failsafes + informe
```

<br/>

## ✦ Estructura

```
ophanimix/
├── cockpit/                 Cabina de vuelo
│   ├── server/              Puente MAVLink → WebSocket (Node + node-mavlink)
│   └── src/                 Interfaz: horizonte, mapa, tiras de estado
├── firmware/
│   ├── params/              Parámetros ArduCopter (X8, failsafes, geocerca)
│   └── scripts/             Scripts Lua a bordo
├── sim/                     SITL en Docker y en local + scripts de vuelo y pruebas
├── cad/                     Modelos FreeCAD
└── docs/                    Arquitectura, hoja de ruta, componentes y seguridad
```

<br/>

## ✦ Hoja de ruta

| Fase | | Estado |
|:-:|---|:-:|
| **0** | Simulación: SITL X8, cabina, telemetría por motor, failsafes probados | 🟡 Casi lista |
| **1** | Dron a escala 1:3 · vuelos amarrados · AutoTune | ⚪ |
| **2** | Escala 1:2 con lastre · BMS · paracaídas a escala | ⚪ |
| **3** | Tamaño real sin tripulación · cientos de horas | ⚪ |
| **4** | Vuelo tripulado, con autorización de la DGAC | ⚪ |

Detalle y criterios de salida de cada fase en [hoja-de-ruta.md](docs/hoja-de-ruta.md).

<br/>

## ✦ Hecho con open source

[ArduPilot](https://ardupilot.org) · [MAVLink](https://mavlink.io) · [node-mavlink](https://github.com/padcom/node-mavlink) · [MapLibre](https://maplibre.org) · [OpenFreeMap](https://openfreemap.org) · [AM32](https://am32.ca) · [ExpressLRS](https://www.expresslrs.org) · [FreeCAD](https://www.freecad.org) · [Vite](https://vite.dev)

<br/>

## ✦ Licencia

[GPLv3](LICENSE), en línea con ArduPilot. Todo lo que se derive de este proyecto también queda abierto.

<br/>

<div align="center">
<img src="cockpit/public/logo.svg" width="48" alt="" />
<br/>
<sub><b>OPHANIMIX</b> · hecho en Chile 🇨🇱</sub>
</div>
