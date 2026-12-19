# ─────────────────────────────────────────────────────────────────────────────
#  OPHANIMIX · ArduCopter SITL (simulador) configurado como X8 coaxial
#  Compila ArduPilot desde el código fuente oficial. La primera vez tarda
#  ~10–20 min según tu máquina; después queda en caché.
# ─────────────────────────────────────────────────────────────────────────────
FROM ubuntu:24.04 AS compilacion

ARG ARDUPILOT_REF=ArduCopter-stable
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
      git ca-certificates python3 python3-pip g++ make \
    && rm -rf /var/lib/apt/lists/*
RUN pip3 install --break-system-packages empy==3.3.4 pexpect future

RUN git clone --depth 1 --branch ${ARDUPILOT_REF} \
      --recurse-submodules --shallow-submodules \
      https://github.com/ArduPilot/ardupilot /ardupilot
WORKDIR /ardupilot
RUN ./waf configure --board sitl && ./waf copter

# ── Imagen final liviana: solo el binario y los parámetros por defecto ──
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=compilacion /ardupilot/build/sitl/bin/arducopter /usr/local/bin/arducopter
COPY --from=compilacion /ardupilot/Tools/autotest/default_params/copter.parm \
                        /ardupilot/Tools/autotest/default_params/copter-octaquad.parm \
                        /sitl/defaults/
COPY sim/entrypoint.sh /usr/local/bin/ophanimix-sitl
RUN chmod +x /usr/local/bin/ophanimix-sitl

WORKDIR /sitl
EXPOSE 5760 5762 5763
ENTRYPOINT ["ophanimix-sitl"]
