#!/usr/bin/env python3
"""
OPHANIMIX · Batería de pruebas de failsafes en el SITL.

Vuela la nave simulada y dispara a propósito cada situación de emergencia,
verificando que ArduPilot reaccione como dicen los parámetros del proyecto:

  1. Falla total de un motor      → la nave sigue estable (inclinación y altura)
  2. Salida de la geocerca         → RTL
  3. Pérdida de la radio (RC)      → RTL
  4. Batería baja                  → RTL
  5. Batería crítica               → LAND hasta tocar tierra

Al final escribe un informe en docs/pruebas/failsafes.md.

SOLO PARA SIMULACIÓN. Requiere: pip install pymavlink

  python3 sim/pruebas-failsafes.py
"""
import argparse
import datetime as dt
import math
import pathlib
import sys
import time

from pymavlink import mavutil

RAIZ = pathlib.Path(__file__).resolve().parent.parent
INFORME = RAIZ / "docs" / "pruebas" / "failsafes.md"

ALTURA = 15.0
MOTOR_FALLA = 3
MAX_INCLINACION_FALLA = 15.0  # grados
MAX_PERDIDA_ALTURA = 3.0      # metros


class Nave:
    def __init__(self, conexion):
        self.m = mavutil.mavlink_connection(conexion)
        self.m.wait_heartbeat(timeout=30)
        self.m.mav.request_data_stream_send(
            self.m.target_system, self.m.target_component,
            mavutil.mavlink.MAV_DATA_STREAM_ALL, 10, 1,
        )
        self.modo = None
        self.armada = False
        self.altura = 0.0
        self.mensajes = []

    # ── Lectura ──
    def leer(self, segundos=0.2):
        fin = time.time() + segundos
        while time.time() < fin:
            msg = self.m.recv_match(blocking=True, timeout=0.1)
            if not msg:
                continue
            t = msg.get_type()
            if t == "HEARTBEAT" and msg.get_srcSystem() == self.m.target_system and msg.get_srcComponent() == 1:
                self.armada = bool(msg.base_mode & mavutil.mavlink.MAV_MODE_FLAG_SAFETY_ARMED)
                self.modo = mavutil.mode_string_v10(msg)
            elif t == "GLOBAL_POSITION_INT":
                self.altura = msg.relative_alt / 1000
            elif t == "STATUSTEXT":
                self.mensajes.append(msg.text)
            yield msg

    def esperar(self, condicion, timeout):
        fin = time.time() + timeout
        while time.time() < fin:
            for _ in self.leer(0.2):
                pass
            if condicion():
                return True
        return False

    # ── Escritura ──
    def parametro(self, nombre, valor):
        self.m.mav.param_set_send(
            self.m.target_system, self.m.target_component, nombre.encode(), float(valor),
            mavutil.mavlink.MAV_PARAM_TYPE_REAL32,
        )
        time.sleep(0.4)

    def poner_modo(self, nombre):
        self.m.set_mode(self.m.mode_mapping()[nombre])
        return self.esperar(lambda: self.modo == nombre, 5)

    def ir_a(self, norte_m, este_m):
        """Reposiciona relativo a casa (aprox. plana, suficiente para decenas de metros)."""
        lat0, lon0 = self.casa
        lat = lat0 + norte_m / 111_320
        lon = lon0 + este_m / (111_320 * math.cos(math.radians(lat0)))
        self.m.mav.command_int_send(
            self.m.target_system, self.m.target_component,
            mavutil.mavlink.MAV_FRAME_GLOBAL_RELATIVE_ALT_INT,
            mavutil.mavlink.MAV_CMD_DO_REPOSITION, 0, 0,
            8, 1, 0, 0, int(lat * 1e7), int(lon * 1e7), ALTURA,
        )

    # ── Maniobras ──
    def asegurar_en_vuelo(self):
        if self.armada and self.altura > ALTURA - 2:
            self.poner_modo("GUIDED")
            return True
        if self.armada:
            self.poner_modo("LAND")
            self.esperar(lambda: not self.armada, 90)
        for _ in range(90):
            self.poner_modo("GUIDED")
            self.m.arducopter_arm()
            if self.esperar(lambda: self.armada, 2):
                break
        else:
            return False
        pos = self.m.recv_match(type="GLOBAL_POSITION_INT", blocking=True, timeout=5)
        self.casa = (pos.lat / 1e7, pos.lon / 1e7)
        self.m.mav.command_long_send(
            self.m.target_system, self.m.target_component,
            mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, ALTURA,
        )
        return self.esperar(lambda: self.altura > ALTURA - 1, 60)


# ───────────────────────────────── Pruebas ──────────────────────────────────

def prueba_falla_motor(n: Nave):
    n.asegurar_en_vuelo()
    n.esperar(lambda: False, 3)
    altura_inicial = n.altura
    n.parametro("SIM_ENGINE_MUL", 0)
    n.parametro("SIM_ENGINE_FAIL", 1 << (MOTOR_FALLA - 1))
    peor, minima = 0.0, altura_inicial
    fin = time.time() + 15
    while time.time() < fin:
        for msg in n.leer(0.2):
            if msg.get_type() == "ATTITUDE":
                peor = max(peor, abs(math.degrees(msg.roll)), abs(math.degrees(msg.pitch)))
        minima = min(minima, n.altura)
    n.parametro("SIM_ENGINE_FAIL", 0)
    n.parametro("SIM_ENGINE_MUL", 1)
    perdida = altura_inicial - minima
    ok = peor < MAX_INCLINACION_FALLA and perdida < MAX_PERDIDA_ALTURA and n.armada
    return ok, f"Motor {MOTOR_FALLA} sin empuje 15 s: inclinación máx. {peor:.1f}°, pérdida de altura {perdida:.1f} m"


