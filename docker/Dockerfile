# Linux GUI development and verification environment for Herdr Grid Toolkit.
# Optional: people install the Toolkit with install.sh / install.ps1, never through Docker.
# See docker/README.md.
FROM ubuntu:24.04

ARG TARGETARCH
ARG NODE_VERSION=22.20.0
ARG USER_UID=1000
ARG USER_GID=1000

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

# X11 virtual display, a small XFCE desktop, VNC/noVNC, Mesa Vulkan (lavapipe, no GPU needed),
# GUI input and screenshots, fonts (Korean included for the Toolkit's 한국어), and dev tools.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl tar xz-utils git bash less procps \
      xvfb x11vnc novnc websockify x11-utils x11-xserver-utils xauth \
      dbus-x11 xfce4-session xfwm4 xfce4-panel xfdesktop4 xfce4-terminal xfce4-settings \
      mesa-vulkan-drivers libvulkan1 vulkan-tools libgl1 libegl1 \
      libxkbcommon0 libxkbcommon-x11-0 libxcb1 libx11-xcb1 libxcursor1 libxrandr2 libxi6 \
      libfontconfig1 libfreetype6 fonts-dejavu-core fonts-noto-cjk \
      xdotool imagemagick \
    && rm -rf /var/lib/apt/lists/*

# Node.js LTS from nodejs.org for the build's own architecture (amd64 -> x64, arm64 -> arm64).
RUN case "${TARGETARCH:-amd64}" in \
      amd64) node_arch=x64 ;; arm64) node_arch=arm64 ;; *) echo "unsupported arch ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
    && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${node_arch}.tar.xz" -o /tmp/node.tar.xz \
    && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt" -o /tmp/SHASUMS256.txt \
    && (cd /tmp && grep " node-v${NODE_VERSION}-linux-${node_arch}.tar.xz\$" SHASUMS256.txt | sed "s#node-v.*#node.tar.xz#" | sha256sum -c -) \
    && tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1 --exclude='*.md' --exclude=LICENSE \
    && rm -f /tmp/node.tar.xz /tmp/SHASUMS256.txt \
    && node --version

# Non-root user (Ubuntu 24.04 ships user "ubuntu" as 1000: reuse the ids under the name "dev").
RUN if getent passwd ubuntu >/dev/null; then userdel -r ubuntu 2>/dev/null || true; fi \
    && groupadd -g "${USER_GID}" dev && useradd -m -u "${USER_UID}" -g dev -s /bin/bash dev

# `docker compose exec` shells can start with umask 0000 (seen with OrbStack on macOS): the installer's
# Mod files, layouts and git clones would be world-writable. bash reads BASH_ENV for `bash -c` and
# bash.bashrc for interactive shells; the entrypoint's own processes keep the image's 0022.
RUN echo 'umask 022' > /etc/herdr-dev.sh && echo '. /etc/herdr-dev.sh' >> /etc/bash.bashrc
ENV BASH_ENV=/etc/herdr-dev.sh

COPY --chmod=0755 entrypoint.sh /usr/local/bin/entrypoint.sh
COPY --chmod=0755 herdr-gui.sh /usr/local/bin/herdr-gui

USER dev
WORKDIR /home/dev
# XDG_RUNTIME_DIR as the entrypoint sets it: herdr-core listens there, so `hc` in `docker compose exec`
# shells (which don't run the entrypoint) finds the core.
ENV PATH=/home/dev/.local/bin:/usr/local/bin:/usr/bin:/bin \
    DISPLAY=:1 \
    XDG_RUNTIME_DIR=/tmp/runtime-${USER_UID}

EXPOSE 6080
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
