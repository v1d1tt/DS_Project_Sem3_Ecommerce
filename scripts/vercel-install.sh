#!/usr/bin/env bash
# Vercel build image has no Rust. Install rustup (the toolchain itself comes
# from rust-toolchain.toml), the pinned wasm-bindgen, and the npm packages.
# rustup-init is downloaded from a pinned version URL and checked against a
# committed SHA-256 (the build image is x86_64 Linux). Bump both together.
set -euo pipefail
rustup_version=1.29.3
rustup_sha256=b1c8cb14e30889e7e2999e6b69e62d9e9b9ffc0f4df8180564d306d9680e6c55
if ! command -v cargo >/dev/null; then
  tmp=$(mktemp -d)
  curl --proto '=https' --tlsv1.2 -fsSL \
    "https://static.rust-lang.org/rustup/archive/$rustup_version/x86_64-unknown-linux-gnu/rustup-init" -o "$tmp/rustup-init"
  echo "$rustup_sha256  $tmp/rustup-init" | sha256sum -c -
  chmod +x "$tmp/rustup-init"
  "$tmp/rustup-init" -y --profile minimal --default-toolchain none
  rm -rf "$tmp"
fi
bash scripts/install-wasm-bindgen.sh
npm ci