def prueba_geocerca(n: Nave):
    n.asegurar_en_vuelo()
    n.ir_a(45, 0)
    n.esperar(lambda: False, 12)
    n.parametro("FENCE_RADIUS", 30)  # la nave queda fuera de la cerca
    ok = n.esperar(lambda: n.modo == "RTL", 10)
    modo = n.modo
    n.parametro("FENCE_RADIUS", 80)
    n.esperar(lambda: False, 2)
    n.poner_modo("GUIDED")
    return ok, f"Cerca reducida a 30 m con la nave a ~45 m de casa → modo {modo}"


def prueba_radio(n: Nave):
    n.asegurar_en_vuelo()
    n.parametro("SIM_RC_FAIL", 1)  # sin pulsos del receptor
    ok = n.esperar(lambda: n.modo == "RTL", 10)
    modo = n.modo
    n.parametro("SIM_RC_FAIL", 0)
    n.esperar(lambda: False, 2)
    n.poner_modo("GUIDED")
    return ok, f"Receptor sin señal → modo {modo}"


def prueba_bateria(n: Nave):
    """Sube los umbrales sobre el voltaje actual para simular una batería agotándose."""
    n.asegurar_en_vuelo()
    n.parametro("BATT_LOW_TIMER", 2)
    n.parametro("BATT_LOW_VOLT", 26.0)
    ok_baja = n.esperar(lambda: n.modo == "RTL", 15)
    modo_baja = n.modo
    n.parametro("BATT_CRT_VOLT", 25.9)
    ok_critica = n.esperar(lambda: n.modo == "LAND", 15)
    modo_critica = n.modo
    en_tierra = n.esperar(lambda: not n.armada, 120)
    for nombre, valor in (("BATT_LOW_VOLT", 21.6), ("BATT_CRT_VOLT", 21.0), ("BATT_LOW_TIMER", 10)):
        n.parametro(nombre, valor)
    resultados = [
        (ok_baja, f"Voltaje bajo el umbral bajo → modo {modo_baja}"),
        (ok_critica and en_tierra, f"Voltaje bajo el umbral crítico → modo {modo_critica}, "
                                   f"{'aterrizó y desarmó' if en_tierra else 'NO aterrizó'}"),
    ]
    return resultados


# ─────────────────────────────────── Main ───────────────────────────────────

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--conexion", default="tcp:127.0.0.1:5763", help="puerto MAVLink libre del SITL")
    args = ap.parse_args()

    print(f"→ Conectando a {args.conexion}…")
    n = Nave(args.conexion)
    for nombre, valor in (("SIM_ENGINE_FAIL", 0), ("SIM_ENGINE_MUL", 1), ("SIM_RC_FAIL", 0)):
        n.parametro(nombre, valor)
    if not n.asegurar_en_vuelo():
        sys.exit("✗ No se pudo despegar")

    filas = []
    pruebas = [
        ("Falla de motor", prueba_falla_motor),
        ("Geocerca", prueba_geocerca),
        ("Pérdida de radio", prueba_radio),
    ]
    for nombre, fn in pruebas:
        print(f"→ {nombre}…")
        ok, detalle = fn(n)
        print(f"  {'✓' if ok else '✗'} {detalle}")
        filas.append((nombre, ok, detalle))

    print("→ Batería baja y crítica…")
    for (ok, detalle), nombre in zip(prueba_bateria(n), ("Batería baja", "Batería crítica")):
        print(f"  {'✓' if ok else '✗'} {detalle}")
        filas.append((nombre, ok, detalle))

    aprobadas = sum(ok for _, ok, _ in filas)
    INFORME.parent.mkdir(parents=True, exist_ok=True)
    fecha = dt.datetime.now().strftime("%Y-%m-%d %H:%M")
    lineas = [
        "# Informe de pruebas de failsafes",
        "",
        f"Generado por `sim/pruebas-failsafes.py` el {fecha} contra ArduCopter SITL (X8 coaxial).",
        "",
        f"**Resultado: {aprobadas}/{len(filas)} pruebas aprobadas.**",
        "",
        "| Prueba | Resultado | Detalle |",
        "|---|:-:|---|",
        *[f"| {nom} | {'✅' if ok else '❌'} | {det} |" for nom, ok, det in filas],
        "",
        "Criterios: con un motor fallado la inclinación debe quedar bajo "
        f"{MAX_INCLINACION_FALLA:.0f}° y la pérdida de altura bajo {MAX_PERDIDA_ALTURA:.0f} m; "
        "cada failsafe debe cambiar al modo configurado en `firmware/params/ophanimix-x8.parm`.",
        "",
    ]
    INFORME.write_text("\n".join(lineas), encoding="utf-8")
    print(f"\n{'✓' if aprobadas == len(filas) else '✗'} {aprobadas}/{len(filas)} aprobadas · informe en {INFORME.relative_to(RAIZ)}")
    sys.exit(0 if aprobadas == len(filas) else 1)


if __name__ == "__main__":
    main()
