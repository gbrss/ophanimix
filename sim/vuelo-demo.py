#!/usr/bin/env python3
"""
OPHANIMIX · Vuelo de demostración en el SITL.

Despega en GUIDED, se mantiene en el aire y, opcionalmente, apaga un motor
a mitad del vuelo para comprobar que el X8 sigue estable. Al final aterriza.

SOLO PARA SIMULACIÓN. Requiere: pip install pymavlink

  python3 sim/vuelo-demo.py                 # despegue, vuelo estacionario y aterrizaje
  python3 sim/vuelo-demo.py --falla 3       # igual, pero el motor 3 falla en el aire
  python3 sim/vuelo-demo.py --altura 15 --duracion 40
"""
import argparse
import math
import sys
import time

from pymavlink import mavutil


def parametro(m, nombre, valor):
    m.mav.param_set_send(
        m.target_system, m.target_component, nombre.encode(), float(valor),
        mavutil.mavlink.MAV_PARAM_TYPE_REAL32,
    )
    time.sleep(0.3)


def armado(m, timeout=2.0):
    fin = time.time() + timeout
    while time.time() < fin:
        hb = m.recv_match(type="HEARTBEAT", blocking=True, timeout=0.5)
        if hb and hb.get_srcSystem() == m.target_system and hb.get_srcComponent() == 1:
            return bool(hb.base_mode & mavutil.mavlink.MAV_MODE_FLAG_SAFETY_ARMED)
    return False


def armar(m, intentos=90):
    """GUIDED necesita posición: se reintenta modo + armado hasta que el EKF esté listo."""
    for _ in range(intentos):
        m.set_mode(m.mode_mapping()["GUIDED"])
        time.sleep(0.3)
        m.arducopter_arm()
        if armado(m):
            return True
        time.sleep(1)
    return False


def esperar_altura(m, objetivo, tolerancia=1.0, timeout=60):
    inicio = time.time()
    while time.time() - inicio < timeout:
        msg = m.recv_match(type="GLOBAL_POSITION_INT", blocking=True, timeout=2)
        if msg and abs(msg.relative_alt / 1000 - objetivo) < tolerancia:
            return True
    return False


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--conexion", default="tcp:127.0.0.1:5762", help="puerto MAVLink libre del SITL")
    ap.add_argument("--altura", type=float, default=20, help="metros")
    ap.add_argument("--duracion", type=float, default=30, help="segundos en el aire")
    ap.add_argument("--falla", type=int, choices=range(1, 9), metavar="1-8", help="motor que falla a mitad del vuelo")
    args = ap.parse_args()

    print(f"→ Conectando a {args.conexion}…")
    m = mavutil.mavlink_connection(args.conexion)
    m.wait_heartbeat(timeout=30)
    print(f"✓ Autopiloto (sysid {m.target_system})")
    # Este puerto no envía telemetría hasta que se le pide
    m.mav.request_data_stream_send(
        m.target_system, m.target_component, mavutil.mavlink.MAV_DATA_STREAM_ALL, 10, 1,
    )

    # Asegura que no quede un motor fallado de una prueba anterior
    parametro(m, "SIM_ENGINE_FAIL", 0)
    parametro(m, "SIM_ENGINE_MUL", 1)

    print("→ Esperando que la nave pueda armar (GPS/EKF)…")
    if not armar(m):
        sys.exit("✗ No se pudo armar (revisa los mensajes del autopiloto)")
    print("✓ Armado")

    m.mav.command_long_send(
        m.target_system, m.target_component, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF,
        0, 0, 0, 0, 0, 0, 0, args.altura,
    )
    ack = None
    fin = time.time() + 5
    while time.time() < fin:
        a = m.recv_match(type="COMMAND_ACK", blocking=True, timeout=1)
        if a and a.command == mavutil.mavlink.MAV_CMD_NAV_TAKEOFF:
            ack = a
            break
    if not ack or ack.result != mavutil.mavlink.MAV_RESULT_ACCEPTED:
        sys.exit(f"✗ El despegue fue rechazado ({ack})")
    print(f"→ Despegando a {args.altura:.0f} m")
    if not esperar_altura(m, args.altura):
        sys.exit("✗ No llegó a la altura esperada")
    print("✓ En el aire")

    mitad = args.duracion / 2
    time.sleep(mitad)

    if args.falla:
        print(f"⚠ Simulando falla total del motor {args.falla}")
        parametro(m, "SIM_ENGINE_MUL", 0)
        parametro(m, "SIM_ENGINE_FAIL", 1 << (args.falla - 1))

    # Vigila la actitud durante la segunda mitad
    peor = 0.0
    fin = time.time() + mitad
    while time.time() < fin:
        a = m.recv_match(type="ATTITUDE", blocking=True, timeout=1)
        if a:
            peor = max(peor, abs(math.degrees(a.roll)), abs(math.degrees(a.pitch)))
    print(f"  Inclinación máxima en la segunda mitad: {peor:.1f}°")

    print("→ Aterrizando")
    m.set_mode(m.mode_mapping()["LAND"])
    esperar_altura(m, 0, tolerancia=0.3, timeout=90)
    time.sleep(3)

    parametro(m, "SIM_ENGINE_FAIL", 0)
    parametro(m, "SIM_ENGINE_MUL", 1)
    print("✓ En tierra. Motores restaurados.")


if __name__ == "__main__":
    main()
