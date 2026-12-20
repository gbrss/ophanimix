#!/usr/bin/env python3
"""
OPHANIMIX · Vuelo guionado para grabar la demo pública.

Despega a 20 m, recorre un cuadrado de 40 m, apaga un motor en pleno
desplazamiento, sigue el recorrido y aterriza. SOLO PARA SIMULACIÓN.

  python3 sim/vuelo-grabacion.py --falla 3
"""
import argparse
import math
import sys
import time

from pymavlink import mavutil

M_POR_GRADO = 111320.0


def parametro(m, nombre, valor):
    m.mav.param_set_send(
        m.target_system, m.target_component, nombre.encode(), float(valor),
        mavutil.mavlink.MAV_PARAM_TYPE_REAL32,
    )
    time.sleep(0.3)


def armado(m):
    hb = m.recv_match(type="HEARTBEAT", blocking=True, timeout=1)
    return bool(hb and hb.base_mode & mavutil.mavlink.MAV_MODE_FLAG_SAFETY_ARMED)


def armar(m, intentos=90):
    for _ in range(intentos):
        m.set_mode(m.mode_mapping()["GUIDED"])
        time.sleep(0.3)
        m.arducopter_arm()
        if armado(m):
            return True
        time.sleep(1)
    return False


def posicion(m):
    p = m.recv_match(type="GLOBAL_POSITION_INT", blocking=True, timeout=2)
    return (p.lat / 1e7, p.lon / 1e7, p.relative_alt / 1000) if p else None


def ir_a(m, lat, lon, alt, tolerancia=3.0, timeout=40):
    m.mav.set_position_target_global_int_send(
        0, m.target_system, m.target_component,
        mavutil.mavlink.MAV_FRAME_GLOBAL_RELATIVE_ALT_INT,
        0b110111111000, int(lat * 1e7), int(lon * 1e7), alt,
        0, 0, 0, 0, 0, 0, 0, 0,
    )
    fin = time.time() + timeout
    while time.time() < fin:
        p = posicion(m)
        if not p:
            continue
        dn = (p[0] - lat) * M_POR_GRADO
        de = (p[1] - lon) * M_POR_GRADO * math.cos(math.radians(lat))
        if math.hypot(dn, de) < tolerancia:
            return True
    return False


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--conexion", default="tcp:127.0.0.1:5762")
    ap.add_argument("--altura", type=float, default=20)
    ap.add_argument("--lado", type=float, default=40, help="metros")
    ap.add_argument("--falla", type=int, choices=range(1, 9), metavar="1-8", default=3)
    args = ap.parse_args()

    m = mavutil.mavlink_connection(args.conexion)
    m.wait_heartbeat(timeout=30)
    m.mav.request_data_stream_send(
        m.target_system, m.target_component, mavutil.mavlink.MAV_DATA_STREAM_ALL, 10, 1)
    parametro(m, "SIM_ENGINE_FAIL", 0)
    parametro(m, "SIM_ENGINE_MUL", 1)
    # Maniobras suaves: se ve mejor y es más parecido a un vuelo de pasajero
    parametro(m, "ANGLE_MAX", 1200)
    parametro(m, "WPNAV_SPEED", 350)
    parametro(m, "WPNAV_ACCEL", 120)
    parametro(m, "PILOT_SPEED_UP", 250)
    parametro(m, "WPNAV_SPEED_UP", 250)

    print("→ Armando…")
    if not armar(m):
        sys.exit("✗ No se pudo armar")
    time.sleep(2)
    m.mav.command_long_send(m.target_system, m.target_component,
                            mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, args.altura)
    print(f"→ Despegando a {args.altura:.0f} m")
    while True:
        p = posicion(m)
        if p and p[2] > args.altura - 1:
            break
    time.sleep(4)

    lat0, lon0, _ = posicion(m)
    dlat = args.lado / M_POR_GRADO
    dlon = args.lado / (M_POR_GRADO * math.cos(math.radians(lat0)))
    ruta = [(lat0 + dlat, lon0), (lat0 + dlat, lon0 + dlon), (lat0, lon0 + dlon), (lat0, lon0)]

    for i, (la, lo) in enumerate(ruta):
        print(f"→ Tramo {i + 1}/4")
        if i == 1:
            # a media pierna del segundo tramo falla el motor
            m.mav.set_position_target_global_int_send(
                0, m.target_system, m.target_component,
                mavutil.mavlink.MAV_FRAME_GLOBAL_RELATIVE_ALT_INT,
                0b110111111000, int(la * 1e7), int(lo * 1e7), args.altura,
                0, 0, 0, 0, 0, 0, 0, 0)
            time.sleep(4)
            print(f"⚠ Falla del motor {args.falla}")
            parametro(m, "SIM_ENGINE_MUL", 0)
            parametro(m, "SIM_ENGINE_FAIL", 1 << (args.falla - 1))
        ir_a(m, la, lo, args.altura)
        time.sleep(2)

    print("→ Aterrizando")
    m.set_mode(m.mode_mapping()["LAND"])
    fin = time.time() + 90
    while time.time() < fin:
        p = posicion(m)
        if p and p[2] < 0.3:
            break
    time.sleep(5)
    parametro(m, "SIM_ENGINE_FAIL", 0)
    parametro(m, "SIM_ENGINE_MUL", 1)
    print("✓ Listo")


if __name__ == "__main__":
    main()
