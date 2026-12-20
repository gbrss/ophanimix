# Hardware DIY · Qué construir tú y qué comprar

Guía para saber, subsistema por subsistema, qué se puede fabricar en casa, cuánto cuesta en riesgo y esfuerzo, y qué conviene comprar probado. Todas las cifras son **estimaciones de primer orden** para dimensionar el proyecto; el diseño real se afina en las fases con pruebas.

> [!WARNING]
> Nada de esto sustituye ingeniería, pruebas y la normativa de la DGAC. Un aparato tripulado casero puede matar al piloto y a terceros. Antes de volar a una persona hay que haber volado muchas horas sin tripulación, con la estructura probada a carga y con todos los failsafes verificados.

## 1. Presupuesto de masa y energía (objetivo de partida)

| Concepto | Masa aprox. |
|---|--:|
| Piloto (máx.) | 90 kg |
| Chasis, brazos, tren de aterrizaje, asiento | 30 kg |
| 8 motores | 25 kg |
| 8 hélices | 5 kg |
| 8 ESC | 8 kg |
| Cableado, aviónica, paracaídas, contactores | 22 kg |
| Baterías | 120 kg |
| **Total (MTOW)** | **~300 kg** |

- Empuje necesario en vuelo estacionario: unos 2.950 N.
- Potencia eléctrica en estacionario: del orden de **70–75 kW** (con ~6 m² de disco efectivo, eficiencia de hélice ~0,65 y motor + ESC ~0,85). Picos de **~100 kW** al maniobrar.
- Con ~20 kWh de pack (16 kWh utilizables) salen **10–15 minutos** de vuelo.
- Por eso la masa de las baterías manda en el diseño: cada kilo que sobra en otra parte se convierte en autonomía.

## 2. Resumen: qué hacer tú y qué comprar

| Subsistema | ¿DIY? | Recomendación |
|---|:-:|---|
| Software, cabina, configuración ArduPilot | Sí | Ya es tuyo |
| Estructura (tubo de aluminio, uniones, soldadura) | Sí | Con cálculo y prueba de carga |
| Brazos de carbono | A medias | Comprar tubo bobinado; diseñar uniones tú |
| Pack de baterías (armado) | Sí, con mucho cuidado | Celdas nuevas de marca + BMS probado |
| Fabricación de celdas | No | Imposible en casa |
| Motores | Escala pequeña sí; tripulado no (todavía) | Aprende bobinando uno de 1:3; compra los grandes |
| ESC | Escala pequeña sí (VESC/AM32); grandes no | Comprar con telemetría y mucho historial |
| Hélices | No | Comprar fibra de carbono balanceada |
| Controladora de vuelo | No | Cube Orange+ / Pixhawk 6X (hardware abierto) |
| Computador de compañía y pantalla | Sí | Raspberry Pi 5 + pantalla |
| Paracaídas balístico | No | Comprar; no se improvisa |
| Contactores, fusibles de CC, conectores HV | No | Comprar de grado automotriz |

## 3. Cerebro: controladora y sensores

**Arduino no sirve** para esto: ArduPilot corre en microcontroladores STM32 (F4/F7/H7) con IMU, barómetro y varios buses incluidos. Las opciones reales:

- **Cube Orange+ o Pixhawk 6X** (recomendado): triple IMU con aislamiento, diseño abierto, probadas en miles de aeronaves.
- **Matek H743 y similares**: baratas, buenas para escala 1:3 y 1:2.
- **Placa propia**: los esquemáticos de la serie Pixhawk son abiertos y se puede fabricar una. Es un proyecto aparte y no suma seguridad frente a una Cube.

Para la nave real:

- **Redundancia**: 2 controladoras no se pueden "votar" en ArduPilot como en un avión comercial, pero sí puedes tener 3 IMU, 2 GPS (idealmente RTK), 2 barómetros y 2 brújulas con elección automática.
- **Altura**: lidar de mayor alcance (tipo Lightware, ~100 m) y, más adelante, un altímetro radar.
- **Energía de aviónica separada**: una batería pequeña independiente (por ejemplo LiFePO4) con dos módulos de potencia en paralelo con diodos. Si el pack principal cae, el piloto automático sigue vivo.
- **Bus de motores**: DShot con telemetría para escala pequeña; **DroneCAN** para ESC grandes (da corriente, temperatura y fallos por motor).

