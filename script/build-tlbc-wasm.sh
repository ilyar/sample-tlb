#!/usr/bin/env bash
set -euo pipefail

source_dir=$(realpath "${1:?TON source directory required}")
build_dir=$(realpath -m "${2:?Build directory required}")
output_dir=$(realpath -m "${3:?Artifact directory required}")
mkdir -p "$build_dir" "$output_dir"

# TON's Emscripten configuration expects a prebuilt libsodium here.
sodium_dir="$build_dir/3pp_emscripten/libsodium"
if [[ ! -f "$sodium_dir/lib/libsodium.a" ]]; then
    if [[ ! -f "$source_dir/third-party/sodium/configure" ]]; then
        (cd "$source_dir/third-party/sodium" && ./autogen.sh)
    fi
    mkdir -p "$build_dir/sodium-build"
    cd "$build_dir/sodium-build"
    emconfigure "$source_dir/third-party/sodium/configure" \
        --prefix="$sodium_dir" --disable-shared --disable-ssp
    emmake make -j2
    emmake make install
fi

emcmake cmake -S "$source_dir" -B "$build_dir" \
    -DCMAKE_BUILD_TYPE=Release -DUSE_EMSCRIPTEN=ON \
    -DUSE_QUIC=OFF -DTON_USE_JEMALLOC=OFF -DTON_USE_ROCKSDB=OFF \
    -DTON_ARCH= -DTON_USE_ABSEIL=OFF -DTDUTILS_MIME_TYPE=OFF \
    '-DCMAKE_CXX_FLAGS=-fexceptions -sUSE_ZLIB=1' \
    '-DCMAKE_EXE_LINKER_FLAGS=-fexceptions -sALLOW_MEMORY_GROWTH=1 -sEXPORTED_RUNTIME_METHODS=FS,callMain -sENVIRONMENT=web,worker,node' \
    -DZLIB_FOUND=ON -DZLIB_LIBRARIES=-lz
cmake --build "$build_dir" --target tlbc --parallel 2
cp "$build_dir/crypto/tlbc.js" "$build_dir/crypto/tlbc.wasm" "$output_dir/"
cp "$source_dir/LICENSE.LGPL" "$source_dir/GPLv2" "$source_dir/LGPLv2" "$output_dir/"
