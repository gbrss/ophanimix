#!/usr/bin/env bash
# OPHANIMIX · Arranque del SITL dentro del contenedor.
# Los parámetros y scripts del repo se montan en /ophanimix (ver docker-compose.yml).
set -euo pipefail

# Casa por defecto: Valparaíso (lat,lon,alt msnm,rumbo)
HOME_LOC="${HOME_LOC:--33.0472,-71.6127,10,125}"
VELOCIDAD="${VELOCIDAD:-1}"

mkdir -p /sitl/scripts
cp /ophanimix/firmware/scripts/*.lua /sitl/scripts/ 2>/dev/null || true

DEFAULTS="/sitl/defaults/copter.parm"
DEFAULTS+=",/sitl/defaults/copter-octaquad.parm"
DEFAULTS+=",/ophanimix/firmware/params/ophanimix-x8.parm"
DEFAULTS+=",/ophanimix/firmware/params/ophanimix-sitl.parm"

echo "✦ Ophanimix SITL · casa=${HOME_LOC} · MAVLink en tcp:5760"
exec arducopter \
  --model octa-quad \
  --home "${HOME_LOC}" \
  --speedup "${VELOCIDAD}" \
  --defaults "${DEFAULTS}" \
  -I0