## 4. Propulsión

### 4.1 Motores

Cada motor del X8 a escala real: ~9 kW en estacionario, ~14 kW de pico, algo así como 3–3,5 kg. Debe vivir con ventilación y soportar temperatura sin desmagnetizarse.

**Qué se necesita para bobinar uno (outrunner):**

- Estátor de laminación de acero eléctrico (0,2–0,35 mm), cortado con láser o por chorro de agua.
- Imanes de neodimio de alta temperatura (grados SH/UH), pegados con adhesivo estructural y retenidos.
- Alambre esmaltado de clase de temperatura ≥ 180 °C, con aislación entre capas.
- Campana de aluminio mecanizada, rodamientos de precisión y eje.
- Balanceo dinámico y banco de pruebas para medir empuje, corriente y temperatura.

**Dificultades reales:** la refrigeración, el balanceo, la desmagnetización por calor y que un cortocircuito entre espiras no se ve hasta que falla.

**Camino sugerido:**

1. Bobina uno de clase 4114–5010 para el prototipo 1:3 (es el tamaño ideal para aprender, y barato si sale mal).
2. Mide su curva y compárala con un motor comercial.
3. Para el prototipo grande compra motores probados y reserva el DIY para cuando tengas datos que lo respalden.

### 4.2 ESC (variadores)

- **Escala 1:3**: ESC de 40 A con firmware **AM32** (código abierto), listos para comprar.
- **Mediana potencia**: el proyecto **VESC** es hardware y software abiertos y permite armar variadores robustos de decenas de kW.
- **Escala real**: a ~100–400 V y 25–50 A por motor se necesitan transistores de potencia (SiC o MOSFET de alto voltaje), drivers de compuerta, protección y disipación. Es posible, pero cada variador es un punto único de falla. Compra con DroneCAN y telemetría.

### 4.3 Hélices

Diámetro del orden de 1,0 m, fibra de carbono, perfil optimizado para empuje estático. Fabricarlas bien exige moldes, curado y balanceo; una pala que se desprende es catastrófica. Compra hélices de fibra de carbono de dron agrícola o de gran tamaño, balancéalas y revísalas antes de cada vuelo.

## 5. Baterías

### 5.1 Celdas

Para ~20 kWh y ~400 V nominales (111 celdas en serie):

| Opción | Energía por celda | Celdas | Comentario |
|---|--:|--:|---|
| 18650 de alta descarga (Molicel P28A) | ~10 Wh | ~2.000 (111s18p) | Más celdas, más soldaduras |
| 21700 de alta descarga (Molicel P42A) | ~15 Wh | ~1.330 (111s12p) | Menos uniones, más margen de corriente |

- Con 12–18 celdas en paralelo, la corriente por celda queda muy por debajo de su máximo incluso en el pico de ~250 A.
- Masa de celdas ≈ 90 kg; con soporte, barras, protección y carcasa, ~120 kg.
- Las celdas **deben ser nuevas, de marca y con hoja de datos**. Las celdas recicladas o de origen dudoso no son aceptables en un pack tripulado.

### 5.2 Diseño del pack (lo que lo hace seguro)

- **Módulos**: no un pack monolítico. Módulos de ~50 V o menos, cada uno con su fusible y su sensor de temperatura, que se conectan en serie con contactores.
- **Fusible por celda** (por ejemplo con hilo de bonding) y barras de níquel puro de espesor suficiente. Nunca níquel chapado sobre acero para altas corrientes.
- **Barreras térmicas** entre celdas o grupos (cerámica, mica o aerogel) para frenar la propagación si una celda entra en fuga térmica.
- **Ventilación dirigida**: los gases de una celda fallada deben salir del pack y alejarse del piloto.
- **BMS**: para 111 celdas en serie necesitas un BMS modular con balanceo y lectura de cada grupo. Hay opciones abiertas (foxBMS) y comerciales; no uses un BMS de patineta.
- **Control de CC**: contactores, circuito de precarga, fusible principal de CC y desconexión de emergencia accesible desde la cabina.
- **Pruebas de recepción**: mide la capacidad y la resistencia interna de cada celda y agrupa por similitud. Deja las celdas en reposo semanas y descarta las que se descargan solas más de lo normal.
- **Soldadura**: una soldadora de puntos de capacitor sirve para escala pequeña; para el pack grande es mejor soldadura láser, que se contrata como servicio, o ultrasónica.

