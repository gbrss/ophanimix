# Componentes · Prototipo a escala 1:3

Objetivo: X8 coaxial de ~90 cm de largo, **5–8 kg** en total con lastre y relación empuje/peso de **2:1** como mínimo. Los modelos son referencias: cualquier equivalente compatible con ArduPilot sirve.

## Cerebro y sensores

| Componente | Referencia | Cant. | Notas |
|---|---|:-:|---|
| Controladora de vuelo | Cube Orange+ (o Pixhawk 6C) | 1 | Triple IMU con aislamiento de vibraciones |
| GPS + brújula | u-blox M10 (Holybro / Matek) | 1 | Montado en mástil, lejos de los cables de potencia |
| Lidar hacia abajo | Benewake TFmini-S | 1 | Aterrizaje automático y altura sobre el terreno |
| Módulo de energía | Holybro PM02D | 1 | Voltaje y corriente digitales |

## Propulsión

| Componente | Referencia | Cant. | Notas |
|---|---|:-:|---|
| Motor | Clase 4114–5010, 300–400 KV, 6S | 8 | 4 CW + 4 CCW |
| Hélice | 15–16" plegable o rígida | 8 | Pares superior/inferior contrarrotantes |
| ESC | 40 A con firmware **AM32** | 8 | DShot + telemetría por motor |
| Batería | LiPo 6S 8–10 Ah | 2 | En paralelo, para redundancia |

## Estructura

| Componente | Referencia | Cant. | Notas |
|---|---|:-:|---|
| Tubo de aluminio | 6061-T6, Ø20 mm | ~6 m | Chasis tubular con la geometría de Ophanimix |
| Brazos | Tubo de carbono Ø25–30 mm | 4 | Plegables para transporte |
| Uniones | Impresas en 3D (PETG/CF) o de aluminio | — | Diseñadas en FreeCAD, en `cad/` |
| Tren de aterrizaje | Patines de aluminio | 1 | |

## Control y cabina

| Componente | Referencia | Cant. | Notas |
|---|---|:-:|---|
| Radio | RadioMaster (TX16S / Boxer) | 1 | Firmware EdgeTX |
| Receptor | ExpressLRS 2.4 GHz | 1 | Con telemetría MAVLink |
| Computador de compañía | Raspberry Pi 5 (4–8 GB) | 1 | mavlink-router + cabina |
| Pantalla | 7" HDMI táctil | 1 | Para la cabina a bordo (opcional a escala) |

## Banco de pruebas y seguridad

| Componente | Cant. | Notas |
|---|:-:|---|
| Cargador de balance 6S (≥ 200 W) | 1 | |
| Bolsas LiPo ignífugas | 2 | |
| Smoke stopper | 1 | Para la primera conexión |
| Interruptor de armado | 1 | |
| Cuerda y anclajes para vuelo amarrado | 1 | |
| Extintor clase D o arena seca | 1 | Para incendios de litio |
