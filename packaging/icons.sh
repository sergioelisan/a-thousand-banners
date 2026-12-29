#!/usr/bin/env bash
# Gera os ícones do jogo, em todos os tamanhos, a partir da arte original em packaging/icon.png.
# Uso: packaging/icons.sh (precisa do ImageMagick). A logo do menu, web/src/logo.png, também é a arte original.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
art=packaging/icon.png

# O quadro inteiro, como veio.
full() { magick "$art" -filter Lanczos -resize "$1x$1" -strip "$2"; }
# Lado do ícone, lado da arte dentro dele e arquivo. Aqui o sistema recorta o ícone em círculo ou outra forma: a arte
# encolhe para caber no recorte, e o fundo dela continua até a borda.
padded() {
  magick "$art" -filter Lanczos -resize "$2x$2" -set option:distort:viewport "$1x$1-$((($1 - $2) / 2))-$((($1 - $2) / 2))" \
    -virtual-pixel edge -filter point -distort SRT 0 +repage -strip "$3"
}

mkdir -p packaging/icons
for size in 16 24 32 48 64 128 256 512; do full $size packaging/icons/${size}x$size.png; done # Linux
full 256 web/electron/icon.png                                                               # janela e aba do navegador
for size in 180 192 512; do full $size web/phone/icon-$size.png; done
padded 512 388 web/phone/icon-maskable-512.png
padded 432 250 android/app/src/main/res/drawable-nodpi/icon_foreground.png