### 5.3 Voltaje: elegir con cabeza

| Voltaje | Ventaja | Problema |
|---|---|---|
| ~400 V | Cables y conectores livianos | Mortal. Exige aislación, desconexión rápida y procedimientos |
| ~100 V | Más seguro de manejar | ~700 A en el bus: cables y conectores pesados |

En 1:3 y 1:2 usa voltajes bajos (6S–14S). Decide el voltaje del prototipo grande con datos de peso reales, y trata todo lo que pase de ~60 V CC como peligro de muerte.

### 5.4 Carga

- Nunca en la nave ni bajo techo habitado: en una zona abierta, con piso ignífugo y alguien presente.
- Un pack de 20 kWh se carga con un cargador de VE o con cargadores modulares; calcula cargar a ≤ 0,5C.
- Extintor de clase D o arena seca para litio, y un plan escrito para un incendio.

## 6. Estructura

- **Chasis**: tubo de aluminio 6061-T6 soldado con TIG por alguien con experiencia (o atornillado con herrajes). Diseña en FreeCAD y verifica con análisis de elementos finitos (CalculiX).
- **Brazos**: tubos de carbono bobinados; las uniones y los pliegues son los puntos críticos.
- **Prueba de carga estática** antes de cualquier vuelo con piloto: sostener al menos **2,5 veces** la carga de diseño con sacos de arena, sin deformación permanente.
- **Asiento y arnés** de 5 puntos, estructura de absorción de impacto bajo el asiento y protección ante vuelco.
- **Paracaídas balístico**: se compra y se instala con su manual. Define la altura mínima de apertura y diseña para que el cohete no apunte a la cabeza del piloto.

## 7. Cableado y distribución

- Calibres orientativos: ~25–40 A por motor (AWG 10–12) y un bus principal de ~35 mm² para ~250 A.
- Conectores de potencia de calidad (no XT90 en el pack grande), con retención positiva.
- Protección: fusible por rama, contactores controlados desde la aviónica y desconexión de emergencia.
- Cada falla eléctrica es una falla de vuelo: documenta cada cable, crimpado y conector, y prueba con corriente antes de volar.

## 8. Qué construir primero (en este orden)

1. **Banco de pruebas de un motor** con celda de carga y registro de corriente, voltaje, empuje y temperatura.
2. **Un motor bobinado por ti** de clase 4114–5010 y comparación con uno comercial.
3. **Pack 6S con 18650** (6s4p, por ejemplo) con BMS, fusibles y caja ventilada. Es la práctica perfecta de soldadura, pruebas y seguridad.
4. **Prototipo 1:3** con componentes comerciales ([componentes.md](componentes.md)) para validar el X8 y los failsafes en el mundo real.
5. **Escala 1:2** con lastre y pack de mayor voltaje.
6. **Nave real sin tripulación**, con el pack grande probado primero en banco, sin la nave.
7. Solo después, vuelo tripulado, con los permisos que corresponda.

## 9. Costos (orden de magnitud)

Solo para dimensionar; los precios varían mucho y deben cotizarse.

| Ítem | Orden de magnitud |
|---|--:|
| Celdas (~1.300 × 21700 de marca) | varios miles de USD |
| BMS, contactores, fusibles, conectores HV | miles de USD |
| 8 motores comprados | miles a decenas de miles de USD |
| 8 ESC | miles de USD |
| Hélices, paracaídas balístico | miles de USD |
| Estructura y materiales | miles de USD |
| **Total de la nave tripulada** | **del orden de decenas de miles de USD** |

Por eso la ruta por escalas es también la ruta económica: el 90 % de lo que aprendes sale de prototipos que cuestan una fracción.
