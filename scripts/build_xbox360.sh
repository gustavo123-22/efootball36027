#!/usr/bin/env sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
XSDK_ROOT=${XSDK_ROOT:?Defina XSDK_ROOT (clone de https://github.com/xenosworks/xsdk)}
XSDK_TOOLCHAIN=${XSDK_TOOLCHAIN:?Defina XSDK_TOOLCHAIN (prefixo compilado, ex.: /tmp/xsdk-gcc)}
BUILD_DIR=${BUILD_DIR:-"$ROOT/build-xbox360"}
if [ ! -f "$XSDK_ROOT/cmake/xsdk.cmake" ]; then
    echo "XSDK_ROOT inválido: $XSDK_ROOT" >&2
    exit 2
fi
if [ ! -x "$XSDK_TOOLCHAIN/bin/powerpc-xsdk-elf-g++" ]; then
    echo "XSDK_TOOLCHAIN inválido: $XSDK_TOOLCHAIN" >&2
    exit 2
fi
cmake -S "$ROOT" -B "$BUILD_DIR" -G "Unix Makefiles" \
  -DCMAKE_TOOLCHAIN_FILE="$XSDK_ROOT/cmake/xsdk.cmake" \
  -DXSDK_TOOLCHAIN="$XSDK_TOOLCHAIN" \
  -DXSDK_GLSLANG=${XSDK_GLSLANG:-/usr/bin/glslangValidator} \
  -DCMAKE_BUILD_TYPE=Release
cmake --build "$BUILD_DIR" --parallel 2
cp "$BUILD_DIR/efootball36027.xex" "$ROOT/efootball36027.xex"
echo "XEX pronto: $ROOT/efootball36027.xex"
