# Informe de pruebas de failsafes

Generado por `sim/pruebas-failsafes.py` el 2026-12-19 18:28 contra ArduCopter SITL (X8 coaxial).

**Resultado: 5/5 pruebas aprobadas.**

| Prueba | Resultado | Detalle |
|---|:-:|---|
| Falla de motor | ✅ | Motor 3 sin empuje 15 s: inclinación máx. 5.5°, pérdida de altura 0.0 m |
| Geocerca | ✅ | Cerca reducida a 30 m con la nave a ~45 m de casa → modo RTL |
| Pérdida de radio | ✅ | Receptor sin señal → modo RTL |
| Batería baja | ✅ | Voltaje bajo el umbral bajo → modo RTL |
| Batería crítica | ✅ | Voltaje bajo el umbral crítico → modo LAND, aterrizó y desarmó |

Criterios: con un motor fallado la inclinación debe quedar bajo 15° y la pérdida de altura bajo 3 m; cada failsafe debe cambiar al modo configurado en `firmware/params/ophanimix-x8.parm`.
