#!/usr/bin/env bash
# Deja `afterplay-linux` lista para portar Afterplay: escritorio de Ubuntu
# (GNOME) con la cuenta `jugador` entrando sola, lo que Electron necesita para
# compilar y abrirse, y Node (el mismo de las máquinas de Windows). Lo lanza
# New-LinuxVm una vez; se puede repetir sin romper nada.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
NODE_VERSION=22.23.1

sudo apt-get update -q
sudo apt-get -y -q dist-upgrade

# El escritorio y lo de compilar módulos nativos y empaquetar.
sudo apt-get install -y -q ubuntu-desktop-minimal network-manager
# El núcleo de la imagen de nube no trae el controlador de pantalla de Hyper-V
# (hyperv_drm, en los módulos extra): sin él el escritorio se queda en 1024x768.
sudo apt-get install -y -q linux-image-generic
sudo apt-get install -y -q build-essential python3 git curl ca-certificates xz-utils unzip
# Lo que Electron y electron-builder piden en un Linux: sus librerías, un
# servidor gráfico sin pantalla para las pruebas, FUSE para abrir un AppImage y
# las herramientas de los paquetes .deb y .rpm.
sudo apt-get install -y -q \
  libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libdrm2 libgbm1 libgtk-3-0t64 \
  libasound2t64 libxss1 libxtst6 libnotify4 libsecret-1-0 libayatana-appindicator3-1 \
  xvfb xdg-utils libfuse2t64 fakeroot dpkg-dev rpm \
  gnome-shell-extension-appindicator gnome-terminal nautilus gnome-keyring libsecret-tools

# Node, el oficial de nodejs.org, comprobado contra su lista de sumas.
if [ "$(/opt/node/bin/node --version 2>/dev/null || true)" != "v$NODE_VERSION" ]; then
  cd /tmp
  file="node-v$NODE_VERSION-linux-x64.tar.xz"
  curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/$file"
  curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
  grep " $file\$" SHASUMS256.txt | sha256sum -c -
  sudo rm -rf /opt/node && sudo mkdir -p /opt/node
  sudo tar -xJf "$file" -C /opt/node --strip-components=1
  rm -f "$file" SHASUMS256.txt
fi
echo 'export PATH=/opt/node/bin:$PATH' | sudo tee /etc/profile.d/node.sh >/dev/null

# Arranca en el escritorio, con `jugador` dentro sin preguntar.
sudo systemctl set-default graphical.target
sudo mkdir -p /etc/gdm3
sudo tee /etc/gdm3/custom.conf >/dev/null <<'EOF'
[daemon]
AutomaticLoginEnable=true
AutomaticLogin=jugador
EOF
# La red: el escritorio de Ubuntu ya trae dicho que la lleve NetworkManager
# (/usr/lib/netplan/00-network-manager-all.yaml); sin ese paquete instalado la
# máquina arranca sin red, por eso va arriba con nombre propio.

# Sin bloqueo de pantalla, sin apagarla y sin suspender: es una máquina de pruebas.
sudo mkdir -p /etc/dconf/profile /etc/dconf/db/local.d
printf 'user-db:user\nsystem-db:local\n' | sudo tee /etc/dconf/profile/user >/dev/null
sudo tee /etc/dconf/db/local.d/00-pruebas >/dev/null <<'EOF'
[org/gnome/desktop/screensaver]
lock-enabled=false
[org/gnome/desktop/session]
idle-delay=uint32 0
[org/gnome/settings-daemon/plugins/power]
sleep-inactive-ac-type='nothing'
[org/gnome/shell]
enabled-extensions=['ubuntu-appindicators@ubuntu.com']
EOF
sudo dconf update
# El llavero (donde Electron cifra las credenciales): al entrar sin contraseña
# nadie lo abre y la app se queda sin cifrado, o sale un diálogo pidiendo crear
# uno. Un llavero por defecto sin contraseña lo deja abierto siempre; en una
# máquina de pruebas, sin claves de nadie, vale.
mkdir -p ~/.local/share/keyrings
if [ ! -f ~/.local/share/keyrings/default ]; then
  printf 'Default_keyring' > ~/.local/share/keyrings/default
  printf '[keyring]\ndisplay-name=Default keyring\nctime=0\nmtime=0\nlock-on-idle=false\nlock-after=false\n' > ~/.local/share/keyrings/Default_keyring.keyring
  chmod 700 ~/.local/share/keyrings && chmod 600 ~/.local/share/keyrings/*
fi
# Sin la pantalla de bienvenida del primer inicio.
mkdir -p ~/.config && echo yes > ~/.config/gnome-initial-setup-done

# La consola de Hyper-V a 1920x1080.
# (el núcleo de ahora pinta con hyperv_drm, que atiende a `Virtual-1`).
if ! grep -q 'video=Virtual-1' /etc/default/grub.d/90-hyperv.cfg 2>/dev/null; then
  echo 'GRUB_CMDLINE_LINUX_DEFAULT="$GRUB_CMDLINE_LINUX_DEFAULT video=Virtual-1:1920x1080 video=hyperv_fb:1920x1080"' | sudo tee /etc/default/grub.d/90-hyperv.cfg >/dev/null
  sudo update-grub
fi

sudo apt-get -y -q autoremove
export PATH=/opt/node/bin:$PATH
echo "LISTO: $(lsb_release -ds), node $(node --version), npm $(npm --version)"
