# Seguridad

> **Ophanimix es un proyecto experimental.** Las aeronaves eléctricas y sus baterías pueden causar lesiones graves, incendios o la muerte. Nada en este repositorio está certificado para vuelo tripulado.

## Reglas del taller

- **Configura siempre sin hélices.** Las hélices se montan solo para volar, nunca para calibrar o probar en el banco.
- **Baterías LiPo:** cárgalas en una bolsa ignífuga, sobre una superficie que no se queme, y nunca las dejes cargando sin supervisión. Si una se hincha, retírala de servicio.
- **Primera conexión con *smoke stopper*.** Así un cortocircuito no destruye la electrónica ni provoca un incendio.
- **Interruptor de armado físico** y una persona encargada de la seguridad en cada prueba.
- **Vuelos amarrados** hasta que el comportamiento sea predecible.
- **Nunca vueles sobre personas**, cerca de aeródromos ni sin la autorización que corresponda.

## Reglas del software

- **No desactives `ARMING_CHECK`.** Si un chequeo falla, es por algo.
- **Los failsafes se prueban a propósito** en simulación y a escala: batería baja, pérdida de radio y geocerca.
- **La cabina es de solo lectura.** Cualquier función que envíe comandos de vuelo requiere revisión explícita y pruebas en SITL antes de unirse a la rama principal.
- **Los parámetros de `ophanimix-sitl.parm` nunca se cargan en hardware real.**

## Marco legal (Chile)

La operación de aeronaves no tripuladas y experimentales en Chile está regulada por la **DGAC**. Antes de cada fase con hardware que vuele, revisa la normativa vigente y consulta a la DGAC cómo se clasifica tu aeronave y qué requisitos aplican.
