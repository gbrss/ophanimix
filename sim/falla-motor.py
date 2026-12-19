#!/usr/bin/env python3
"""
OPHANIMIX · Inyecta (o quita) la falla de un motor en el SITL, en cualquier momento.

SOLO PARA SIMULACIÓN. Requiere: pip install pymavlink

  python3 sim/falla-motor.py 3            # el motor 3 deja de empujar
  python3 sim/falla-motor.py 3 --empuje 0.5   # el motor 3 queda al 50 %
  python3 sim/falla-motor.py restaurar    # todos los motores normales
"""
import argparse
import time

from pymavlink import mavutil


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("motor", help="número de motor (1-8) o 'restaurar'")
    ap.add_argument("--empuje", type=float, default=0.0, help="fracción de empuje que conserva (0 = falla total)")
    ap.add_argument("--conexion", default="tcp:127.0.0.1:5763", help="puerto MAVLink libre del SITL")
    args = ap.parse_args()

    if args.motor == "restaurar":
        mascara, mul = 0, 1.0
    else:
        n = int(args.motor)
        if not 1 <= n <= 8:
            ap.error("el motor debe estar entre 1 y 8")
        mascara, mul = 1 << (n - 1), args.empuje

    m = mavutil.mavlink_connection(args.conexion)
    m.wait_heartbeat(timeout=30)
    for nombre, valor in (("SIM_ENGINE_MUL", mul), ("SIM_ENGINE_FAIL", mascara)):
        m.mav.param_set_send(
            m.target_system, m.target_component, nombre.encode(), float(valor),
            mavutil.mavlink.MAV_PARAM_TYPE_REAL32,
        )
        time.sleep(0.3)

    if mascara:
        print(f"⚠ Motor {args.motor} con {mul * 100:.0f} % de empuje")
    else:
        print("✓ Todos los motores restaurados")


if __name__ == "__main__":
    main()
