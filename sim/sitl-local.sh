#!/usr/bin/env bash
# OPHANIMIX · SITL sin Docker, usando un ArduPilot ya compilado en tu máquina.
#
#   ARDUPILOT_DIR=~/ardupilot ./sim/sitl-local.sh
#
# Para compilar ArduPilot la primera vez:
#   git clone --recurse-submodules https://github.com/ArduPilot/ardupilot ~/ardupilot
#   cd ~/ardupilot && Tools/environment_install/install-prereqs-ubuntu.sh -y
#   ./waf configure --board sitl && ./waf copter
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ARDUPILOT_DIR="${ARDUPILOT_DIR:-$HOME/ardupilot}"
BIN="$ARDUPILOT_DIR/build/sitl/bin/arducopter"
HOME_LOC="${HOME_LOC:--33.0472,-71.6127,10,125}"
VELOCIDAD="${VELOCIDAD:-1}"
TRABAJO="$RAIZ/sim/.sitl"

if [[ ! -x "$BIN" ]]; then
  echo "✗ No encontré $BIN"
  echo "  Compila ArduPilot (ver instrucciones arriba) o define ARDUPILOT_DIR."
  exit 1
fi

mkdir -p "$TRABAJO/scripts"
cp "$RAIZ"/firmware/scripts/*.lua "$TRABAJO/scripts/"
cd "$TRABAJO"

DP="$ARDUPILOT_DIR/Tools/autotest/default_params"
DEFAULTS="$DP/copter.parm,$DP/copter-octaquad.parm"
DEFAULTS+=",$RAIZ/firmware/params/ophanimix-x8.parm"
DEFAULTS+=",$RAIZ/firmware/params/ophanimix-sitl.parm"

echo "✦ Ophanimix SITL · casa=${HOME_LOC} · MAVLink en tcp:5760"
exec "$BIN" --model octa-quad --home "$HOME_LOC" --speedup "$VELOCIDAD" \
  --defaults "$DEFAULTS" -I0 "$@"
