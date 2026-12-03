#!/usr/bin/env bash
# Lo que hace falta para probar juegos de Windows en `afterplay-linux` sin
# Steam ni cuenta de nadie: Wine de los repositorios de Ubuntu y GE-Proton (el
# Proton de la comunidad) con umu-launcher, que lo lanza fuera de Steam. Se
# puede repetir: lo que ya está no se vuelve a bajar.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# Los juegos de 32 bits y umu-launcher piden librerías i386.
sudo dpkg --add-architecture i386
sudo apt-get update -q
sudo apt-get install -y -q wine wine32:i386 jq

# GE-Proton: la última versión publicada, comprobada contra su suma.
tools="$HOME/.local/share/Steam/compatibilitytools.d"
mkdir -p "$tools"
release=$(curl -fsSL https://api.github.com/repos/GloriousEggroll/proton-ge-custom/releases/latest)
tag=$(echo "$release" | jq -r .tag_name)
# (la carpeta que trae el paquete se llama como él: <versión>-x86_64)
folder="$tag-x86_64"
if [ ! -x "$tools/$folder/proton" ]; then
  cd /tmp
  tar_url=$(echo "$release" | jq -r '.assets[] | select(.name | endswith("x86_64.tar.gz")) | .browser_download_url')
  sum_url=$(echo "$release" | jq -r '.assets[] | select(.name | endswith("x86_64.sha512sum")) | .browser_download_url')
  curl -fsSLO "$tar_url"
  curl -fsSLO "$sum_url"
  sha512sum -c "$(basename "$sum_url")"
  tar -xzf "$(basename "$tar_url")" -C "$tools"
  rm -f "$(basename "$tar_url")" "$(basename "$sum_url")"
fi
ln -sfn "$tools/$folder" "$tools/actual"

# umu-launcher: su paquete para Ubuntu 24.04, si la versión publicada lo trae.
if ! command -v umu-run >/dev/null; then
  cd /tmp
  # Son dos: la biblioteca (python3-umu-launcher, amd64) y el lanzador (umu-launcher, all).
  deb_urls=$(curl -fsSL https://api.github.com/repos/Open-Wine-Components/umu-launcher/releases/latest |
    jq -r '.assets[] | select(.name | test("umu-launcher_.*_(amd64|all)_ubuntu-noble\\.deb$")) | .browser_download_url')
  if [ -n "$deb_urls" ]; then
    debs=()
    for url in $deb_urls; do curl -fsSLO "$url"; debs+=("./$(basename "$url")"); done
    sudo apt-get install -y -q "${debs[@]}"
    rm -f "${debs[@]}"
  else
    echo "umu-launcher: la versión publicada no trae paquete para Ubuntu 24.04"
  fi
fi

echo "LISTO: $(wine --version), $tag, umu $(command -v umu-run || echo no)"
